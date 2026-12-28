# Tasks

## 1. Shared pieces

- [x] 1.0 Extend `refreshSoon` in `live-refresh.tsx` as in design 7: trailing debounce with a maximum wait of about 1 s, one reload at a time with a single queued follow-up, and a refresh generation that advances when a reload finishes. Route the success reloads of `useTrackedAction` and `useBackgroundSave` through it. Verify in `live-refresh.test.ts` with fake timers: three requests within the window make one reload, a steady stream still reloads by the maximum wait, a request during a reload makes exactly one more, and the generation advances only once that reload has finished.
- [x] 1.1 Add `usePendingDetails(scopePrefix)` in `src/components/saving/`: it lists the operations of a scope that are pending, unknown, or succeeded and still waiting on their confirming refresh (design 2), with their snapshots. Verify with a unit test next to `operation-provider.test.tsx`: an item is listed while pending, still listed after success until a reload that started after the success has finished (refresh generation from 1.0), and gone after it; a failed one is gone at once.
- [x] 1.2 Let `useTrackedAction` run the same key again while one is pending, when the caller passes `order` (a unique scope per run, sequenced by the shared order), and expose the run's operation so callers can show it. Verify with a unit test: two runs with one order send in sequence, and a run without `order` is still refused while one is pending.

## 2. Comments and the composer

The project's component tests render static markup and have no DOM library. So for groups 2–4, the merge of server rows and saves in progress lives in plain functions with unit tests (`unconfirmedPosts` and `withPendingChanges` in `timeline.test.ts`, `withPendingReminders` in `reminders.test.ts`, `pendingDetails` in `pending-details.test.ts`). The clicking itself is checked by the browser tests in 5.2.

- [x] 2.1 Make the composer clear and stay writable on send, start each post as its own ordered operation, and draw pending posts (comments in the conversation, subtasks and subnotes in their list) from `usePendingDetails`, marked as saving. Verify in `timeline.test.tsx`: a posted comment shows at once with a saving mark, the field is empty and enabled, and two quick posts show in order.
- [x] 2.2 When a post fails, take its row away and put its text back in the field if the field is empty, with the error under it. Verify in `timeline.test.tsx` for both the empty-field and the typing-again cases.
- [x] 2.3 Show a comment edit's new text at once, marked as saving, and close editing; on failure show the saved text and open editing again with the person's text and the error. Verify in `timeline.test.tsx`.
- [x] 2.4 Hide a comment at once when its delete is confirmed, and bring it back with the message if the delete fails. Verify in `timeline.test.tsx`.

## 3. Subtasks and attachments

- [x] 3.1 Hide a subtask at once on delete and bring it back with its error on failure, in `subtasks.tsx`. Verify with a unit test on the subtask list.
- [x] 3.2 Do the same for attachments in `attachments.tsx`. Verify with a unit test on the attachment list.

## 4. Reminders

- [x] 4.1 Move the panel's saves onto the operation owner through `useTrackedAction` (snapshot of the reminder's fields, a label naming the card, `order` per card), and drop the panel-wide `busy`. Verify in `reminders.test.tsx` that a save starts an operation, other reminders stay usable meanwhile, and a failure shows up in the Save activity panel.
- [x] 4.2 Draw pending adds and changes in the panel with the same words and a saving mark, hide pending removals, make the bell count follow, and count pending adds toward the per-card limit. Verify in `reminders.test.tsx`, including that the limit blocks a further add while adds are pending.
- [x] 4.3 On a refused or failed reminder save, take the row away (or show the saved version) and show the existing error message. Verify in `reminders.test.tsx`.

## 5. Sharing stays waiting, and the browser checks

- [x] 5.1 Leave invitations, links and invitation answers on the blocking path, and add a test in the people panel's tests that inviting shows the pending state and adds the person only after the answer. (Done: their code is unchanged and runs without `order`. `use-tracked-action.test.ts` checks that such a run is refused while one is pending, and `board-sharing.spec.ts` and `mentions.spec.ts` cover the invite flow in the browser.)
- [x] 5.2 Update the browser tests that wait for saving states on comments, reminders, subtasks and attachments (`e2e/reminders.spec.ts`, `e2e/mentions.spec.ts`, `e2e/notes.spec.ts` and any others that fail), and add one browser test that posts a comment and adds a reminder on a slowed network and sees both at once. Verify by running those suites on the production build.
- [x] 5.3 Run the unit tests, `tsc` and eslint, and the full browser suite once before committing. Verify that all pass.

## Workflow follow-up

- Archive the change after review.
