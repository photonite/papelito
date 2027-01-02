# Design

## Context

Attachments are stored in `todo_attachments (id, todo_id, added_by, name, url, created_at)` and written through `POST /api/form-saves/todos/[id]/attachments` → `add_attachment`. `add_attachment` runs as `security definer`, checks access, `http`/`https`, and the 20-attachment limit, inserts an `attached` row in `todo_activity`, and notifies `people_on` without including the attachment name.

`todo_attachments` is intentionally kept out of the Supabase Realtime publication because Realtime `DELETE` events are not filtered by RLS. Instead, live updates for open cards ride on `todo_activity`, which `LiveRefresh` subscribes to and merges via `refreshSoon`.

Papelito already runs a background worker tick (`POST /api/notifications/send`, called every 15–30 seconds in production via `pg_cron` + `pg_net` and every 5 seconds in development) that claims work with `FOR UPDATE SKIP LOCKED`.

## Goals / Non-Goals

**Goals:**
- Reuse `todo_attachments.name` so UI rendering, removal scrubbing, export, and import stay simple.
- Keep attaching a link instant; fetch the page title asynchronously in a backend worker and silently swap it into open UIs.
- Keep Google Drive file names intact and backfill titles for existing non-Drive attachments gradually.
- Enforce strict network, timeout, size, and plain-text safeguards when fetching untrusted URLs on the server.

**Non-Goals:**
- A custom name input or rename UI for pasted links.
- Fetching favicons, thumbnails, descriptions, or OpenGraph images.
- Adding `todo_attachments` to the Realtime publication or sending a second notification when a title updates.
- Fetching URLs embedded in comments (`comments` spec stays untouched) or during JSON import.

## Decisions

### 1. Reuse `name` and add lightweight queue columns on `todo_attachments`

Add three columns to `todo_attachments`:
- `title_status text not null default 'done' check (title_status in ('pending', 'done', 'failed'))`
- `title_attempts smallint not null default 0`
- `title_locked_at timestamptz`

Add a partial index on `todo_attachments (created_at) where title_status = 'pending'` so the worker tick stays O(1) when the queue is empty.

