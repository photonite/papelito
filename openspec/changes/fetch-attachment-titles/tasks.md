# Tasks

## 1. Database

- [x] 1.1 Add an additive migration: add `title_status` (`'pending' | 'done' | 'failed'`), `title_attempts`, `title_locked_at`, and the partial pending index on `todo_attachments`; backfill existing non-Drive rows to `'pending'` while keeping Google Drive/Docs rows `'done'`.
- [x] 1.2 Update `add_attachment` so pasted links store the URL's host with `title_status = 'pending'` and return the attachment id, while Drive picks keep their Drive name with `title_status = 'done'`, and JSON imports store `title_status = 'done'`.
- [x] 1.3 Add `claim_pending_attachment_titles` (`FOR UPDATE SKIP LOCKED`, bounded batch, stale-lock recovery) and `complete_attachment_title` (updates `todo_attachments.name`, updates the matching `attached` row in `todo_activity` only when the attachment still exists and `name` changed, emits no notification; service-role only).
- [ ] 1.4 Verify with pgTAP database tests: pasted link starts `'pending'` with host; Drive pick starts `'done'` with Drive name; existing non-Drive rows are queued while Drive rows stay `'done'`; claiming skips locked rows; completing updates attachment + activity; completing after deletion does not resurrect scrubbed activity text; signed-in users cannot call claim/complete directly. *(pgTAP assertions added in `supabase/tests/attachments.test.sql`; run `npm run test:db` against a local Supabase instance.)*

## 2. Title fetcher and worker

- [x] 2.1 Implement `src/lib/attachments/fetch-title.ts`: validate public `http`/`https` URLs, block loopback/private/link-local/metadata IPv4 and IPv6 addresses before connecting and across redirects (max 5 hops), enforce a ~3s timeout and ~64 KB header-only read cap with no cookies/credentials, accept only `2xx` HTML/XHTML, extract `og:title` or `<title>`, decode entities, normalize whitespace, and cap at 200 characters.
- [x] 2.2 Add unit tests for `fetch-title.ts`: `<title>`, `og:title`, HTML entities, long title truncation, non-2xx fallback, non-HTML fallback, timeout/oversized response, redirect following, and blocking local/private/redirected-private addresses.
- [x] 2.3 Implement the worker runner (`processAttachmentTitle` for a single id and `processPendingAttachmentTitles` for bounded batches with retry up to 3 attempts).
- [x] 2.4 Wire `after()` in `POST /api/form-saves/todos/[id]/attachments` to process the newly created attachment immediately after saving, without delaying the save response.
- [x] 2.5 Wire `processPendingAttachmentTitles` (small batch, e.g., limit 5) into `POST /api/notifications/send` so the existing scheduler tick serves as the durable retry backstop and backfills existing rows.

## 3. UI, copy, and waiting state

- [x] 3.1 Ensure the attach box accepts only the web address for pasted links (no custom name input) and keeps the Google Drive picker path unchanged.
- [x] 3.2 Waiting state: show a newly pasted link at once in the attachments list using the URL's host, marked as saving via `usePendingDetails` until the save confirms (reverting and restoring the URL on failure), then silently swapping to the fetched title once Realtime refreshes the card.
- [x] 3.3 Update `/privacy` copy in `messages/{en,es,ar}.json` (and clean up any unused attach-name strings) to explain server-side page title fetching without credentials. Verify with i18n tests that all three locales stay in sync.

## 4. Tests and verification

- [x] 4.1 Update attachment e2e tests (`e2e/board-style-popover.spec.ts`, `e2e/inline-edit.spec.ts`, `e2e/form-save-transport.spec.ts`) for the URL-only attach flow.
- [ ] 4.2 Run full checks (`npm run lint`, `npm test`, `npm run test:db`, `npm run build`, and `npm run test:e2e:full`). *(Unit tests, lint, and production build verified here; run `npm run test:db` and `npm run test:e2e:full` with Supabase running.)*
