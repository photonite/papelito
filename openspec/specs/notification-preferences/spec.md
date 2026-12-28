# notification-preferences Specification

## Purpose

Lets each person choose, for each kind of news, whether Papelito tells them by push, by email, or only in the app, and lets them stop an email from the email itself.

## Requirements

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

### Requirement: Choosing channels
A person SHALL be able to turn push and email on or off for each category, and see the choices in effect, including defaults. In-app notifications SHALL always be shown and MUST NOT be a choice. The Invitations email MUST NOT be a choice, because invitation emails are sent when the owner invites. A choice SHALL apply to notifications not yet sent.

#### Scenario: Email off for comments
- **WHEN** Lena turns email off for Comments while an email about a comment is waiting to be sent to her
- **THEN** that email is not sent, and the comment still shows in her notifications

#### Scenario: Only in the app
- **WHEN** Lena turns both push and email off for Progress
- **THEN** progress news reaches her only in the app

#### Scenario: Invitations
- **WHEN** Lena looks at the Invitations row
- **THEN** its push can be changed and its email cannot

### Requirement: Where the settings open
The notification settings SHALL open from the notifications list and from the account menu. They SHALL show whether push is on for the device in use and offer to turn it on or off there.

#### Scenario: From the bell
- **WHEN** Lena opens her notifications and chooses Settings
- **THEN** the notification settings open

#### Scenario: Device state
- **WHEN** Lena opens the settings on her laptop, where push is on, and on her phone, where it is off
- **THEN** the laptop shows push on for this device, and the phone offers to turn it on

### Requirement: Push chosen without a device
When a person has push on for a category but no device with push turned on, the settings SHALL say that no device will get pushes until push is turned on for one.

#### Scenario: No device
- **WHEN** Sam has the default choices and has never turned push on for a device
- **THEN** the settings tell him that pushes need a device turned on, and offer to turn on the one he is using

### Requirement: Preferences are private
A person's choices MUST be readable and changeable only by that person, and by the system when it sends notifications to them.

#### Scenario: Someone else's choices
- **WHEN** Sam tries to read or change Lena's notification choices
- **THEN** he is refused and her choices are unchanged

### Requirement: Unsubscribing from an email
Every notification email SHALL carry a link, and headers mail apps use for one-click unsubscribe, that turn off email for the categories that email is about. They SHALL work without signing in. Opening the link SHALL show a page that asks to confirm, so a link scanner changes nothing. The one-click header SHALL turn email off without a page.

#### Scenario: From the link
- **WHEN** Lena follows Unsubscribe in an email about comments and confirms
- **THEN** email is off for Comments, every other choice is unchanged, and the page links to the notification settings

#### Scenario: Grouped email
- **WHEN** Lena unsubscribes from an email that covered comments and progress
- **THEN** email is off for Comments and Progress

#### Scenario: Mail app's unsubscribe
- **WHEN** Lena chooses unsubscribe in her mail app's toolbar on an email about progress
- **THEN** email is off for Progress, without her opening a page

#### Scenario: A scanner follows the link
- **WHEN** a mail scanner requests the unsubscribe link
- **THEN** no choice has changed

#### Scenario: Altered link
- **WHEN** someone changes the person or the categories in an unsubscribe link
- **THEN** the link is refused and no choice changes
