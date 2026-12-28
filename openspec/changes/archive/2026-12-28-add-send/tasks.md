# Tasks

## 1. The text

- [x] 1.1 Move the date words out of `DueDate` into a pure function that `DueDate` calls; verify the existing due-date and card tests pass unchanged
- [x] 1.2 Lift `isolate` from the Markdown export into `src/lib/text-direction.ts` and use it from there; verify the export render tests pass unchanged
- [x] 1.3 Add `sendText` in `src/lib/send/text.ts` (title, date, description with mentions as names, direct sub-items marked ☑/☐ for todos and unmarked for notes, empty parts left out); verify unit tests cover every scenario under "What the text holds", "Only what the person can see" and "Text keeps its language and direction"

## 2. Sending

- [x] 2.1 Add the send step: share sheet when there is one, clipboard otherwise, silence on cancel, a failure that can be retried; verify unit tests with stubbed `navigator.share` and `navigator.clipboard` cover each branch of "Where the text goes"

## 3. The control

- [x] 3.1 Draw the new Send glyph (a forward arrow, since Export's is already an arrow leaving a tray) in the paper style; verify it differs from the Share, Export and `SendGlyph` icons
- [x] 3.2 Add Send and its format menu, holding Text, with an aria-label and tooltip; verify a markup test covers its name and menu, and the send e2e suite covers choosing Text and closing without choosing
- [x] 3.4 Add the card's ⋯ more-actions menu: Style alone stays on the toolbar; boards, a convert-to row for the kind, Send, Export and Delete/Leave become rows (`row`/`from` as `ExportButton` has), shown only in view mode and only to those who may use each; verify the send e2e suite covers an owner's and a member's menu and the delete confirmation
- [x] 3.5 Update the e2e suites that press the moved buttons directly (board-button, export-card-button, kind-button, delete, leave) to open the menu first; verify those suites pass
- [x] 3.3 Add the messages (Send, Text, Copied, Couldn't send) in `en`, `es` and `ar`, saying "papelito" where Spanish names a note; verify the message-key test passes

## 4. Verification

- [ ] 4.1 In the running app, send a note with sub-items and a mention from a phone-sized browser and from desktop Firefox; verify the share sheet path and the copy path both deliver the text the spec describes, and that the card's activity is unchanged
- [x] 4.2 Run the full test suite before committing; verify it passes
