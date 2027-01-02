## Why

Pasted web attachments currently display only their domain (for example, `figma.com`), because the system never fetches attached pages and people do not enter a custom name in the UI. When a card holds several links from the same site, they all look alike and people cannot tell which link is which without opening them.

## What Changes

- Pasting an `http` or `https` link saves immediately with the address's host as its initial `name`, with no custom name field in the UI.
- A backend worker fetches the page's title asynchronously—kicked off right after the save with Next.js `after()` and backed up by the existing scheduler tick—and updates the attachment's stored `name` in place.
- Updating the name also updates the matching `attached` activity entry (while the attachment still exists), which refreshes open cards through the existing Realtime subscription so the label silently swaps in the UI with no extra notification.
- Google Drive attachments keep the file name provided by the Drive picker and are not fetched.
- Existing non-Drive attachments in the database are queued by the migration so the worker backfills their page titles in bounded batches.
- The privacy policy at `/privacy` (in English, Spanish, and Arabic) is updated to explain that Papelito's server fetches public attached web pages to read their title without sending user credentials.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `attachments`: Remove the rule forbidding fetching attached addresses and remove custom naming for pasted links; add automatic background title fetching into `name`, silent swap on the UI, safe fallback to host, Drive name preservation, and backfill of existing non-Drive attachments.
- `activity`: Allow an existing `attached` entry's name to update when the background worker resolves a title (only while the attachment still exists), while keeping full scrubbing on removal.
- `form-operations`: Include attaching a link in instant detail saves—showing immediately with the host while saving, then silently swapping when the fetched title arrives.
- `public-pages`: Update the privacy policy requirement to disclose server-side title fetching for attached web links.

## Impact

- `supabase/migrations/`: Add queue columns (`title_status`, `title_attempts`, `title_locked_at`) to `todo_attachments`; update `add_attachment`; add `claim_pending_attachment_titles` and `complete_attachment_title` security-definer functions; mark existing non-Drive attachments `'pending'` and Drive attachments `'done'`.
- `src/lib/attachments/fetch-title.ts`: New server-side page title fetcher with public-address verification, redirect re-checking, timeout and read-size caps, and plain-text title extraction.
- `src/app/api/form-saves/todos/[id]/attachments/route.ts`: Save immediately and schedule `after()` to fetch and update the attachment's title.
- `src/app/api/notifications/send/route.ts` (and dev interval): Drain a bounded batch of pending attachment titles on each tick as the durable backstop and backfill runner.
- Attach box UI, `messages/{en,es,ar}.json` (privacy policy and attach UI copy), and existing e2e tests (`e2e/board-style-popover.spec.ts`, `e2e/inline-edit.spec.ts`, `e2e/form-save-transport.spec.ts`).
