# Design

## Context

- Notifications are rows in `public.notifications`, created by SQL functions in the migrations. A row that should be emailed gets `email_due_at = now() + 30 seconds` when it is created. Kinds that are never emailed leave it null, and so do board notifications, which have no `todo_id`.
- An external scheduler calls `POST /api/notifications/send` (bearer `NOTIFICATIONS_SECRET`) every 15–30 seconds. `sendDueEmails()` in `src/lib/notifications/send.ts` calls the `claim_due_emails` RPC. That RPC locks due rows with `for update skip locked`, drops the stale ones inline, leases the rest by moving `email_due_at` 5 minutes later and counting an attempt, and returns one row per email. The route then sends one email per row and calls `mark_email_sent` or `mark_email_failed` for each.
- `public.user_settings (user_id, locale)` already exists, with own-row RLS for select, insert and update.
- There is no service worker. `src/app/manifest.ts` makes the app installable. The Next.js guide at `node_modules/next/dist/docs/app/guides/progressive-web-apps.md` describes the pattern for this version: `public/sw.js`, the `web-push` package, VAPID keys, and headers for `/sw.js`. Read it before writing the worker.
- Preferences writes go through `src/app/api/form-saves/account/*` routes, like `locale`.

## Goals / Non-Goals

**Goals:**
- One sender run delivers both pushes and emails, driven by the existing scheduler.
- The rules for categories, defaults, "is it still true" and readiness live in SQL, in one place, so the push claim, the email claim and the settings screen can't disagree.
- Only notifications created after deploy can be pushed.

**Non-Goals:**
- Offline caching or any other service worker feature beyond push.
- Retrying a failed push. A push is attempted once, and email is the fallback.
- New email templates for kinds that aren't emailed today.

## Decisions

### 1. Categories and defaults are SQL functions

- `private.notification_category(kind text) returns text` maps each of the 19 kinds to `for_you | comments | progress | people | invitations`.
- `private.channel_on(user uuid, category text, channel text) returns boolean` reads `user_settings.notify -> category ->> channel` and falls back to a `case` holding the defaults table from the proposal.
- `notify jsonb not null default '{}'` stores only cells the person has changed. Changing a default later means editing that `case`, with no data migration.
- The settings screen reads the effective matrix through the RPC `my_notification_channels()`, which returns `(category, push, email)` for `auth.uid()`. TypeScript keeps only the category order and the message keys.

*Alternatives:* a defaults object in TypeScript would duplicate the defaults, because the claim runs in SQL. A `notification_channels` table with one row per cell would need a row for every user before defaults could change.

### 2. Shared "still holds" check

The drop conditions in `claim_due_emails` move into `private.notification_holds(n public.notifications) returns boolean`, so the push claim drops exactly what the email claim drops. The email path also checks `private.channel_on(..., 'email')`. The push path checks `'push'` instead, and skips the verified-address check.

### 3. Pushes: one attempt, then email adjusts

- New columns on `notifications`: `push_attempted_at timestamptz`.
- The migration sets `push_attempted_at = now()` on existing rows, so a backlog is never pushed.
- `claim_due_pushes()` picks rows where `push_attempted_at is null` and `created_at <= now() - 30 seconds`, locks them with `for update skip locked`, and sets `push_attempted_at = now()` in the same statement. Setting that column is the at-most-once guard. Rows that don't hold, or whose category's push is off, or whose person has no device, only get the column set. The claim returns the holding rows, the person's devices, their locale and their unread count.
- The route sends, then calls `mark_push_delivered(ids)` for the rows that reached at least one device. That function moves `email_due_at` to `now() + 1 hour` where it was not null. A row no device received keeps its original `email_due_at`, so it emails as if there were no device.
- The run order is pushes first, then emails. The email claim skips rows with `push_attempted_at is null` whose category's push is on and whose person has a device, so an email can't overtake its own push.

*Alternative:* a separate `push_due_at` column. It's unnecessary, because the due time is always `created_at + 30 seconds`.

### 4. Email: claim per recipient

`claim_due_emails` changes from per row to per person:

1. Find the people with any due, unsent, undropped row. For each one, `pg_try_advisory_xact_lock(hashtext(user_id::text))`, skipping a person another run holds. This replaces row-level `skip locked`, which could split one person's rows across two runs.
2. Drop the rows that no longer hold (decision 2).
3. A person's email is ready when any remaining due row is in `for_you`. Otherwise, every one of these must be true:
   - `user_settings.last_emailed_at` is null or at least 30 minutes ago.
   - No fresh row is pending: a row created in the last 30 seconds that isn't due yet. A row pushed an hour ago with its email moved later doesn't count. This holds back the email until the burst settles, unless their oldest due row has been due for 4.5 minutes, which makes 5 minutes from the first event.
4. Lease every due row of a ready person as today (attempt +1, due +5 minutes) and return them with `user_id` and `category`.

`mark_emails_sent(ids bigint[])` replaces the per-row call and sets `user_settings.last_emailed_at = now()`, upserting the row. `mark_email_failed` takes the array too, so a failed group retries together. Retrying keeps the five-attempt limit for each row.

`sendDueEmails()` groups the claimed rows by `user_id` and renders one email per person.

### 5. Rendering a grouped email

