# Proposal

## Why

On a shared board a person sees other people's cards through the board, not because each card was shared with them. The board offered Leave on every card they did not own, but only a card shared with them directly can be left; for the rest the server refused, and the app said "No answer came. It may have gone through." Access to a card seen through a board ends by leaving the board, so there is nothing to leave on the card itself.

## What Changes

- A board tile offers Leave only on a card shared with the person directly. A card they see only through a shared board has no Delete or Leave on its tile, and keeps the same height as for everyone else.
- Delete/Leave in the selection bar skips such cards, and its confirmation warns that they are not the person's to remove.
- A refused leave is answered as a refusal, so the app says it could not be done rather than that it may have gone through.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `todos`: Delete from the board offers Leave only on cards shared with the person directly.
- `card-selection`: Delete/Leave leaves only the cards shared with the person directly and skips cards seen only through the shared board.

## Impact

- `src/components/card/todo-row.tsx`, `src/lib/todos/selection.ts`, `src/app/(app)/board-list.tsx`.
- `src/app/api/form-saves/todos/[id]/leave/route.ts` and `src/lib/todos/departure-mutations.ts`: a refusal is a 403.
- Tests: `src/lib/todos/selection.test.ts`, `e2e/shared-board-presentation.spec.ts`.
- Already built in commit 34fe95c; this change brings the specs in line.
