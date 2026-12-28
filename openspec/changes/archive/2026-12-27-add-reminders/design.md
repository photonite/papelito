## Context

See proposal.md for why. What exists and shapes this:

- Cards (`todos`) carry `due_date`, optional `due_time`, `time_zone` and a `repeat` jsonb. Done and skipped occurrences live in `card_occurrences`. The database validates rules (`private.valid_repeat`, `private.falls_on`) but cannot compute the next occurrence; that logic is in `src/lib/todos/repeat.ts` (`nextOn`, `currentOn`) and `src/lib/todos/zone.ts`.
- Notifications are rows in `notifications`. An external scheduler calls `POST /api/notifications/send` every 15 to 30 seconds, which runs `claim_due_pushes` then `claim_due_emails` and the TypeScript senders in `src/lib/notifications/`. Categories, channel choices, "email after a push", gaps and urgency are already decided there.

## Goals / Non-Goals

**Goals:**
- One place computes when a reminder next fires, the same code the browser uses for the bell's tooltip.
- No new scheduler, no new delivery path: a fired reminder is a notification row like any other.
- Edits to a card from any path (screen, bulk actions, import, occurrence ticks) keep each-occurrence reminders right without each path knowing about reminders.

**Non-Goals:**
- Sub-minute precision. A reminder fires on the first tick after its moment, so up to about 30 seconds late.
- Porting the repeat engine to SQL.

## Decisions

### One table, three modes
`reminders (id, user_id, card_id → todos on delete cascade, mode, zone, at, first_date, first_time, repeat, offset_minutes, offset_days, time_of_day, next_at, next_date, fired_at, version, computed, created_at)`, with a check per mode on which columns are set:

```
 once       at (timestamptz), zone (for display)
 own_rule   first_date, first_time, zone, repeat (same jsonb as cards, valid_repeat)
 each_time  offset_minutes            (card has a time)
            offset_days + time_of_day + zone   (card has no time)
```

Row-level security: select, insert, update and delete only where `user_id = auth.uid()` and the card is readable by them (the existing `todos` policy). A trigger refuses each_time on a card without `repeat`, the wrong offset kind for the card's time, and an 11th reminder for the same person and card.

Alternative: a table per mode. Rejected: the sender, the bell and the list all treat reminders alike, and three tables triple the policies.

### `next_at` is a cache computed in TypeScript, invalidated by the database
The sender owns the answer to "when does this fire next". The database only says "this may have changed":

```
 card date/time/zone/repeat/status change  --trigger-->  reminders.version += 1
 card_occurrences insert/update/delete     --trigger-->     (for that card's
 reminder edit by its person               --trigger-->      reminders)
                                                               |
 sender tick                                                   v
   1. recompute: rows with computed <> version ->
        next_at = nextMoment(reminder, card, max(now, fired_at + 1ms)), computed = version
        (null when paused; rows that will never fire again are deleted)
   2. fire: rows with next_at <= now and computed = version
             -> drop if next_at < now - 1 hour
             -> else insert notification (kind 'reminder')
             -> either way fired_at = next_at, version += 1 (so step 1 moves it on)
```

`nextMoment` lives next to `repeat.ts`, is unit tested, and is also what the card screen and the bell call, so the tooltip and the push always agree. Pausing on done, dropping missed moments, skipping done and skipped occurrences and following a moved series all fall out of "recompute from now against the card as it is".

A new or edited reminder waits for the next tick for its `next_at`; the screen and the bell compute the moment themselves with `nextMoment`, so nothing waits on screen. An answer is written only if `version` has not moved since it was claimed, so a card edited mid-tick is simply recomputed on the next one. Signed-in people cannot write `next_at`, `computed`, `version` or `fired_at` (column grants).

Alternatives: (a) port `nextOn` to SQL and compute in triggers. That duplicates the engine a second time (after `falls_on`) and invites drift, with daylight-saving math in plpgsql. (b) Recompute in every server action that edits a card. That misses import, bulk actions and future paths.

Trade-off: a card edit made less than a tick before a reminder's new moment can fire up to one tick late. That is within the spec's tolerance.

### Claiming is concurrency-safe
Firing goes through a `security definer` function that uses `for update skip locked`, as `claim_due_pushes` does, and the notification insert and the version bump happen in one transaction. The notification's `reminder_id` plus `remind_at` is unique, so two concurrent senders cannot fire one moment twice. Recomputing needs no lock: answers carry the version they were computed for.

### A fired reminder is an ordinary notification
New kind `reminder` in the Reminders category, `actor_name` empty, `todo_id` the card (the occurrence's card when one is kept for that date), and for an occurrence the title "title · date" as occurrence notifications already use, plus `remind_date`. `push_due_at = now()` (no 30-second wait). `email_due_at` follows the existing rules: an hour after a delivered push, or now when no device received it, urgent like For you. `notification_holds` is extended so a reminder notification is dropped before push or email when its person can no longer see the card, the todo is done, or its date of the series is done or skipped. Removing the reminder after it fired does not take back what it already sent (a once reminder is gone as soon as it fires).

Push tag: `reminder:<reminder_id>:<moment>`, not the card's tag, so it neither replaces nor is replaced by other news about the card. The burst collapse skips reminder rows.

### Access loss is enforced at read and at fire
When someone leaves a card or loses a board, no trigger chases their reminders. RLS hides reminders on cards they can no longer read, and the fire step checks readability and deletes the row instead of notifying. The observable behavior is the spec's "removed". Deleting a card cascades.

Alternative: triggers on every membership path (todo members, board members, link access, ownership transfer). Rejected: there are many, and missing one would leak a notification. The fire-time check is one place.

### Zones
Once reminders store an absolute `at`. Own-rule and untimed each-time reminders store a wall-clock date or time plus the zone they were set in, and are converted with the same helpers the card series uses. A timed each-time reminder is an offset from the occurrence's absolute moment in the card's own zone.

## Risks / Trade-offs

- [The scheduler stops] → Reminders are late or dropped after an hour. This is no different from today's emails. `docs/notifications.md` gains a line that reminders depend on the 15 to 30 second tick.
- [Recompute load on big bulk edits] → Rows to recompute are claimed in batches per tick (limit, ordered by `next_at`), and a reminder not yet recomputed at its moment waits for its recompute rather than firing on an old time.
- [`nextMoment` and the bell disagree with the sender] → They are the same function; the unit tests cover daylight-saving changes, skips, done occurrences, ended rules and pause or resume.
- [A reminder fires on a card a person just lost] → The fire-time readability check runs in the same transaction as the insert.

## Migration Plan

One additive migration: the table, its policies and checks, the invalidation triggers on `todos` and `card_occurrences`, the recompute and fire functions, the new notification kind and category with default channels, and the stale-check extension. No existing data changes. To roll back, drop the table and functions and remove the kind. Reminder notifications already created stay readable as ordinary notifications.