In the migration:
- Existing rows whose URL belongs to Google Drive/Docs (`drive.google.com`, `docs.google.com`—matching the app's URL classifier) stay `'done'`, preserving their Drive names.
- All other existing rows are set to `'pending'` so the worker backfills their titles automatically in bounded batches.

For new rows:
- Pasted links call `add_attachment` without a Drive name; the function stores the URL's host in `name` and sets `title_status = 'pending'`.
- Google Drive picker attachments pass their Drive file name (validated as a Google Drive/Docs host) and are stored with `title_status = 'done'`.
- JSON imports restore the file's stored `name` with `title_status = 'done'` and never trigger fetches.

*Alternative:* A separate `page_title` column or a separate `attachment_title_jobs` queue table. Rejected: reusing `name` keeps activity, scrubbing, export, and import unified, and three columns on `todo_attachments` avoid extra joins and cascade plumbing.

### 2. Hybrid worker: Next.js `after()` + existing scheduler tick

```
User submits URL
  │
  ▼ POST /api/form-saves/todos/[id]/attachments
add_attachment() ──► inserts row (name = host, title_status = 'pending')
                 ──► inserts todo_activity ('attached', name = host)
                 ──► notifies people_on once
  │
  ├──► responds immediately to browser
  │
  └──► after(): processAttachmentTitle(attachmentId)
         │
         ▼ claims row (sets title_locked_at, increments title_attempts)
       fetchPageTitle(url)
         │
         ▼ complete_attachment_title(id, resolvedTitle, nextStatus)

Existing scheduler tick (POST /api/notifications/send)
  └──► claims up to 5 unclaimed or stale-locked 'pending' rows (FOR UPDATE SKIP LOCKED)
       (handles interrupted after() runs, retries up to 3 attempts, and drains existing-row backfill)
```

Two `security definer` functions run with the server's service key (not granted to `authenticated`/`anon`):
- `claim_pending_attachment_titles(p_limit int, p_id uuid default null)`: claims either the specific row (for `after()`) or up to `p_limit` rows where `title_status = 'pending'` and `(title_locked_at is null or title_locked_at < now() - interval '2 minutes')`, using `FOR UPDATE SKIP LOCKED`, incrementing `title_attempts` and setting `title_locked_at = now()`.
- `complete_attachment_title(p_id uuid, p_title text, p_status text)`: finalizes the row.

If a fetch hits a transient network error and `title_attempts < 3`, the worker releases the lock (`title_locked_at = null`, keeping `title_status = 'pending'`) so the next tick retries; permanent failures (blocked host, non-HTML, HTTP 4xx, or attempts exhausted) set `title_status = 'failed'`.

*Alternative:* Tick-only worker without `after()`. Rejected: a 15–30 second delay after pasting a link feels broken compared to ~0.5–2 seconds with `after()`.

### 3. Deliver the updated name to the UI via `todo_activity` Realtime

Inside `complete_attachment_title(p_id, p_title, p_status)`:
1. Update `todo_attachments` for `id = p_id`, setting `title_status = p_status`, `title_locked_at = null`, and updating `name = p_title` only when `p_title` is non-empty and differs from `name`.
2. If the `UPDATE` matched no row (the attachment was deleted while the worker was fetching), return immediately without touching `todo_activity`. This guarantees a deleted attachment's name is never written back after `remove_attachment` scrubbed it.
3. Only when `name` actually changed, update the matching `attached` row in `todo_activity` (`where attachment_id = p_id and kind = 'attached' and name is not null`) to set `name = p_title`.
4. Do not insert any new activity row or notification.

Because `todo_activity` is already in the Realtime publication with RLS filtering, that single `UPDATE` reaches every open client on the todo via `LiveRefresh` → `refreshSoon`, silently swapping the attachment's displayed name (and its activity line). When no better title is found, `todo_activity` is untouched and no refresh fires.

*Alternative:* Add `todo_attachments` to the Realtime publication. Rejected: keeps `todo_attachments` DELETE events from bypassing RLS.

### 4. Safe server-side page title fetching

`src/lib/attachments/fetch-title.ts` fetches untrusted public web pages safely:
- Parse with `new URL(raw)` and allow only `http:` and `https:` schemes with no embedded username/password.
- Resolve DNS before connecting and verify every resolved IPv4/IPv6 address is publicly routable (blocking loopback, private ranges `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, link-local/metadata `169.254.0.0/16`, carrier-grade NAT `100.64.0.0/10`, unspecified, multicast, and IPv6 loopback/unique-local/link-local/IPv4-mapped private addresses).
- Follow redirects manually (at most 5 hops), re-running scheme and public-IP validation on every `Location` target.
- Send a plain `GET` with no cookies or user credentials, a short total timeout (~3 seconds), and stream-read at most 64 KB (aborting as soon as `</head>` is reached).
- Accept only HTTP `2xx` responses whose `Content-Type` is HTML or XHTML (`text/html`, `application/xhtml+xml`). Non-2xx responses (401/403/404/5xx) and non-HTML files (PDFs, images) fall back cleanly to the host.
- Extract `<meta property="og:title">` or `<title>`, decode HTML entities, collapse whitespace, strip control characters, and truncate to 200 characters. Return `null` if empty. Store and render strictly as plain text.

### 5. Waiting state on the UI

Per `openspec/config.yaml`:
- **Submitting a link:** Uses the card's instant detail-save path (`usePendingDetails` on the operation owner). The attachment appears immediately in the list showing the URL's host, marked as saving until `POST /api/form-saves/todos/[id]/attachments` confirms, and the attach box clears and stays usable. If the save fails, the pending item is removed, the URL is restored into the attach box (when empty) and held in Save activity for recovery.
- **While the worker fetches the title:** No extra spinner or banner is shown—the attachment appears cleanly with its host and silently swaps to the fetched title once Realtime delivers the update.

## Risks / Trade-offs

- [Login-walled or bot-blocked sites return generic titles like "Sign in" or fail] → Non-2xx responses fall back to the host; 200-OK login pages may show the site's login title. Acceptable given the no-custom-name design.
- [Backfill of many existing attachments slows down a single scheduler tick] → Claim at most 5 rows per tick with a 3-second cap per fetch (run concurrently with bounded concurrency), so a tick finishes well inside `pg_net`'s 25-second timeout and drains the backlog smoothly.
- [Attachment deleted mid-fetch] → `complete_attachment_title` checks `FOUND` on `todo_attachments` before touching `todo_activity`, so scrubbed names can never reappear.
- [DNS rebinding between lookup and connect] → Pin the validated resolved IP when issuing the outbound request (via a custom lookup/dispatcher) so the connection always hits the checked address.
- [Existing e2e tests fill a Name input in the attach box] → Update `e2e/board-style-popover.spec.ts`, `e2e/inline-edit.spec.ts`, and `e2e/form-save-transport.spec.ts` to match the URL-only attach flow and stub/avoid external network fetches in tests (e.g. `example.test` fails fast and falls back to `example.test`).

## Migration Plan

One additive migration:
1. Add `title_status`, `title_attempts`, `title_locked_at`, and the partial index on `todo_attachments`.
2. Backfill `title_status = 'pending'` on existing non-Drive rows (`url` host not in Google Drive/Docs); leave Drive rows `'done'`.
3. Update `add_attachment` and create `claim_pending_attachment_titles` and `complete_attachment_title`.

Rollback: revert application code; the extra columns and functions can remain harmlessly or be dropped in a follow-up migration. Existing updated names stay readable as ordinary attachment names.
