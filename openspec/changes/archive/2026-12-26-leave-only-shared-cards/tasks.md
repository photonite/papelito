# Tasks

## 1. Leave only what was shared directly

- [x] 1.1 In `src/components/card/todo-row.tsx`, offer Leave only when the person is a direct member of the card, and keep an empty spot of the button's size in the footer otherwise; verify in `e2e/shared-board-presentation.spec.ts` that a board member sees no departure button on the owner's card, still has one on their own, and that every card has the same height for everyone
- [x] 1.2 In `src/lib/todos/selection.ts` and `src/app/(app)/board-list.tsx`, pass whether the person is a direct member and skip board-only cards from Delete/Leave as `notYours`; verify with the new case in `src/lib/todos/selection.test.ts` and with `e2e/batch-card-actions.spec.ts` passing
- [x] 1.3 Answer a refused leave with 403 in `src/app/api/form-saves/todos/[id]/leave/route.ts`; verify in `e2e/shared-board-presentation.spec.ts` that a member's direct leave request for a board-only card gets 403
