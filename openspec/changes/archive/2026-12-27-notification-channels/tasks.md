# Tasks

## 1. Setup

- [x] 1.1 Add `web-push` (and `@types/web-push` as a dev dependency) and verify `npm ls web-push` resolves
- [x] 1.2 Add `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` to `.env.example` with a note on `npx web-push generate-vapid-keys`, and verify the dev server starts without them set

## 2. Categories and preferences in the database

- [x] 2.1 Migration: add `user_settings.notify jsonb not null default '{}'` and `last_emailed_at`, and add `private.notification_category(kind)` and `private.channel_on(user, category, channel)` with the defaults table. Verify with a pgTAP test that covers every kind's category and every default cell
- [x] 2.2 Add the RPCs `my_notification_channels()` and `set_notification_channel(category, channel, on)`, which reject unknown names and `invitations/email`. Verify with pgTAP: a person reads and sets only their own cells, and someone else's choices can't be read or changed
- [x] 2.3 Add `private.notification_holds(n)`, extracted from `claim_due_emails`, and verify that the existing notification pgTAP tests still pass unchanged

## 3. Grouped email

- [x] 3.1 Rewrite `claim_due_emails` to claim per person with an advisory lock: drop rows that no longer hold or whose category's email is off, apply the settling rule (30 seconds quiet, at most 5 minutes after the first), the 30-minute gap and the For you exception, and skip rows still waiting for their push. Verify with pgTAP scenarios: several cards done, busy minutes, within the gap, mention during the gap, carries what's waiting, category turned off, read while waiting, and overlapping runs claiming each row once
- [x] 3.2 Make `mark_email_sent` start the person's 30 minutes (`last_emailed_at`), keeping the per-row mark functions so a failed group retries together. Verify with pgTAP that a failed group retries together and stops after five attempts
- [x] 3.3 Make `sendDueEmails()` group claimed rows by person. Add `renderGroupedEmail` that folds the same kind by the same actor across todos, sorts by todo newest first, builds a subject from the actors and count, and uses `renderEmail` unchanged for a single row. Verify with unit tests in `email.test.ts` for folding, subject, one-row parity, the comment count at send time, and links on folded entries with no Reopen
- [x] 3.4 Add en, es and ar copy for grouped emails (es uses "papelito(s)" for cards and "tarea" for todos) and verify the message key-parity test passes

## 4. Unsubscribe

- [x] 4.1 Add a token helper (HMAC over user id and sorted categories, verified with `timingSafeEqual`) and verify with unit tests that tampering with the person or the categories is rejected
- [x] 4.2 Add `List-Unsubscribe` and `List-Unsubscribe-Post` headers and a footer link to both email renderers, covering the categories in that email. Verify in `email.test.ts`
- [x] 4.3 Add the public `/unsubscribe` page, a confirm form that changes nothing on GET, and `POST /api/unsubscribe` for the form and one-click. Verify with route tests for confirm, one-click, scanner GET, a bad token, and a grouped email turning off each of its categories; check that the page links to the settings

## 5. Push delivery

- [x] 5.1 Migration: create `push_subscriptions` with RLS and `save_push_subscription(endpoint, p256dh, auth)`, which upserts on endpoint and moves it to the caller. Add `notifications.push_attempted_at`, backfilled to `now()`. Verify with pgTAP for own-row access and an endpoint moving to a new person
- [x] 5.2 Add `claim_due_pushes()`: rows older than 30 seconds that haven't been attempted, marked attempted in the claim, returning the holding rows whose push is on with the person's devices, locale and unread count. Add `mark_push_delivered(ids)`, which moves `email_due_at` an hour later. Verify with pgTAP: undone in time, read in time, category off, no backlog after the migration, overlapping runs, email after a push, and push failed everywhere
- [x] 5.3 Send pushes in `/api/notifications/send` before emails: build `{title, body, url, tag, unread}` from `copy.ts` in the person's locale, collapse more than three todos or boards into one summary push, delete subscriptions that answer 404 or 410, and skip everything when the VAPID keys are missing. Verify with unit tests using a mocked `web-push` for payload text, tags, the burst rule, the expired device and missing keys
- [x] 5.4 Add `public/sw.js` with `push` (showNotification with tag and renotify, setAppBadge) and `notificationclick` (focus and navigate an open window, otherwise openWindow), plus the `/sw.js` headers from the Next.js PWA guide in `next.config`. Verify with unit tests that run `public/sw.js` against a fake worker scope: shown with tag and badge, click focuses an open window or opens one
- [x] 5.5 Make the todo and board routes send a push link for a missing item to the notifications list, and verify with a test for a deleted todo's URL

## 6. Settings and devices

- [x] 6.1 Add `POST /api/form-saves/account/notifications` calling `set_notification_channel`, following the `locale` route's pattern, and verify with a route test
- [x] 6.2 Build the settings sheet: a 5 × 2 toggle grid with glyphs, aria-labels and tooltips, a fixed Invitations email cell, a line on what each row emails, and the note when no device has push. Open it from a gear in the notifications list and from a row in the account menu. Verify with Playwright (`e2e/notification-settings.spec.ts`): the defaults shown, a toggle saving, the fixed cell, the no-device note, and opening from the menu and from a link
- [x] 6.3 Add `push-toggle.tsx`: register the worker on demand, ask permission only on tap, subscribe and save, turn off, show the blocked message, and show the install message on an iPhone browser. Verify with unit tests in `push-client.test.ts` that mock `Notification` and `pushManager`, and in Playwright for the blocked and iPhone messages
- [x] 6.4 On sign-out, send the device's endpoint, delete its subscription and unsubscribe it in the browser. Verify with a sign-out route test that the row is gone
- [x] 6.5 Make `notifications-bell.tsx` set or clear the app badge when the unread count changes, and verify in `push-client.test.ts`
- [x] 6.6 Add en, es and ar copy for the settings, push texts and the summary push, and verify the message key-parity test passes

## 7. Install hint

- [x] 7.1 Add the notifications line to the phone hint on iPhone and iPad, in en, es and ar, and verify in `install-hint.test.ts` that it appears on iOS only

## 8. Docs and integration

- [x] 8.1 Update `docs/notifications.md` with VAPID setup, the 15–30 second scheduler cadence, grouping and the 30-minute gap, and how to test push locally. Verify that the documented steps work on a fresh `.env.local`
- [x] 8.2 End-to-end check in dev: with push on for one device, a mention pushes about 30 seconds later; 8 cards marked done collapse into one push and one email; reading in the app clears the badge and stops the follow-up email. Verify by running the full test suite (`npm test`, `npm run test:db`, `npm run test:e2e`) and confirming it is green

## Workflow follow-up

- Archive the change after review.
