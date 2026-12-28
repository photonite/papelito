# Tasks

## 1. Baseline

- [x] 1.1 Record the top queries by total time and by mean time from the Supabase query performance report (`pg_stat_statements`) in `baseline.md` in this change; verify the file lists at least the top 10 with calls, mean and total time
- [x] 1.2 Count the Supabase calls of one reload of `/` and of one reminder save on the local stack, from the gateway container's access log, and add both counts to `baseline.md`; verify both numbers are recorded with the command used
- [x] 1.3 Check whether the production project uses asymmetric JWT signing keys and note it in `baseline.md`; verify the note says whether `getClaims()` will verify locally
- [x] 1.4 After `npm run test:db:noise`, run `explain analyze` as a real user for `todo_overview()`, the `BoardList` `todos` select, the `profiles` select and `get_deletable_cards()` on the local stack, and add the times to `baseline.md`; verify all four are recorded

## 1b. Access work once per call

- [x] 1b.1 Add pgTAP cases for any visibility path the tests miss (owner, member, shared-board guest, board admin, people on a card placed on a shared board, subtasks under each) for `todos`, `profiles` and `todo_overview()`; verify `npm run test:db` passes on the current rules
- [x] 1b.2 Add a migration with `private.visible_todos()` and rewrite `todo_overview()` with set-based queries over it, plus a pgTAP test that compares its output with the old function's for every noise user; verify `npm run test:db` passes and the time from task 1.4 is lower
- [x] 1b.3 Rewrite the `todos` select policy over `private.visible_todos()`; verify `npm run test:db` passes unchanged and the `todos` time from task 1.4 is lower
- [x] 1b.4 Add `private.connected_people()` and rewrite the `profiles` select policy over it, keeping `is_connected()` unchanged as the reference for single rows and for the test; verify `npm run test:db` passes unchanged and the `profiles` time from task 1.4 is lower
- [x] 1b.5 Check the plan of `get_deletable_cards()` and give it the same set-based treatment if it has the per-row pattern; verify `npm run test:db` passes and record the time (or why it was left)
- [x] 1b.6 Verify the board suites pass against the new rules: `npx playwright test e2e/notes.spec.ts e2e/board-sharing.spec.ts e2e/board-people.spec.ts e2e/shared-board-presentation.spec.ts`, and record the times after the rewrites in `baseline.md` (notes, board-people and shared-board-presentation pass; board-sharing "shares an existing board, joins by link, and manages members" times out the same way with the old rules restored, so it is not caused by this change)

## 2. Session checks

- [x] 2.1 If task 1.3 found symmetric keys, switch the production project to asymmetric signing keys (the user does this in the dashboard); verify that signing in and out still works on production (not needed: production already signs with ES256, see baseline.md 1.3)
- [x] 2.2 Make `requireUser()` use `getClaims()` (without `cache()`: it did not merge the two calls with `cacheComponents` on, and local verification makes them cheap), building `user` from the claims; update any caller that reads a field the claims do not carry; verify `npx tsc --noEmit -p .` and `npx vitest run` pass
- [x] 2.3 Use `getClaims()` in `src/proxy.ts` and in `authorizeSave()`, keeping the cookie refresh, the login redirects and the 401/503 responses; verify `npx playwright test e2e/session-auth.spec.ts e2e/form-save-transport.spec.ts` passes
- [x] 2.4 Recount as in task 1.2; verify the reload has no Auth calls left except at most one for the cookie refresh, and the save has none, and record the counts in `baseline.md`

## 3. One account load

- [x] 3.1 Give `BoardList` and `Flags` the same column constants for `todos`, `board_cards` and `board_preferences`, and call `todo_overview` and `get_shared_boards` with `{ get: true }` in both, so Next merges each pair; verify `npx tsc --noEmit -p .` and `npx vitest run` pass
- [x] 3.2 Verify the board and flag suites still pass: `npx playwright test e2e/notes.spec.ts e2e/board-sharing.spec.ts e2e/shared-board-presentation.spec.ts e2e/unsorted-cards.spec.ts e2e/batch-card-actions.spec.ts` (all pass except board-sharing "shares an existing board, joins by link, and manages members", which already failed before this change, see 1b.6)
- [x] 3.3 Recount the reload as in task 1.2; verify it fell by the number of shared queries and record it in `baseline.md`

## 4. Board load in parallel

- [x] 4.1 Add a migration that moves the read rules of `todo_members`, `todo_assignees`, `todo_attachments`, `todo_entries` and `todo_activity` from the per-row `owns_todo or is_recipient` check to `private.visible_todos()`, with an `access_sets` comparison of the rows each person reads; verify `npm run test:db` passes (replaces the comment-count view: the view would still run the per-row check, for a small payload)
- [x] 4.2 Start the notification query inside the main `Promise.all`, and merge the notices' and the board's mention lookups into one call; verify `npx playwright test e2e/mentions.spec.ts e2e/notification-settings.spec.ts` passes (the two mention lookups stay separate: the notices' one needs the comments query's result, so merging them would not save a step; they now run alongside each other instead of one after the other)
- [x] 4.3 Recount the reload as in task 1.2; verify it is lower than after group 3, that nothing waits on an unrelated call, and record it in `baseline.md` (the count stays 21: group 4 removes a step in a row and per-row work, not calls)

## 5. Reminder save

- [x] 5.1 Read the person's reminders together with the card in `saveReminderMutation` (the `reminders` policy already limits them to their own), instead of a second query; the card read stays because `parseReminder` validates against the card's fields; verify `npx vitest run` and `npx playwright test e2e/reminders.spec.ts` pass, including each error case
- [x] 5.2 Recount the save as in task 1.2; verify it makes at most 2 calls and record it in `baseline.md`

## 6. Integration

- [x] 6.1 Run `npm run test:db` with noise data and `npm run test:e2e:full` once; verify both pass (database: 34 files, 1,220 tests pass with noise. Browser: the faster loads exposed tests that matched a card or control twice, because Next keeps visited pages hidden in the document and a placeholder briefly overlaps the screen; `card-series`, `reminders` and `shared-board-presentation` now match only the visible screen or cards. Full run 108 passed + reruns of every affected suite pass; `unsorted-cards` is flaky, passing on retry)
- [ ] 6.2 After deploying, time one reload and one reminder save in production with DevTools, as in the baseline, and add before and after numbers to `baseline.md`; verify both are recorded next to the call counts

## Workflow follow-up

- Start the "instant interactions" change (showing saves right away).
- If production is still slow on bad days at these call counts, decide whether to change the Supabase compute size.
- Archive this change after review.
