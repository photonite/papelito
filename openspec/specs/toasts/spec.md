# toasts Specification

## Purpose

Covers the app's short messages, called toasts: how they look, how they enter and leave, how long they last, how they are closed, and how a toast that offers Undo keeps that offer open for exactly as long as it is shown.

## Requirements

### Requirement: Toasts are paper
Every toast SHALL be a paper card in the app's surface colour with a soft border and a shadow, in light and dark mode, and SHALL start with an icon from the app's own set for its kind: done for a completion, deleted for a delete, pinned for a pin, a check box for a batch action, a speech bubble for a notification and a party popper for joining a board. The toast's text SHALL follow the language's reading direction.

#### Scenario: An undo toast
- **WHEN** Lena marks "Buy milk" done
- **THEN** a paper toast with the done icon says "Buy milk" is done and offers Undo

#### Scenario: Dark mode
- **WHEN** Sam, in dark mode, deletes a note
- **THEN** the toast is a paper card in the dark surface colour, readable against the board

#### Scenario: Right to left
- **WHEN** Ana, using the app in Arabic, deletes a note
- **THEN** the toast's icon, text, Undo and close button run from right to left

### Requirement: Toasts enter and leave smoothly
A toast SHALL rise in and fade in when it appears, and SHALL fade out before it is removed, whether it ends on its own, is closed or Undo is pressed. When the person asks for reduced motion, a toast SHALL only fade. A toast that replaces another from the same place SHALL take its spot without first leaving.

#### Scenario: Appearing
- **WHEN** a note is pinned by dropping it
- **THEN** the toast rises into place instead of appearing at once

#### Scenario: Reduced motion
- **WHEN** Lena, with reduced motion on, deletes a note and the toast ends
- **THEN** the toast fades in and out without moving

#### Scenario: Replaced
- **WHEN** Sam deletes one note and then another while the first toast shows
- **THEN** the toast names the second note in the same spot, without leaving and coming back

### Requirement: Toasts last six seconds and pause while in use
Every toast SHALL end on its own 6 seconds after it appears. Its countdown SHALL pause while the pointer is over it or keyboard focus is inside it, and SHALL go on from where it stopped when both leave.

#### Scenario: Ends on its own
- **WHEN** a toast is shown and nobody touches it
- **THEN** it leaves after 6 seconds

#### Scenario: Paused by the pointer
- **WHEN** Lena moves the pointer onto a delete toast 5 seconds after it appeared and keeps it there for 10 seconds
- **THEN** the toast is still shown, and it leaves about 1 second after the pointer moves off it

#### Scenario: Paused by focus
- **WHEN** Sam tabs to a toast's Undo
- **THEN** the toast stays while the focus is inside it

#### Scenario: The pin toast
- **WHEN** a note is pinned by dropping it and nobody touches the toast
- **THEN** it leaves after 6 seconds

### Requirement: Toasts can be closed
Every toast SHALL have a close button shown as a glyph with a label and a tooltip. A toast SHALL also close when Escape is pressed while focus is inside it, and when it is swiped sideways on a touch screen. Closing a toast that offers Undo SHALL end the undo offer as if the toast had ended on its own. Pressing Undo SHALL close the toast at once.

#### Scenario: Close button
- **WHEN** Lena presses the close button on a completion toast
- **THEN** the toast leaves and the todo stays done

#### Scenario: Escape
- **WHEN** Sam has focus on a toast's Undo and presses Escape
- **THEN** the toast leaves and nothing is undone

#### Scenario: Swipe
- **WHEN** Ana swipes a delete toast sideways on a phone
- **THEN** the toast follows her finger, leaves, and the note is deleted for good

#### Scenario: Undo closes the toast
- **WHEN** Lena presses Undo on any toast
- **THEN** the toast leaves at once and the action is undone

### Requirement: The undo window is the toast's time
Where a toast offers Undo for something not yet carried out, that thing SHALL be carried out only when its toast ends, is closed or is replaced, so Undo stays possible for as long as it is shown. Leaving the page SHALL still carry it out at once. A pause SHALL NOT keep the Undo of a completion shown past the time the server accepts that Undo.

#### Scenario: Deleted while paused
- **WHEN** Sam deletes a note and keeps the pointer on its toast for 15 seconds, then presses Undo
- **THEN** the note comes back

#### Scenario: Replaced by another delete
- **WHEN** Sam deletes "Taxes" and then "Groceries" while the first toast shows
- **THEN** "Taxes" is deleted for good, and the toast offers Undo for "Groceries"

#### Scenario: Leaving the page
- **WHEN** Lena deletes a note and closes the tab while its toast shows
- **THEN** the note is deleted for good

#### Scenario: A completion paused too long
- **WHEN** Lena marks a todo done and keeps the pointer on its toast
- **THEN** the toast leaves before the server would refuse its Undo, and the todo stays done
