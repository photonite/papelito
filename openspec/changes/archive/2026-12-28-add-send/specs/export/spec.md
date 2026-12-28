## MODIFIED Requirements

### Requirement: Where the controls are
The export control SHALL be in the more-actions menu of a card's screen, in a "more actions" menu of a board's management panel (set apart from the tools that edit by a vertical separator) and, for everything, in the user menu as a row in one colour with a label, and SHALL be an icon with a label for those who cannot see it, drawn like the rest of the app's icons. It SHALL work by touch and by keyboard, and its panel SHALL read right to left in a right-to-left language.

#### Scenario: On a card
- **WHEN** a person opens a card's more-actions menu
- **THEN** it offers export as a row, and the card's toolbar does not

#### Scenario: On a board
- **WHEN** a person opens a board's management panel
- **THEN** it offers export in its more-actions menu, apart from the editing tools by a vertical separator, and the board's header does not

#### Scenario: By keyboard
- **WHEN** a person uses only the keyboard
- **THEN** they can open the panel, choose and export
