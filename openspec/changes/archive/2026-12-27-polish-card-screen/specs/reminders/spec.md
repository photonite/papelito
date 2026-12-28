## ADDED Requirements

### Requirement: Adding a reminder one way at a time
Adding a reminder on the card's screen SHALL show one way at a time: the quick choices, a moment, or before each time. A moment SHALL never be on a past day and SHALL always have a time, and choosing it SHALL save the reminder without another confirmation.

#### Scenario: One way at a time
- **WHEN** Lena adds a reminder to a repeating, dated card
- **THEN** she sees the quick choices first, and choosing a moment or before each time shows that way instead

#### Scenario: Choosing a moment saves it
- **WHEN** Lena picks tomorrow in the moment picker and closes it
- **THEN** a reminder for tomorrow at 09:00 is saved, with nothing else to press

#### Scenario: Never in the past
- **WHEN** Lena opens the moment picker at 14:20
- **THEN** days before today can't be picked, and picking today sets 15:00

### Requirement: The reminders panel
The reminders panel on a card's screen SHALL close with its own close control, and its bell SHALL show while it is open. Opening it SHALL close the card's people panel, and opening that SHALL close it. Removing a reminder SHALL NOT use the same control as closing the panel.

#### Scenario: One panel at a time
- **WHEN** Lena has her reminders open and opens the card's people
- **THEN** the reminders close, and opening the reminders again closes the people

#### Scenario: Closing
- **WHEN** Lena presses the reminders panel's close control
- **THEN** the panel closes and her reminders are unchanged
