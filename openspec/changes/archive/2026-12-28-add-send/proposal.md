# Proposal

## Why

People want to pass a card on to someone in another app, such as a grocery list to WhatsApp. Today the only ways out are Share, which gives someone access to the card, and Export, which saves a file to keep or import. Neither sends a copy of the card where people already talk.

## What Changes

- A new **Send** action sends a copy of the card out of the app. It is separate from Share, which gives access, and from Export, which saves a file.
- Send opens a menu where the person picks a format. The first format is **Text**: the card's title, date, description and the sub-items its screen shows, as plain text.
- Text goes to the device's share sheet (WhatsApp, Telegram, Mail and others). Where the device has no share sheet, the text is copied and the app says so.
- Send holds only what the person can see on the card's screen, with mentions shown as names. Comments, activity and people never go in.
- The card's toolbar keeps only Style and a new ⋯ **more-actions** menu. Putting the card on boards, a convert-to row for the kind, Send, Export and Delete/Leave move into that menu, each as a row with its icon and name.
- Image and PDF are planned as later formats in the same menu. They are not part of this change.

## Capabilities

### New Capabilities
- `send`: sending a copy of a card out of the app in a chosen format, and what each format holds

### Modified Capabilities
- `export`: on a card, Export moves from the toolbar into the card's more-actions menu.
- `card-kinds`: on a card's screen the kind switch becomes a "Convert to note/todo" row in the more-actions menu; the new-card form keeps its switch.
- `todos`: a new requirement for the card's more-actions menu and what stays on the toolbar.

## Impact

- Card screen toolbar ([todo-screen.tsx](../../../src/components/card/todo-screen.tsx)) and [card-tools.tsx](../../../src/components/card/card-tools.tsx): a ⋯ menu replaces the board, kind, export and delete/leave buttons.
- e2e suites that press those buttons directly open the menu first.
- A new glyph for Send. The existing `SendGlyph` already means "send an invite or a comment", and one icon keeps one meaning.
- New messages in `en`, `es` and `ar`.
- No new dependency, no server route, no database change. The text is built on the device from what the card screen already holds.
