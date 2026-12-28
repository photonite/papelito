# Proposal

## Why

The card's own fields, pins, status and board moves show the change at once. A card's details don't: posting a comment, setting a reminder or removing an attachment holds the person until the server answers and the page reloads. In production that wait was 4.7 s for a reminder. `speed-up-backend` shortened the wait, but the person still waits for every save, and a slow network brings it back.

## What Changes

- **Comments**: a posted comment shows at once in the conversation, marked as saving, and the field clears for the next one. Edits show the new text at once. A deleted comment disappears at once.
- **Subtasks and subnotes added from the same field** show at once as saving lines, since they share the comment field and would otherwise keep it locked.
- **Reminders**: adding, changing and removing one shows in the panel at once, marked as saving, using the same wording the panel already shows. The bell's count and next time follow.
- **Deleting a subtask or an attachment** hides it at once.
- **When a save fails**, the item comes back as it was (or, for a new comment, the text goes back in the field), with the message on it. The save also appears in the existing Save activity panel with its recovery.
- **Waiting stays** for invitations, share links, and accepting or declining an invitation. These send email or change who can see what, so a wrong "done" costs more than a short wait.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `form-operations`: adds requirements that card details show saves at once and put back what failed, and names the saves that still wait for the server.

## Impact

- Client components: `src/components/card/timeline.tsx` (comment, edit, delete and the composer), `use-todo-composer-save.ts`, `reminders.tsx`, `subtasks.tsx`, `attachments.tsx`.
- Save plumbing: `src/components/saving/use-tracked-action.ts` and the operation owner, which already keep each pending save and its draft.
- No server, API or database changes. The routes and their answers stay as they are.
- Browser tests that wait for "saving" states on these items will change.
