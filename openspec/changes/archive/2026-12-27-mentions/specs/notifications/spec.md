# Spec Delta

## MODIFIED Requirements

### Requirement: Description edits are silent
The system MUST NOT create a notification when anyone edits a todo's description, title, due date, color or paper, except for the people newly mentioned in a description, as `Mention notifications` says.

#### Scenario: Description edited
- **WHEN** a member changes the description of a shared todo without adding a mention
- **THEN** no notification is created for anyone

#### Scenario: Look changed
- **WHEN** the owner changes the color or paper of a shared todo
- **THEN** no notification is created for anyone

#### Scenario: Mention added to the description
- **WHEN** Sam adds a mention of Mia to the description of a todo Mia is on
- **THEN** only Mia is notified, that Sam mentioned Mia

### Requirement: Comment notifications
When someone comments on a todo, the system SHALL notify the owner and every current member except the author in the app, apart from anyone the comment mentions, who get a mention notification instead. A recipient SHALL have at most one unread comment notification per todo, which states how many comments it covers and who wrote them.

#### Scenario: First comment
- **WHEN** Sam comments on a todo shared by Lena with Sam and Mia
- **THEN** Lena and Mia are each notified that Sam commented, and Sam is not notified

#### Scenario: More comments before reading
- **WHEN** Sam and then Mia comment again before Lena has read the notification
- **THEN** Lena still has one notification for that todo, reading that Sam and Mia left 3 comments, and it moves to the top of the list

#### Scenario: After reading
- **WHEN** Lena has read the notification and Sam comments again
- **THEN** Lena gets a new notification that counts only the new comment

#### Scenario: Comment deleted
- **WHEN** the only comment an unread notification covers is deleted
- **THEN** the notification is removed

#### Scenario: Edits are silent
- **WHEN** an author edits a comment without adding a mention
- **THEN** no notification is created or changed

#### Scenario: App is open
- **WHEN** a comment is added to a notification the recipient already has unread, while they have the app open
- **THEN** a toast appears with the updated text, without a reload

#### Scenario: Mentioned in a comment
- **WHEN** Sam comments "@Mia can you check?" on a todo shared by Lena with Sam and Mia
- **THEN** Lena gets the comment notification, and Mia gets only a mention notification

## ADDED Requirements

### Requirement: Mention notifications
When a saved description or comment mentions a person who wasn't mentioned in it before that save, and that person is on the todo and isn't the writer, the system SHALL notify that person in the app that the writer mentioned them, with the todo's title. This SHALL include people on the todo only through a shared board. Mentions kept from an earlier save, card mentions and invited addresses MUST NOT notify.

#### Scenario: Mentioned once
- **WHEN** Sam mentions Mia in the description and saves
- **THEN** Mia gets a notification that Sam mentioned Mia in that todo

#### Scenario: Saved again
- **WHEN** Sam edits that description again, leaving the mention of Mia in place
- **THEN** Mia is not notified again

#### Scenario: Through a board
- **WHEN** Sam mentions Ravi, who has the todo only through a shared board
- **THEN** Ravi is notified

#### Scenario: Mentioning yourself
- **WHEN** Sam mentions Sam
- **THEN** nobody is notified

#### Scenario: Mention removed before reading
- **WHEN** Sam removes the mention of Mia before Mia has read the notification
- **THEN** the notification is removed

#### Scenario: Mention notification opens the todo
- **WHEN** Mia selects the mention notification
- **THEN** the todo opens

### Requirement: Mention emails
The system SHALL schedule an email for each mention notification, sent as `Delayed email` says, naming the writer and the todo and showing the text the mention is in. `Stale emails are dropped` SHALL also drop it when the mention is no longer in that text.

#### Scenario: Emailed
- **WHEN** Sam mentions Mia in a comment and Mia doesn't open the todo
- **THEN** Mia is sent an email that Sam mentioned Mia, showing the comment

#### Scenario: Read in time
- **WHEN** Mia opens the todo within 30 seconds of the mention
- **THEN** no email is sent

#### Scenario: Mention removed in time
- **WHEN** Sam edits the comment to remove the mention before the email is due
- **THEN** no email is sent
