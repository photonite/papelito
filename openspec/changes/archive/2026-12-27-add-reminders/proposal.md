## Why

Cards have dates, times and repeat rules, but nothing tells a person when it is time to look at a card. People need to be pinged about a card at moments they choose, once or again and again, including cards that have no date at all, and for repeating cards like a weekly standup, every time it comes around.

## What Changes

- A person can add several **reminders** to any card they can read. Each reminder is personal: only the person who set it sees it and is notified by it.
- A reminder has one of three modes:
  - **Once**: at a moment they choose.
  - **Own rule**: from a moment, repeating by its own rule, using the same rules cards repeat by (every N days, weeks on weekdays, months, years, with an optional end). Works on any card, dated or not.
  - **Each time**: for every occurrence of a repeating card, at an offset from that occurrence, following the series when its date, time, rule or skips change. On a series with a time, the offset is in minutes, hours or days before its time. On a series without a time, it is "on the day" or "N days before", at a time of day.
- Times of Once and Own rule reminders, and the time of day of untimed Each time reminders, are kept in the person's zone at the moment they set it.
- A todo's reminders pause while it is done and resume when it is reopened; reminders missed meanwhile are not sent. Skipped and done occurrences are not reminded. A reminder more than an hour late is dropped (a repeating one moves on to its next moment).
- A person's reminders on a card are removed when the card is deleted or when they lose access to it.
- A reminder reaches its person as an in-app notification, a push and an email, through a new **Reminders** notification category with push and email on by default. Its push goes out at its moment, not 30 seconds later, and it is emailed even during the gap between emails. Reminders are the one notification a person causes themselves.
- A card shows a 🔔 to the person who has reminders on it, with the next one in its tooltip. Reminders are set, changed and removed on the card's screen, next to its date.
- Not in this change: snoozing, reminding other people, reminders without a card.

## Capabilities

### New Capabilities
- `reminders`: personal reminders on cards: their modes, when they fire, how they follow a card's series and status, who can see them, and where they are set and shown.

### Modified Capabilities
- `notification-preferences`: a new Reminders category, its defaults, and reminders join the kinds that can be emailed.
- `notifications`: a reminder notifies the person who set it, despite `Never notify the actor`, and is emailed at once like For you news.
- `push-notifications`: a reminder is pushed at its moment rather than 30 seconds after an event, and says it is a reminder.

## Impact

- Database: a new `reminders` table with row-level security (owner only), its next firing moment recomputed by the database when a card's date, time, zone, rule, occurrences or status change, and removal on card deletion or loss of access. A new notification kind and category.
- Sender: `POST /api/notifications/send` (`src/lib/notifications/send.ts`, `push.ts`) also turns due reminders into notifications on each tick, and advances repeating ones. Relies on the scheduler calling it every 15 to 30 seconds (`docs/notifications.md`).
- Reuse: `src/lib/todos/repeat.ts` (`Repeat`, `parseRepeat`, `nextOn`, `describeRepeat`) and `src/lib/todos/zone.ts`.
- UI: the card screen (a reminders section next to the date field), the card on the board (🔔), notification settings (a new row), the notification list, push and email text.
- Messages: en, es ("recordatorio") and ar.
