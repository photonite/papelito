## MODIFIED Requirements

### Requirement: Never notify the actor
The system MUST NOT create a notification for the user whose action caused the event. A reminder is the one exception: it SHALL notify the person who set it.

#### Scenario: Own action
- **WHEN** a user marks a shared todo as done
- **THEN** that user receives no notification about it

#### Scenario: Unshared todo
- **WHEN** a user completes, reopens or deletes a todo that has no members
- **THEN** no notification is created

#### Scenario: Own reminder
- **WHEN** Lena's reminder on her own unshared todo fires
- **THEN** Lena receives a notification about it

### Requirement: Urgent notifications
A notification in For you or Reminders SHALL be emailed when it is due even during a gap or while others are still arriving: about 30 seconds after the event for For you, at its moment for a reminder. That email SHALL also carry every other notification of the person's that is due at that moment.

#### Scenario: Mention during the gap
- **WHEN** Lena was emailed 5 minutes ago and Sam mentions her
- **THEN** she is emailed about the mention about 30 seconds later

#### Scenario: Carries what's waiting
- **WHEN** Lena has two progress notifications waiting for the gap to end and Sam assigns her a todo
- **THEN** one email about 30 seconds later covers the assignment and both progress notifications

#### Scenario: Reminder during the gap
- **WHEN** Lena, who has no device with push on, was emailed 5 minutes ago and her 9:00 reminder fires
- **THEN** she is emailed about the reminder at 9:00

## ADDED Requirements

### Requirement: Reminder notifications
When a reminder fires, the system SHALL create an in-app notification for its owner naming the card's title as it is then and, for a reminder for each occurrence, the occurrence's date. Opening it SHALL open the card. It SHALL NOT be created if, at its moment, the reminder no longer applies.

#### Scenario: Fires
- **WHEN** Lena's reminder on "book flights" fires
- **THEN** she gets an in-app notification saying it is a reminder about "book flights", which opens that card

#### Scenario: An occurrence
- **WHEN** Lena's reminder for each standup fires before the 12 January standup
- **THEN** the notification names 12 January, and opening it opens that date's own card if it has one, otherwise the standup

#### Scenario: No longer applies
- **WHEN** the todo is marked done a minute before Lena's reminder
- **THEN** no notification is created

### Requirement: Reminder emails
A reminder SHALL be emailed when its category's email is on, under `Email after a push`: an hour after its push if still unread, or at its moment when no device received it. The email SHALL say it is a reminder, name the card and link to it, and show the card as other notification emails do. It MUST NOT be sent if the reminder no longer applies.

#### Scenario: No device
- **WHEN** Lena has no device with push on and her 9:00 reminder fires
- **THEN** she is emailed at 9:00 with a link to the card

#### Scenario: Seen on the phone
- **WHEN** Lena is pushed a reminder and opens the card within the hour
- **THEN** no email is sent about it

#### Scenario: Done in the meantime
- **WHEN** Lena is pushed a reminder, doesn't read it, and the todo is marked done before the hour passes
- **THEN** no email is sent about it
