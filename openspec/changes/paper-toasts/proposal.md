# Proposal

## Why

The app has six toasts: undo of a completion, undo of a delete, a pin made by dropping, the result of a batch action, a new notification, and joining a board. Five of them are a dark pill (`bg-foreground text-background`), the one part of the app that ignores its paper look; only the joined toast is a paper card with an icon and an entrance. Each toast is built by hand in its own file, so they differ in small ways that people notice: some have a close button and some do not, one lasts 8 seconds and the rest 6, none of the dark ones move, and the timer runs out while someone is reaching for Undo.

## What Changes

- Every toast becomes a paper card, as the joined toast is today: the surface colour, a soft border and a shadow strong enough to stand out over a busy board, with an icon from the app's own set for its kind (done, deleted, pinned, selection, notification, joined).
- A toast rises in and fades out instead of appearing and vanishing; with reduced motion it only fades.
- Every toast has a close button. It can also be closed with Escape while focus is inside it, and with a sideways swipe on a touch screen.
- Every toast shows for 6 seconds, the pin toast included (8 today). The countdown pauses while the pointer is over the toast or focus is inside it, and starts again when it leaves.
- Where a toast offers Undo, the undo window is the toast's own countdown: a deleted note is deleted for good only when its toast ends, not while Undo is still on screen. Leaving the page still carries the deletion out at once, as today.
- A pause never keeps a completion's Undo past the time the server still accepts it.
- Pressing Undo closes the toast at once, in every toast.
- A new toast from the same place replaces the one showing, in place.
- The joined toast keeps its confetti and wiggle on top of the shared look.
- Positions stay as they are.

## Capabilities

### New Capabilities

- `toasts`: how the app's short messages look, enter and leave, how long they last and when they pause, how they are closed, and how a toast's countdown is the undo window of what it offers to undo.

### Modified Capabilities

None. The requirements that call for a message or an Undo (`todos`, `board-ordering`, `card-selection`, `notifications`, `boards`) do not change what they say; `toasts` adds how that message behaves.

## Impact

- A new shared toast component in `src/components/ui/`, with its styles; `src/app/styles/status.css` keeps only the joined toast's extras.
- The six toasts move onto it: `src/components/card/completion.tsx`, `src/components/board/board-deletion.tsx`, `src/components/board/bricks.tsx`, `src/components/board/board-selection.tsx`, `src/components/account/notifications-bell.tsx`, `src/components/sharing/joined-toast.tsx`.
- `board-deletion.tsx` deletes for good when its toast ends instead of on its own timer.
- Browser tests that find toasts by their test ids: `e2e/batch-card-actions.spec.ts`, `e2e/card-series.spec.ts`, `e2e/delete-from-board.spec.ts`, `e2e/notes.spec.ts`, and `src/components/card/completion.test.tsx`.
- No new strings beyond what the close button already uses, no data, API or server change.
