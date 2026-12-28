## MODIFIED Requirements

### Requirement: Push delivery
For each notification in a category whose push is on, the system SHALL push to every device the addressee has turned on, no sooner than 30 seconds after the event, except that a reminder SHALL be pushed at its moment. A push MUST go only to devices the addressee turned on, and only through a browser's own push service. A push MUST NOT be sent if, when it is due, its notification would be dropped by the rules in `Stale emails are dropped`.

#### Scenario: Pushed
- **WHEN** Sam mentions Lena in a comment and Lena has push on for her phone and laptop
- **THEN** about 30 seconds later both devices show that Sam mentioned her

#### Scenario: Not a push service
- **WHEN** someone saves a device whose address is an internal server instead of a browser's push service
- **THEN** it is refused, and nothing is ever sent to that address

#### Scenario: Undone in time
- **WHEN** Sam marks a todo done and reopens it within 30 seconds
- **THEN** no "done" push is sent

#### Scenario: Read in time
- **WHEN** Lena opens the todo within 30 seconds of Sam's comment
- **THEN** no push is sent for it

#### Scenario: Category off
- **WHEN** Mia has turned push off for Progress and Sam marks her todo done
- **THEN** no push is sent to Mia

#### Scenario: Pushes are not grouped like email
- **WHEN** Sam marks a todo done and, two minutes later, another
- **THEN** Lena gets a push for each, each about 30 seconds after its event

#### Scenario: A reminder on time
- **WHEN** Lena has a reminder at 9:00 and push on for her phone
- **THEN** her phone shows it at 9:00, not 30 seconds later

### Requirement: What a push says
A push SHALL name the actor, the event and the todo's title, in the addressee's language. A push about comments or a mention SHALL show the start of that text. A reminder's push SHALL say it is a reminder and name the card's title and, for an occurrence, its date, with no actor. A push MUST NOT show a todo's description, subtasks or attachments.

#### Scenario: Comment
- **WHEN** Sam comments "Booked it for Friday" on "book venue"
- **THEN** Lena's push says Sam commented on "book venue" and shows "Booked it for Friday"

#### Scenario: Language
- **WHEN** Lena has chosen Spanish and Sam marks her todo done
- **THEN** the push is written in Spanish

#### Scenario: Reminder
- **WHEN** Lena's reminder on "book flights" fires
- **THEN** her push says it is a reminder about "book flights" and names no one

## ADDED Requirements

### Requirement: Reminders are not collapsed
A reminder's push SHALL NOT be collapsed into a burst push with other news, and SHALL NOT be replaced by a later push about other news on the same card.

#### Scenario: With a burst
- **WHEN** Sam marks 8 of Lena's cards done at the moment her reminder fires
- **THEN** Lena gets one push about Sam's 8 updates and a separate push for the reminder

#### Scenario: Then a comment
- **WHEN** Lena's reminder on "book flights" is showing and Sam comments on it
- **THEN** her phone shows both the reminder and the comment