- One row renders through the existing `renderEmail`, unchanged.
- Several rows render through a new `renderGroupedEmail`. It sorts by todo, newest first, and folds rows that share `(kind, actor_name)` across todos into one entry with each title linked. Comment rows keep `comment_count` and `actor_names` as today.
- The subject comes from the distinct actors and the row count.
- Both renderers add `List-Unsubscribe: <https://…/api/unsubscribe?…>, <mailto:…>` (mailto optional, left out if there is no inbox) and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`, plus a footer link to `/unsubscribe?…`.

### 6. Unsubscribe token

- `t = base64url(HMAC-SHA256(NOTIFICATIONS_SECRET, "unsub:" + user_id + ":" + sorted categories))`. The query string is `u`, `c` (comma-separated) and `t`. The token doesn't expire, so old emails keep working.
- The token is verified with `timingSafeEqual`, as `/api/notifications/send` already does.
- `GET /unsubscribe` is a public page that shows the categories and a confirm form. Opening it changes nothing.
- `POST /api/unsubscribe` is the confirm form's target and the RFC 8058 one-click target. It writes `notify` with the secret-key client, the same one `send.ts` uses, because the person isn't signed in.

### 7. Push subscriptions

- `public.push_subscriptions (id, user_id → auth.users on delete cascade, endpoint text unique, p256dh text, auth text, created_at)`, with RLS select and delete for own rows.
- Writes go through the RPC `save_push_subscription(endpoint, p256dh, auth)` (security definer). It upserts on `endpoint` and sets `user_id = auth.uid()`, so a device handed to another person moves to them instead of failing on the unique key.
- The sender deletes rows whose push answers 404 or 410.
- Sign-out: the account menu's sign-out form gets a hidden `endpoint` field that the client fills in from `pushManager.getSubscription()`. `POST /api/account/sign-out` deletes that row before signing out, and the client calls `subscription.unsubscribe()`.

### 8. Service worker and client

- `public/sw.js` handles two events:
  - `push`: shows the notification with `tag` set to the todo id or board id (`summary` for collapsed bursts) and `renotify`, then calls `self.navigator.setAppBadge(unread)` when it's available.
  - `notificationclick`: looks for an open Papelito window with `clients.matchAll({type: 'window'})`. If one exists, it focuses it and navigates it. Otherwise it calls `clients.openWindow(url)`.
- The payload is `{title, body, url, tag, unread}` and is capped well under 4 KB by shortening `body`.
- The URL is chosen at send time. The todo and board routes already render a missing item. If they don't redirect to the notifications list, that's a task.
- A client component `push-toggle.tsx` lives in the settings. It registers `/sw.js` on demand, calls `Notification.requestPermission()` only from the Turn on tap, subscribes with `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, and posts the subscription. On iOS outside standalone display mode it shows the install message instead.
- `notifications-bell.tsx` calls `navigator.setAppBadge(count)` or `clearAppBadge()` whenever its unread count changes.

### 9. Push copy and the burst rule

- Push text reuses the in-app copy in `src/lib/notifications/copy.ts` and `messages/*.json`, in the person's `user_settings.locale`. The body is the start of the comment or mention text where there is one.
- If one person's claimed pushes in a run cover more than three distinct todos or boards, the run sends one summary push instead. It says "N updates from Sam, Mia" (from `actor_name`s), uses tag `summary` and url `/` with the notifications list open.

### 10. Settings UI

- A sheet opened from a gear in the notifications list and from an account-menu row. It has a 5 × 2 grid of toggles with glyphs and tooltips (house style), push-toggle for this device, and the "no device" note when push is on for any category but `push_subscriptions` has no row for the person.
- Saves go to `POST /api/form-saves/account/notifications {category, channel, on}`. That route calls the RPC `set_notification_channel`, which rejects an unknown category or channel and rejects `invitations/email`.

## Risks / Trade-offs

- [The scheduler runs less often than every 30 seconds in production] → Pushes and urgent emails arrive late. The readiness rules still hold. Document a cadence of 15–30 seconds in `docs/notifications.md`.
- [An advisory lock keyed by `hashtext` collides for two people] → One of them waits one run. That's harmless.
- [People email off by default stops today's "invite declined" email] → It's the agreed default. The note on the People row explains it.
- [Comment text on lock screens] → It matches the in-app list. A "hide previews" option is out of scope.
- [Web push on iOS requires the installed app, iOS 16.4 or later] → The settings and the phone hint say so. Email covers everyone else.
- [`web-push` is a new dependency] → It's the guide's choice, and hand-writing aes128gcm encryption and VAPID signing is riskier.
- [Behavior change for current users, with fewer and grouped emails] → It's intended. No migration of preferences is needed, because everyone starts on defaults.

## Migration Plan

1. One migration does the following:
   - Adds `notifications.push_attempted_at`, backfilled to `now()`.
   - Adds `user_settings.notify` and `last_emailed_at`.
   - Creates `push_subscriptions`.
   - Adds the category, channel and holds functions.
   - Rewrites `claim_due_emails` and adds `claim_due_pushes`.
   - Adds the mark functions and `my_notification_channels` and `set_notification_channel`.
2. Generate VAPID keys and set `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` in each environment. Add them to `.env.example` and `docs/notifications.md`. Without them, the sender skips pushes, and emails behave as if no one had a device.
3. Deploy. The scheduler is unchanged.
4. Rollback: revert the code and restore the previous `claim_due_emails` in a follow-up migration. The new columns and table are inert without the code.
