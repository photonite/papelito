# Proposal

## Why

People already talk about a card in its description and comments, but they can't point at someone or at another card. To get a person's attention they rely on the comment notification, which goes to everyone. To refer to another card they copy its title. To bring someone new in, the owner leaves the text and goes to the share panel.

## What Changes

- Typing `@` in a card's description or in a comment opens a list of people, and typing `#` opens a list of cards. A mention is made only by picking from that list. Typed text alone, such as `@Dana`, stays plain text.
- In the `@` list, everyone sees the people on the card: the owner, members, and the people who have it through a shared board. The owner also sees remembered invite addresses and Google contacts.
- When the owner saves text that mentions someone outside the card, that person is invited. No confirmation is asked. The save toast names who was shared with and offers Undo, and the invite email goes out only when the toast ends.
- A mentioned person who is already on the card gets an in-app notification and a delayed email, but only for mentions new in that save. In a comment, that notification replaces the usual comment notification for that person. Mentions in the description notify, which is an exception to the rule that description edits are silent.
- In the `#` list are the cards the writer can open. A card mention is a chip that opens the card. A reader who can't open it sees "private card", and once it's deleted everyone sees "deleted card". Card mentions notify nobody, and a card shows no list of where it's mentioned.
- Mentions are stored in the text as ids and shown under the reader's own access: a person's current name, "invited person" for a pending invite that a member sees, or "someone" once that invite is gone.
- A mention counts as one character toward the 2000-character limit.

## Capabilities

### New Capabilities

- `mentions`: picking people and cards in a description or comment, what each kind of reader sees for a mention, who can be mentioned, invite on mention, and which mentions notify.

### Modified Capabilities

- `notifications`: description edits notify the people newly mentioned in them, and a mention notification replaces the comment notification for the person it names.
- `comments`: comment text can hold mentions, which count as one character toward its length.
- `todos`: the description can hold mentions, which count as one character toward its length.

## Impact

- Database: a mention parser and validation in the description and comment save functions (`add_comment`, `edit_comment`, and the description update), a `mentioned` notification kind with its email, and a function that resolves mention ids under the reader's access.
- Invites: the owner's save creates invites through `invite_to_todo` and hands back their links. The email is sent when the save toast ends, following the deferral pattern in `src/components/board/board-deletion.tsx`. Undo withdraws the invite through the existing withdraw endpoint.
- UI: a mention picker on the description field (`src/components/card/inline-field.tsx`) and the comment field (`src/components/card/timeline.tsx`), reusing `src/components/sharing/email-combobox.tsx` and `src/lib/todos/search.ts`. Chip rendering is added to `src/components/ui/rich.tsx` and the comment tokenizer in `src/lib/todos/timeline.ts`.
- Places that read the stored text show names, not ids: notification emails (`src/lib/notifications/email.ts`), export (`src/lib/export/`), search matching, and description history in the timeline.
- New strings in every locale.
