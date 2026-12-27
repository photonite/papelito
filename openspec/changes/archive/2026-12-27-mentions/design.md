# Design

## Context

See proposal.md for the motivation. These facts about the current code shape the design:

- Descriptions and comments are plain text, checked in the database: comments by `private.clean_comment`, which rejects anything outside 1 to 2000 characters, and descriptions by the description update. The client draws descriptions with `Rich` (`src/components/ui/rich.tsx`) and comments with a tokenizer in `src/lib/todos/timeline.ts`, which splits text into plain text, links and Google chips.
- Comment notifications are written inside `add_comment`, one unread row per person and todo (`notifications_unread_comments_idx`). Emails are claimed by `claim_due_emails` and sent by `src/lib/notifications/send.ts`.
- Invites store only a hash of the link token. `invite_to_todo` creates the invite, and `sendInviteEmail` sends the raw token right away (see `inviteAndAssignMutation`). So the server can't send an invite email later by itself.
- Members can't read `todo_invites`, so `Member visibility` holds at the database level.
- `board-deletion.tsx` already defers a server action until its toast ends, is replaced or the page is put away (`pagehide`, `visibilitychange`).
- Card search runs on the client, over the cards already loaded (`src/lib/todos/search.ts`).

## Goals / Non-Goals

**Goals:**
- One stored form for mentions, used by both kinds of text.
- Every access check happens in the database, so a forged request can't notify, invite or leak.

**Non-Goals:**
- Mentions in titles or subtasks.
- Showing where a card is mentioned.
- Rich-text editing. The fields stay plain textareas, and chips are drawn only when the text isn't being edited.

## Decisions

### Stored form: tokens in the text
A mention is stored inline as `@[u:<user uuid>]`, `@[i:<invite uuid>]` or `#[c:<todo uuid>]`. Text that only looks like a token but doesn't parse as one stays plain text.
*Instead of* a separate mentions table with offsets, which edits would keep breaking. Tokens keep ordering, editing, history and conflict handling exactly as they are today.

### The editor shows tokens as readable placeholders
While a field is being edited it stays a textarea. A chosen mention is inserted as `@Name` or `#Title`, and the client keeps a list of what it inserted. On save the client turns those back into tokens, and an inserted label that was edited away becomes plain text. Reopening the editor turns tokens back into labels. This keeps "picked, not typed": only labels the picker inserted become tokens.
*Instead of* a contenteditable editor, which brings a large new surface for IME, right-to-left text and mobile.

### Parse and validate in the database
A function `private.mentions(text)` returns the tokens in a text. The save paths for descriptions and comments use it to:
1. Measure the length with each token counting as one character, and refuse more than 50 mentions.
2. Refuse a `u:` that isn't the owner, a member or a board member of the todo, and an `i:` that isn't a pending invite of this todo. The invite case allows only the owner, since only the owner can create invites.
3. Find the `u:` people new in this save by comparing with the old text, then write `mentioned` notifications for them, never for the writer, and schedule the email.
4. In a comment, leave the mentioned people out of the `commented` upsert.
5. Delete the unread `mentioned` notifications for `u:` people no longer in the text, and do the same when a comment is deleted. That drops their pending emails too.

The stored length cap is raised to fit the tokens: 2000 plus 50 times 40 characters.
*Instead of* checking on the client, which a forged request would skip.

### Invite by mention, with the email held back
The owner's picker can return an address, which the client inserts as a placeholder token. In the save action, on the server, the owner's save first calls `invite_to_todo` for each address, swaps in the `i:` tokens, and then saves the text, in that order. The action returns `{inviteId, token}` for each invite it made. The save toast keeps those, and when it ends, is replaced, or the page is hidden, it calls a send endpoint with them (`sendInviteEmail`). Undo calls the existing withdraw endpoint.
*Instead of* storing raw tokens for a server-side delay, which would mean keeping live secrets at rest. The owner already sees raw invite links in the "no email went out" fallback, so the owner's client holding them is no new exposure.

### Resolve under the reader's access
A security-invoker function `resolve_mentions(ids)` returns, for each id, only what the caller may see:
- for `u:`, the current name and photo, when the caller shares a todo with that person
- for `i:`, the address to the owner, "pending" to others, the accepted user once it's accepted, and "gone" otherwise
- for `c:`, the title and color when the caller can open the card, otherwise only "private" or "deleted"

The card screen fetches this with the todo. Live updates refetch it when the text, the membership or invites change.

### One renderer, every output
`src/lib/mentions.ts` holds a tokenizer and `mentionText(text, resolved)`. `Rich` and the comment tokenizer draw chips from the tokenizer's pieces. Email, export, search and history call `mentionText` with what they resolved, so their output is readable text. Email and export resolve as their reader: the email's recipient, and the person exporting.

### Pickers reuse what exists
The `@` list combines the people already loaded for the card. For the owner it also uses the sources behind `email-combobox.tsx` (remembered addresses and Google contacts). The `#` list is `search.ts` over the loaded cards. Both use the combobox pattern from `email-combobox.tsx` for accessibility.

## Risks / Trade-offs

- [The tab is killed before `pagehide` runs, so the invite exists but no email went out] → The invite is still pending and visible in the people panel, where the owner can share the link, as with today's "no email went out" fallback.
- [Members see "invited person" chips they can't act on] → This is accepted, because `Member visibility` forbids more.
- [Placeholder labels and real text collide, for example two Danas] → The client maps each insertion by position and id, not by label text.
- [Token-aware length checks in two save paths could drift] → Both call the same `private.mentions`.
- [Each card screen resolves every mention it shows] → One batched call per todo load, at most 50 mentions per text.

## Migration Plan

This is additive. Existing text holds no tokens, so it renders as it does now. The migration adds `mentioned` to the notification kind check, the parser and resolver functions, and the changes to `add_comment` and `edit_comment` and the description update. To roll back, revert the functions. Any tokens already stored would then show as raw `@[u:...]` text, so roll back only before release.
