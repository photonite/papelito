# push-notifications Specification

## Purpose

Lets a person get Papelito's notifications as pushes on the devices they choose, at the same moments and under the same "is it still true" rules as email, without flooding the device.

## Requirements

### Requirement: Turning push on for a device
A signed-in person SHALL be able to turn push on for the device they are using, from the notification settings. The system SHALL ask the browser for permission only when they choose to turn it on. Push is per device: turning it on for one device MUST NOT turn it on for another.

#### Scenario: Turned on
- **WHEN** Lena chooses Turn on in the notification settings on her Android phone and allows notifications
- **THEN** her phone is turned on for push, and the settings show it as on

#### Scenario: Permission refused
- **WHEN** Lena chooses Turn on and refuses the browser's permission prompt
- **THEN** her phone is not turned on, and the settings say that notifications are blocked for Papelito in the browser's settings

#### Scenario: iPhone browser
- **WHEN** Sam opens the notification settings in Safari on his iPhone, where Papelito is not installed
- **THEN** no Turn on is offered, and the settings say that push works once Papelito is on the home screen, with a link to the install page

#### Scenario: Not asked unprompted
- **WHEN** Mia uses Papelito without opening the notification settings
- **THEN** the browser never asks her for notification permission

### Requirement: Turning push off for a device
A person SHALL be able to turn push off for the device they are using. Signing out on a device SHALL turn push off for that device, and so SHALL someone else signing in on it, so a shared or handed-on device stops getting another person's notifications.

#### Scenario: Turned off
- **WHEN** Lena turns push off on her phone
- **THEN** her phone gets no more pushes, and her other devices with push on still do

#### Scenario: Signed out
- **WHEN** Sam signs out on the library computer, where push was on
- **THEN** that computer gets no more pushes for Sam

#### Scenario: Someone else signs in
- **WHEN** Sam's session on a shared tablet runs out without signing out, and Lena signs in there
- **THEN** the tablet gets no more pushes for Sam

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

### Requirement: Opening a push
Selecting a push SHALL open the todo or board it is about, in the installed app where Papelito is installed and in the browser otherwise. If Papelito is already open on that device, it SHALL show it there instead of opening another window. A push whose todo or board is gone SHALL open the notifications list.

#### Scenario: Opened
- **WHEN** Lena taps a push saying Sam finished "book venue"
- **THEN** Papelito opens at "book venue"

#### Scenario: Already open
- **WHEN** Lena has Papelito open on her laptop and clicks a push there
- **THEN** that window shows the todo, and no new window opens

#### Scenario: Board news
- **WHEN** Lena has push on for People and taps a push saying Mia joined her board "Trip"
- **THEN** Papelito opens the board "Trip"

#### Scenario: Todo deleted
- **WHEN** Lena taps a push about a todo that has since been deleted
- **THEN** Papelito opens the notifications list

### Requirement: Pushes about one todo replace each other
A new push about a todo SHALL replace any earlier push about the same todo still showing on the device, so a device shows at most one push per todo.

#### Scenario: Two comments
- **WHEN** Sam comments on "book venue", Lena doesn't look, and Mia comments a minute later
- **THEN** Lena's phone shows one push about "book venue", about Mia's comment

### Requirement: Bursts collapse into one push
When a person is due pushes about more than three todos at the same time, the system SHALL send them a single push that says how many updates there are and who made them, opening the notifications list, instead of one push per todo.

#### Scenario: Many cards done
- **WHEN** Sam selects 8 of Lena's cards and marks them done
- **THEN** Lena's phone shows one push saying Sam made 8 updates, which opens the notifications list

#### Scenario: Three or fewer
- **WHEN** Sam marks 3 of Lena's cards done at once
- **THEN** Lena gets a push for each card

### Requirement: Unread count on the app icon
Where the device supports it, the installed app's icon SHALL show the person's unread notification count, updated when a push arrives and when they read notifications in the app. With nothing unread, it SHALL show no count.

#### Scenario: Push arrives
- **WHEN** Lena has 2 unread notifications and a push arrives for a third
- **THEN** her app icon shows 3

#### Scenario: All read
- **WHEN** Lena opens the notifications list and they are marked read
- **THEN** her app icon shows no count

### Requirement: Push failures are isolated
A failure to push MUST NOT affect the action that caused it, the in-app notification or its email. The system MUST NOT push the same notification to a device twice, including when the sender runs concurrently. A device whose push service says its subscription no longer exists SHALL be turned off.

#### Scenario: Push service down
- **WHEN** the push service cannot be reached
- **THEN** the todo change and in-app notification stand, and the email goes out as if the person had no device turned on

#### Scenario: Expired device
- **WHEN** Lena uninstalls the app and the push service reports her subscription gone
- **THEN** that device is turned off and is not pushed to again

#### Scenario: Overlapping runs
- **WHEN** two sender runs start at the same time
- **THEN** each device gets each push once

### Requirement: Reminders are not collapsed
A reminder's push SHALL NOT be collapsed into a burst push with other news, and SHALL NOT be replaced by a later push about other news on the same card.

#### Scenario: With a burst
- **WHEN** Sam marks 8 of Lena's cards done at the moment her reminder fires
- **THEN** Lena gets one push about Sam's 8 updates and a separate push for the reminder

#### Scenario: Then a comment
- **WHEN** Lena's reminder on "book flights" is showing and Sam comments on it
- **THEN** her phone shows both the reminder and the comment
