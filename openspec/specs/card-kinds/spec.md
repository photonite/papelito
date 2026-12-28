# card-kinds Specification

## Purpose

A card on a board has a kind. A todo is something to finish, with a status, an optional due date and people it can be assigned to. A note is something to keep: it has none of those, and has the rest of what a card has. The kinds are listed with what each can do, so that another kind can be added later without changing how everything else works.

## Requirements

### Requirement: Every card has a kind
Every card SHALL be of exactly one kind, a todo or a note. Every card that existed before kinds were introduced SHALL be a todo. A new card SHALL be a todo unless it is created as a note. What a kind can do SHALL be decided in one list of kinds and their abilities, so that adding a kind adds one entry to it.

#### Scenario: Existing cards
- **WHEN** a person who had cards before notes existed opens their board
- **THEN** every card is a todo and looks and behaves as it did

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

### Requirement: Notes are shared, discussed and edited like todos
A note SHALL be shareable by invitation or link, SHALL have comments, attachments and activity, and SHALL be editable in place by anyone on it, under the same rules as a todo. Comments and edits on a note SHALL notify the people on it as they do for a todo. A note SHALL NOT cause due or completion emails.

#### Scenario: Comment on a note
- **WHEN** Sam comments on a note shared with Lena
- **THEN** Lena is notified of the comment

#### Scenario: No due emails
- **WHEN** a day passes with a note on a board
- **THEN** no due or overdue email is sent for it

### Requirement: Any card can hold any kind
A card of any kind SHALL be able to hold cards of any kind: a todo can hold notes, and a note can hold sub-tasks (todos) and subnotes (notes). The nesting limit of 10 levels SHALL count cards of every kind. A card held by another SHALL have the color and paper of the card at the top, as sub-tasks do.

#### Scenario: A note under a todo
- **WHEN** Lena adds a note "hotel ideas" to the todo "trip to Rome"
- **THEN** "hotel ideas" appears inside "trip to Rome" with no checkbox

#### Scenario: A sub-task under a note
- **WHEN** Lena adds a todo "book flights" to the note "trip plan"
- **THEN** "book flights" appears inside "trip plan" with its checkbox, and can be completed

#### Scenario: Depth
- **WHEN** a person adds a card below the tenth level
- **THEN** it is not added and they are told how deep cards can go

### Requirement: Progress counts only todos
The count of done out of total shown for a card with sub-items SHALL count only its direct sub-tasks that are todos. A card that holds only notes SHALL show no count. Completing the sub-tasks of a note SHALL NOT change the note.

#### Scenario: Mixed
- **WHEN** a todo holds three sub-tasks, one done, and two notes
- **THEN** it shows 1/3

#### Scenario: Only notes
- **WHEN** a todo holds only notes
- **THEN** it shows no count

### Requirement: Creating a todo or a note
The control for creating a card on the board, and the row for adding a card inside another, SHALL offer a todo and a note. Choosing one SHALL open a draft card of that kind: a note's draft has a title and a description and no due date. The draft on the board SHALL offer three ways to stick it: to stay on the board, to write another, and to open the new card. Its controls, cancel included, SHALL be drawn icons, each reachable by keyboard and named for screen readers and by tooltip.

#### Scenario: New note from the board
- **WHEN** a person chooses to add a note and commits a title
- **THEN** a note with that title is on the board, with no checkbox, and the board stays open

#### Scenario: New sub-item
- **WHEN** a person adds a card inside another and chooses note
- **THEN** a subnote is added to it

#### Scenario: Three ways to stick
- **WHEN** a person has a draft open on the board
- **THEN** its bottom row offers cancel, open once stuck, write another once stuck, and stick, as icons with tooltips and no visible text, and the draft no longer says what can be done once it is stuck

#### Scenario: Sharing and attaching on a new note
- **WHEN** a person has stuck a note with the open control
- **THEN** the note's screen is open and they can share it, attach files and add comments on it straight away

#### Scenario: Sharing and attaching afterwards
- **WHEN** a person has stuck a note to stay on the board and then opens it
- **THEN** they can share it, attach files and add comments on it as on any card

### Requirement: Changing the kind of a card
A person who manages a card SHALL be able to change its kind. Changing a note to a todo SHALL make it an open todo, and its date SHALL become its due date. Changing a todo to a note SHALL first warn that its status and assignees will be dropped, and SHALL do so only when confirmed; its due date SHALL become the note's date. A repeating card SHALL keep its rule and its kept occurrences, which change kind with it. The change SHALL be recorded in the card's activity.

#### Scenario: Note to todo
- **WHEN** a person changes the note "call the bank" to a todo
- **THEN** it is an open todo with a checkbox

#### Scenario: Todo to note, warned
- **WHEN** a person changes a todo with a due date to a note
- **THEN** they are warned and, once they confirm, it is a note with that date as its date and no status

#### Scenario: Declined
- **WHEN** a person is warned and cancels
- **THEN** the card is unchanged

#### Scenario: A repeating todo becomes a note
- **WHEN** a person changes a repeating todo with a done occurrence and a written occurrence to a note, and confirms
- **THEN** it is a repeating note, the written occurrence is kept as a note, and the done mark is dropped

### Requirement: Notes on the board, in order and in sorting
A note SHALL appear on the board among the other cards, without a checkbox, and SHALL never be moved to or hidden as done. When cards are sorted by date, a dated note SHALL be placed by its date among dated todos, and cards with no date SHALL come after every dated card, in the order they would otherwise have. When every todo on a board is done and there are notes, the board SHALL still say that all the todos are done.

#### Scenario: Sorted by due date
- **WHEN** a board has a todo due tomorrow, a note dated today, a todo with no date and an undated note, sorted by date
- **THEN** the note dated today comes first, then the todo due tomorrow, and the undated note after them

#### Scenario: Only notes left
- **WHEN** every todo on a board is done and two notes remain
- **THEN** the notes are shown and so is the message that all todos are done

### Requirement: The kind switch
The new-card form SHALL show the kind as a switch that names both todo and note and marks the current one. A card's screen SHALL instead offer, in its more-actions menu, one row that converts the card to the other kind, named for that kind.

#### Scenario: Which kind it is
- **WHEN** Lena opens the more-actions menu of a todo she manages
- **THEN** it offers "Convert to note", and no switch

#### Scenario: Converting a note
- **WHEN** Lena chooses "Convert to todo" in a note's more-actions menu
- **THEN** the note becomes an open todo, as changing its kind does
