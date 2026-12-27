# Tasks

## 1. Token format and text output

- [x] 1.1 Add `src/lib/mentions.ts`: a tokenizer for `@[u:…]`, `@[i:…]` and `#[c:…]` with UUID checks, where malformed tokens stay text, plus `mentionText(text, resolved)` and the one-character length count; verify with unit tests covering valid, malformed and adjacent tokens, right-to-left text, and the length count
- [x] 1.2 Add the chip strings ("invited person", "someone", "private card", "deleted card", "too many mentions", "Shared with …") to every locale, with Spanish using "papelito" for cards; verify that the i18n key check passes

## 2. Database: parse, validate, notify

- [x] 2.1 Migration: `private.mentions(text)`, the token-aware length check (2000 shown, at most 50 mentions, raised stored cap) in `clean_comment` and the description update; verify with database tests that 1990 shown characters with 5 mentions passes, 51 mentions is refused, and a comment of only a mention is accepted
- [x] 2.2 Migration: refuse `u:` mentions of people not on the todo or its shared boards, and `i:` mentions that aren't a pending invite of this todo or aren't written by the owner; verify with database tests that forged member and owner requests are refused
- [x] 2.3 Migration: add the `mentioned` notification kind, written for `u:` people new in a save (not the writer) with an email due in 30 seconds, kept out of the `commented` upsert, and deleted when the mention is removed or the comment is deleted; extend `claim_due_emails` to drop the email when the mention is gone; verify with database tests covering a description mention, a re-save, a board-only person, self-mention, mention plus comment for one person, and removal before the email is due
- [x] 2.4 Migration: `resolve_mentions(ids)`, security invoker, returning name and photo for people the caller shares a todo with, an address only to the owner for `i:`, "pending" or the accepted user or "gone" otherwise, and title and color only for cards the caller can open; verify with database tests that a member gets no invite address and no title for a private card through a direct call

## 3. Showing mentions

- [x] 3.1 Draw chips in `Rich` (description) and the comment tokenizer in `src/lib/todos/timeline.ts`, from what the todo load resolved: person chips with photo, card chips that open the card on the right board, and the fallback labels; verify with unit tests in `timeline.test.ts` and a new `rich` test for each resolution state
- [x] 3.2 Refetch resolutions on live changes to text, membership and invites; verify with a browser test that "invited person" becomes the name when the invite is accepted while the card is open
- [x] 3.3 Use `mentionText` in notification and comment emails (`src/lib/notifications/email.ts`), export (`src/lib/export/`), description history in the timeline, and search matching and excerpts (`src/lib/todos/search.ts`); verify that unit tests in `email.test.ts`, `render.test.ts` and `search.test.ts` show names and never ids
- [x] 3.4 Add the `mentioned` notification copy and email (`src/lib/notifications/copy.ts`, `email.ts`); verify that `email.test.ts` renders the writer, the todo and the text

## 4. Picking mentions

- [x] 4.1 Add a mention picker on the description field (`inline-field.tsx`) and the comment field, opened by `@` and `#`, using the combobox pattern from `email-combobox.tsx`: inserted labels tracked by position, converted to tokens on save and back to labels on edit, and labels edited away left as text; verify with unit tests for insert, save, reopen, an edited-away label and two people with the same name
- [ ] 4.2 Fill the `@` list with the people on the card (owner, members, board people, never the writer), and for the owner add remembered addresses and Google contacts; fill the `#` list with `search.ts` over the loaded cards; verify with unit tests for the member and owner lists, plus a check by eye that a phone keyboard keeps the list visible
- [x] 4.3 Accessibility: list announced as suggestions, arrow, Enter and Escape keys, chips read as what they show, and right-to-left order; verify with a browser test that does it keyboard-only and with a check in Arabic

## 5. Invite by mention

- [x] 5.1 In the owner's description and comment save actions, invite each picked address through `invite_to_todo` (reusing an existing pending invite), swap in `i:` tokens before saving, and return `{inviteId, token}` for each new invite; verify with an action test that members' address mentions are refused
- [x] 5.2 Hold the invite email: the save toast names the invited addresses and, on timeout, close, replacement or `pagehide` or `visibilitychange`, sends via `sendInviteEmail` (following `board-deletion.tsx`), while Undo withdraws the invites through the existing withdraw endpoint; verify with a browser test that Undo sends no email and the chip reads "someone", that a toast ending sends the email, and that a hidden page sends it

## 6. Check the whole

- [ ] 6.1 In a three-person shared card plus a board-only person, run through the spec scenarios in `specs/mentions/spec.md` and `specs/notifications/spec.md` in the running app, in English and Spanish, on a phone and on a desktop; verify that each scenario holds and fix any that don't
- [x] 6.2 Run the full test suite before committing

## Workflow follow-up

- Archive the change once it's merged.
