## MODIFIED Requirements

### Requirement: Notification categories
Every notification SHALL belong to exactly one category: For you (mentioned, assigned), Comments (commented), Progress (started, done, reopened, subtask added, attached), People (accepted, left, board joined, board left, invite declined, revoked, deleted), Invitations (board invited, todo invited) or Reminders (reminder).

#### Scenario: A mention
- **WHEN** Sam mentions Lena in a comment
- **THEN** Lena's mention notification is in For you, and the other people on the todo get a comment notification, in Comments

#### Scenario: Someone leaves
- **WHEN** Mia leaves Lena's todo
- **THEN** Lena's notification is in People

#### Scenario: A reminder
- **WHEN** Lena's reminder on "book flights" fires
- **THEN** her notification is in Reminders

### Requirement: Channel defaults
Until a person changes them, push SHALL be on for For you, Comments, Invitations and Reminders and off for Progress and People, and email SHALL be on for For you, Comments, Progress and Reminders and off for People. Changing the defaults later SHALL apply to everyone who has not set that cell themselves.

#### Scenario: New person
- **WHEN** Mia has never opened the notification settings and someone leaves her todo
- **THEN** she gets the in-app notification and no email

#### Scenario: Progress by email
- **WHEN** Mia has never opened the settings and Sam marks her todo done
- **THEN** she is emailed about it and is not pushed

#### Scenario: Reminder by default
- **WHEN** Mia has never opened the settings and her reminder fires
- **THEN** she is pushed and, under the rules for email after a push, emailed

### Requirement: What can be emailed
Only assignments, mentions, comments, done, reopened, invite declined and reminder notifications SHALL be emailed. Turning email on for a category MUST NOT email its other kinds. Every kind SHALL be pushable. The settings SHALL say which news in a row is emailed.

#### Scenario: Started
- **WHEN** Lena has email on for Progress and Sam starts her todo
- **THEN** no email is sent about it

#### Scenario: People by push
- **WHEN** Lena turns push on for People and Mia joins her board
- **THEN** Lena is pushed that Mia joined

#### Scenario: People by email
- **WHEN** Lena turns email on for People and Mia declines her invitation
- **THEN** Lena is emailed that Mia declined

#### Scenario: Reminders only by push
- **WHEN** Lena turns email off for Reminders and her reminder fires
- **THEN** she is pushed and gets the in-app notification, and no email is sent
