# Proposal

## Why

People found the card's screen hard to read and some of its controls unclear. Panels let the paper's pattern show through, several choices were icon-only or showed every option at once, and some actions gave no sign that they had worked. This change makes the screen clearer without changing what a card can do.

## What Changes

- The panels and sections on a card (reminders, people, subtasks, a series' dates, activity) get a solid background with a tint of the card's color. The tint is deeper in dark mode. The card's own title, date and people stand out more.
- Reminders panel:
  - Adding a reminder shows one way at a time: quick choices, a moment, or before each time.
  - Picking a moment saves it, and a moment can't be in the past and always has a time.
  - The panel closes with its own button, and opening it closes the people panel and the other way round.
  - Removing a reminder uses the delete icon, so ✕ only ever means close.
- Activity opens on the comments tab. Comments and all activity are tabs. A comment's edit and delete controls sit beside it, and the comment field's placeholder says "Type a comment…".
- The kind of a card is a switch naming todo and note, with the current one marked.
- Each note size is named, and the screen says which size the card shows at on the board.
- Leaving a card is shown with a door icon, and its confirmation says what leaving does.
- An occurrence's screen says it is one date of its series and that changes there are for that date only.
- A note's date picker speaks of a date, not a due date.
- A new card's three save buttons get clearer icons: save, save and write another, save and open.
- Smaller fixes:
  - Dates use the plain font.
  - On a narrow screen, people move to their own line and the footer keeps to one line.
  - The board's share button doesn't change its outline on hover.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reminders`: how reminders are added, saved and closed on the card's screen.
- `activity`: the comments tab is the default.
- `comments`: the comment field's placeholder.
- `card-kinds`: the kind switch, and a note's date is called a date.
- `note-size`: sizes are named and the choice is said back.
- `todo-sharing`: the confirmation for leaving says what it does.
- `card-series`: an occurrence's screen says what it is.

## Impact

- Code: `src/components/card/*` (screen, reminders, date picker, timeline, look panel, form, series stepper, subtasks), `src/components/sharing/person-tag.tsx`, `src/components/ui/footer.tsx`, `class-names.ts`, `notes.css`. There are new save glyphs, and the old stick, another and open glyphs are removed.
- Messages: new and changed keys in en, es and ar.
- Tests: the reminders, new-card and series browser specs, and a unit test for the reminder moment rule.
- No change to data, APIs or permissions.
