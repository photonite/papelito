# Proposal

## Why

Papelito sends one email per notification, apart from comments, which it already folds together per todo. So a burst of activity floods the inbox: when someone selects 8 cards and marks them done, the owner gets 8 emails. People also can't choose how they hear about things. They can't get a ping on their phone, and they can't turn off email for the events they don't care about. Papelito is now installable as an app, so push notifications are within reach, including on iPhone, where web push works only for apps installed to the home screen.

## What Changes

- **Push notifications.** A person can turn on push for each device. Pushes go out for the same notifications as email, after the same 30-second delay, and are dropped by the same "still holds, still unread" checks, so an undone action never pushes. Tapping a push opens the installed app, or else the site, at the todo. Pushes about the same todo replace one another, so they don't stack up. The installed app's icon shows the unread count where the device supports it. A device whose subscription has expired is forgotten.
- **Grouped email.** Email is no longer one per notification. Each person has a settling window: every new event moves their send time 30 seconds later, up to 5 minutes after the first event. Once a person has been emailed, nothing more goes out to them for 30 minutes. Everything that piles up in that time goes into one email, grouped by todo, with the same actor and event folded together ("Sam marked 3 cards done"). An email about a single notification keeps today's layout and actions.
- **Push first, email catches up.** When a category has both Push and Email on and the person has at least one device with push turned on, the push goes out at the due time. The email follows only if the notification is still unread an hour later, and it joins the next grouped email. With no device turned on, email goes out as described above.
- **Urgent categories skip grouping.** Notifications in "For you" (mentions and assignments) are never held by the settling window or the 30-minute gap: a person without push is emailed about 30 seconds after the event.
- **Notification settings.** A per-person matrix of categories × channels (Push, Email). In-app notifications always show and can't be turned off. The 19 notification kinds fall into 5 categories, with these defaults:

  | Category    | Kinds                                                         | Push | Email               |
  |-------------|---------------------------------------------------------------|------|---------------------|
  | For you     | mentioned, assigned                                           | on   | on, right away      |
  | Comments    | commented                                                     | on   | on, grouped         |
  | Progress    | started, done, reopened, subtask added, attached              | off  | on, grouped         |
  | People      | accepted, left, board joined, board left, invite declined, revoked, deleted | off | off |
  | Invitations | board invited, todo invited                                   | on   | not a setting       |

  Only changes from the defaults are stored. The screen warns when push is selected but no device has it turned on.
- **Invitation emails stay as they are.** The owner chooses to send them at invite time, often to an address with no account, so preferences don't control them. The Invitations row covers push only.
- **One-click unsubscribe.** Every notification email carries an unsubscribe link for its category, with `List-Unsubscribe` and one-click support. It works without signing in and turns that category's email off.
- **BREAKING (behavior):** someone who used to get one email per event now gets fewer, grouped emails, and gets no email at all for categories whose default is off.

## Capabilities

### New Capabilities

- `push-notifications`: turning push on and off for each device, delivering a push for a due notification, what a push says and opens, replacing pushes about the same todo, the unread count on the app icon, and forgetting expired devices.
- `notification-preferences`: the categories, the channel matrix and its defaults, the settings screen and where it opens from, and unsubscribing from an email without signing in.

### Modified Capabilities

- `notifications`: `Delayed email` and `Comment emails` change from one email per notification to grouped emails per recipient, with the settling window, the 30-minute gap between emails, the urgent-category exception, and the one-hour wait before an email follows a push. `Stale emails are dropped` also drops an email or push whose category the recipient has turned off. `Email failures are isolated` also covers push. `Email actions` gains the layout of a grouped email.
- `installable-app`: the phone install hint can say that installing is how you get notifications on iPhone.

## Impact

- **Database:** a new `push_subscriptions` table, one row per device. `user_settings` gets a column for preferences. `notifications` gets push delivery state alongside the email state. `claim_due_emails` changes to claim per recipient and to read preferences.
- **Sender:** `src/lib/notifications/send.ts` and `/api/notifications/send` also deliver pushes and build grouped emails. The existing external scheduler drives both.
- **New:** a service worker, which the app doesn't have yet, with `push` and `notificationclick` handlers. VAPID keys in the environment.
- **Dependency:** `web-push`, for the payload encryption and VAPID signing that push services require.
- **UI:** a settings sheet opened from the notifications bell, plus a row in the account menu. New copy in en, es and ar.
- **Email:** a grouped template in `src/lib/notifications/email`, unsubscribe headers and links, and a public unsubscribe route.
- **Out of scope:** daily or hourly digests, per-kind (rather than per-category) settings, quiet hours, and native app push.
