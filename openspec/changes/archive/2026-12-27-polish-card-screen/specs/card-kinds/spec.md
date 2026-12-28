## MODIFIED Requirements

### Requirement: A note has a date but no status
A note SHALL have no status. It SHALL show no checkbox and no completion control, and SHALL never be done, open, in progress or overdue. A note SHALL be able to have a date, with an optional time, chosen and shown as a todo's due date is, but never called due or marked overdue, including in its date picker. It SHALL NOT be assigned to anyone. A note's text, title, description, color, paper, frame and size, its pin, its place on a board and its order SHALL work as a todo's do.

#### Scenario: No checkbox
- **WHEN** a note is on the board
- **THEN** it shows no checkbox and no status

#### Scenario: A dated note
- **WHEN** Lena gives the note "standup" the date 12 January
- **THEN** the note shows a calendar icon and 12 January, and is not called due

#### Scenario: Past date
- **WHEN** a note's date is last week
- **THEN** it shows its date and is not marked overdue

#### Scenario: Not assignable
- **WHEN** a person looks for a way to assign a note
- **THEN** there is none, and the database refuses it if asked

#### Scenario: Pinned and ordered
- **WHEN** a person pins a note and drags it among their cards
- **THEN** it stays where they put it, as a todo does

#### Scenario: The date picker of a note
- **WHEN** Lena opens the date picker of a note without a date
- **THEN** it offers to add a date, not a due date

## ADDED Requirements

### Requirement: The kind switch
A card's screen and the new-card form SHALL show its kind as a switch that names both todo and note and marks the current one.

#### Scenario: Which kind it is
- **WHEN** Lena opens a todo she manages
- **THEN** the kind switch shows todo as the current kind and note as the other
