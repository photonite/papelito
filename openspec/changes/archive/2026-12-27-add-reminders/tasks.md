## 1. When a reminder fires (pure logic)

- [x] 1.1 Add `nextMoment(reminder, card, occurrences, now)` beside `src/lib/todos/repeat.ts`, covering once, own rule and each time (timed offset, untimed day plus time of day), pause while done, ended rules and skipped or done occurrences, and returning null when paused or ended; verify with unit tests for each mode, a daylight-saving change in Madrid, a skipped occurrence, a ticked occurrence, done then reopened (missed moments dropped) and a rule ending after N times
- [x] 1.2 Add reminder validation (mode fields, each time only on repeating cards, minutes only on timed series, once not in the past, at most 10 per person and card, rule via `parseRepeat`); verify with unit tests for each refusal in the reminders spec
- [x] 1.3 Add `describeReminder` (in words, for the list and screen readers) with en, es ("recordatorio") and ar messages; verify unit tests for "Every week on Monday, 09:00" and "15 minutes before each time" in all three languages

## 2. Database

- [x] 2.1 Migration: `reminders` table, per-mode checks, RLS limited to the owner on cards they can read, and the trigger that refuses each time on non-repeating cards, wrong offset kinds and an 11th reminder; verify with `supabase/tests/reminders.test.sql` (Sam cannot read, change or delete Lena's reminder; each refusal; a card delete cascades)
- [x] 2.2 Invalidation triggers that mark a card's reminders stale on changes to its date, time, zone, repeat or status, on `card_occurrences` changes, and on reminder edits; verify in the same SQL test that each change sets `stale` and unrelated edits (title, color) do not
- [x] 2.3 Add the `reminder` notification kind, the Reminders category with push and email on by default, and allow it to be emailed; verify in the SQL tests that the defaults read as on for a person with no choices
- [x] 2.4 `security definer` functions to claim stale reminders and to fire due ones (`for update skip locked`, fire-time readability check that deletes instead of notifying, drop if more than an hour late, notification insert with `push_due_at = now()` and the occurrence's card, unique on reminder plus moment, advance in the same transaction); verify with SQL tests for a lost-access reminder, a late one, and two concurrent claims firing once
- [x] 2.5 Extend the stale checks used before push and email so a reminder notification is dropped when its todo is done or its reminder is gone, and treat Reminders as urgent in `claim_due_emails`; verify with SQL tests for done-in-the-meantime and a reminder during the email gap
- [x] 2.6 Regenerate `src/lib/supabase/database.types.ts` and verify the project type-checks

## 3. Sender

- [x] 3.1 In `POST /api/notifications/send`, recompute stale reminders with `nextMoment` in batches, then fire due ones, before pushes; verify with route tests that a stale reminder gets its moment and a due one becomes a notification in the same tick
- [x] 3.2 Reminder pushes: wording (reminder, card title, occurrence date, no actor), tag `reminder:<id>:<moment>`, excluded from burst collapse; verify `pushesFor` unit tests for the wording in es, the tag and a burst of 8 plus a reminder giving two pushes
- [x] 3.3 Reminder emails: say it is a reminder, name and link the card, show it like other notification emails, and include the Reminders category in unsubscribe; verify email rendering tests and an unsubscribe test that turns off only Reminders
- [x] 3.4 Document in `docs/notifications.md` that reminders depend on the 15 to 30 second scheduler tick and are dropped after an hour late; verify the doc names the hour limit

## 4. Setting and showing reminders

- [x] 4.1 Server action to add, change and remove a reminder (validation from 1.2; the sender computes `next_at` on its next tick); verify action tests for add, change, remove and the 11th refused
- [x] 4.2 Reminders section on the card's screen next to the date: list in words, add with quick choices from the card's date (at its time, 1 hour before, 1 day before), choose a moment, own rule with the card repeat picker, each time only on repeating cards, keyboard and screen reader usable, icons with aria-label rather than visible text; verify component tests and a check with only the keyboard
- [x] 4.3 Bell on the card on the board for the viewer's own reminders, hidden while the todo is done, tooltip and read-out with the next moment from `nextMoment`, shown in the viewer's zone with the reminder's zone alongside when they differ; verify component tests for shown, paused, and not shown to Sam
- [x] 4.4 Reminders row in the notification settings and the reminder notification in the list (opens the card or occurrence); verify the settings and list tests

## 5. End to end

- [x] 5.1 `e2e/reminders.spec.ts`: Lena adds a once reminder and an each-time reminder on a repeating note, the sender endpoint is called, she gets the in-app notification, and Sam on the same card sees no bell and gets nothing; verify the spec passes with the targeted e2e run
- [x] 5.2 Run the full test suite before committing and verify it passes

## Workflow follow-up

- Archive the change after review, then verify the new `reminders` spec and the three modified specs in `openspec/specs/`.
