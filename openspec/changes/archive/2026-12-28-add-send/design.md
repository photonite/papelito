# Design

## Context

See proposal.md for why. Export, the closest feature, works on the server: [export-panel.tsx](../../../src/components/transfer/export-panel.tsx) fetches `/api/export/card/[id]`, then saves the file. The card screen ([todo-screen.tsx](../../../src/components/card/todo-screen.tsx)) already holds what Send's text needs: the card, its direct sub-items (`subtasks`), the names of its mentions (`useMentions()`) and the person's language.

## Goals / Non-Goals

**Goals**
- A Send menu that later formats (Image, PDF) join without changing the control.
- Text built on the device, with no request before the share sheet opens.

**Non-Goals**
- Sending a board, or several cards at once.
- Sub-items below the first level: the card screen lists only direct sub-items, and Send holds what the screen shows.
- Formatting the text for a particular app (WhatsApp `*bold*` and the like).

## Decisions

### Build the text on the client, with no fetch
`navigator.share` must be called while the tap still counts as a user gesture. Safari on iOS drops that permission across an `await` of a network request, so a server round trip like Export's would make sharing fail. Everything the text needs is already in the card screen's props and context.
*Alternative:* reuse the Markdown export on the server. Rejected for the gesture problem, and because its output is Markdown, not plain text.

### One pure function makes the text
`sendText(card, subItems, words)` in `src/lib/send/text.ts` returns the string. `words` supplies the date line, the mention names and the done/open marks. Keeping it pure lets unit tests cover every spec scenario without rendering anything.
- **Mentions:** reuse `mentionText` from [mentions.ts](../../../src/lib/mentions.ts) with the screen's resolved names, as email and export already do.
- **Date:** the card screen's date words come from `DueDate` ([due-date.tsx](../../../src/components/card/due-date.tsx)), which handles repeats, time zones and the person's language. Move the part that builds its words into a pure function that `DueDate` and `sendText` both call, so the text says what the screen says. No new date logic.
- **Direction:** wrap right-to-left text people wrote in Unicode isolates, as `isolate` in [markdown.ts](../../../src/lib/export/markdown.ts) does. Lift that one helper into `src/lib/text-direction.ts` and use it from both places.
- **Marks:** `☑` done and `☐` open for todos, nothing for notes. They are plain characters that every chat app shows.

### Share sheet first, then the clipboard
```
choose Text --> navigator.share exists? --yes--> share({ text })
                     | no                          |-- AbortError --> say nothing
                     v                             |-- other error --> clipboard
              clipboard.writeText(text)
                     |-- ok   --> toast "Copied"
                     |-- fail --> toast "Couldn't send", menu stays open
```
Only `text` is shared, with no `title`: WhatsApp and other chat apps put a title before the text, and the text already starts with it, so the title would read twice. Mail loses a subject line, which is the smaller cost.
*Alternative:* a `wa.me/?text=` link. Rejected: it only reaches WhatsApp, and the share sheet already includes it.

### The card's ⋯ menu follows the board panel's
The board management panel already has a ⋯ menu whose rows open their own panels (`ExportButton row from={...}`, `ImportButton`), using `opening(panel, from)` and `Hosted` from [picker.tsx](../../../src/components/ui/picker.tsx): the row hides the menu, then shows its panel. The card's toolbar gets the same, holding a row each for boards, Send, Export and Delete/Leave, plus a "Convert to" row naming the other kind. `BoardMenu` and `SendMenu` gain the `row`/`from` form that `ExportButton` has. Delete and Leave close the menu and set the screen's mode, so their confirmation stays on the toolbar where it is today. Style stays on the toolbar: it is the one control people use often while looking at the card.
*Alternative:* a bottom sheet. Rejected: the app already has a menu pattern, and a sheet would be a second one.

### The Send menu reuses Export's popover
The menu is a `Picker` anchored to its button, like Export's panel, with one row per format from a `SEND_FORMATS` list. Image and PDF are added there later. Each row is an icon with its name.

### A new glyph
`SendGlyph` (a paper plane) already means "send an invite" and "send a comment". An arrow leaving a box is taken too: Export's glyph is an arrow rising out of a tray. Send gets the forward arrow (↪) chat apps use for passing a message on, drawn in the paper style that the art-styles spec sets for the card screen.

## Risks / Trade-offs

- [Desktop Chrome on Linux and desktop Firefox have no `navigator.share`] → they get the clipboard path and its toast. Tests stub both paths.
- [The share sheet can't tell us whether the person actually sent] → we report nothing after a share, only a copy or a failure.
- [Changing `DueDate` could change what the screen shows] → the extraction keeps its output the same, and the existing due-date tests have to pass unchanged.
