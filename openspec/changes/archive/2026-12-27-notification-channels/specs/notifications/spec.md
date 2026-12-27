# Spec Delta

## ADDED Requirements

### Requirement: Grouped emails
The system SHALL send each person at most one email at a time, covering every notification of theirs that is due to be emailed. While new notifications for them keep arriving, it SHALL wait until 30 seconds have passed without one, but no longer than 5 minutes after the first became due. An email about one notification SHALL look as it does when sent alone.

#### Scenario: Several cards done
- **WHEN** Sam selects 8 of Lena's cards and marks them done
- **THEN** Lena is sent one email about all 8

#### Scenario: Busy minutes
- **WHEN** Sam and Mia keep commenting and finishing Lena's todos, each within 30 seconds of the last, for 10 minutes
- **THEN** Lena's first email goes out 5 minutes after the first event was due, covering everything up to then

#### Scenario: One event
- **WHEN** Sam marks one of Lena's todos done and nothing else happens
- **THEN** Lena is sent one email about it about 30 seconds later, with that event's actions

### Requirement: Layout of a grouped email
A grouped email SHALL list its notifications by todo, newest first, each with the actions `Email actions` gives it. Notifications of the same kind by the same actor about different todos SHALL be folded into one entry naming the actor, the event and each todo, each linking to its todo. Its subject SHALL name the actors and the number of updates.

#### Scenario: Folded
- **WHEN** Lena's email covers Sam marking "book venue", "flights" and "hotel" done, and Mia mentioning her on "flights"
- **THEN** the email has one entry saying Sam marked the three done, each title linking to its todo, and one entry for Mia's mention with its text

#### Scenario: Subject
- **WHEN** an email covers 6 notifications by Sam and Mia
- **THEN** its subject names Sam and Mia and says 6 updates

### Requirement: Gap between emails
After a person is sent a notification email, the system MUST NOT send them another for 30 minutes, except as `Urgent notifications` allows. Notifications that become due in that time SHALL wait and go out together when it ends.

#### Scenario: Within the gap
- **WHEN** Lena was emailed 10 minutes ago and Sam now marks her todo done
- **THEN** that news reaches her in the email sent 30 minutes after the previous one

#### Scenario: Nothing waiting
- **WHEN** Lena was emailed an hour ago and Sam marks her todo done
- **THEN** she is emailed about it about 30 seconds later

### Requirement: Urgent notifications
A notification in For you SHALL be emailed about 30 seconds after the event even during a gap or while others are still arriving. That email SHALL also carry every other notification of the person's that is due at that moment.

#### Scenario: Mention during the gap
- **WHEN** Lena was emailed 5 minutes ago and Sam mentions her
- **THEN** she is emailed about the mention about 30 seconds later

#### Scenario: Carries what's waiting
- **WHEN** Lena has two progress notifications waiting for the gap to end and Sam assigns her a todo
- **THEN** one email about 30 seconds later covers the assignment and both progress notifications

### Requirement: Email after a push
When a notification was pushed to at least one of the addressee's devices and its category's email is on, the system SHALL email it only if it is still unread an hour after the push, as part of the person's next email. A notification that no device received SHALL be emailed as if the person had no device turned on.

#### Scenario: Seen on the phone
- **WHEN** Lena is pushed that Sam commented and opens the todo 10 minutes later
- **THEN** no email is sent about it

#### Scenario: Missed
- **WHEN** Lena is pushed that Sam commented and doesn't read it for an hour
- **THEN** it goes out in her next email

#### Scenario: Push failed everywhere
- **WHEN** a push to Lena's only device fails
- **THEN** Lena is emailed about it as if she had no device turned on

## MODIFIED Requirements

### Requirement: Delayed email
The system SHALL send a scheduled notification email to the addressee's verified address no sooner than 30 seconds after the event, as part of the email `Grouped emails` describes. The email names the actor, the event and the todo's title, links to that todo's screen, and SHALL show the todo's description, due date and subtasks as they are when it is sent, shortened where they are long. Comment text appears only in comment emails. Attachments MUST NOT appear.

#### Scenario: Still true after the delay
- **WHEN** a member marks a todo done and it is still done, and the owner's notification unread, 30 seconds later
- **THEN** the owner is sent one email, whose link opens that todo

#### Scenario: Before the delay has passed
- **WHEN** the sender runs less than 30 seconds after the event
- **THEN** no email is sent for it

#### Scenario: Assigned with details
- **WHEN** Mia is emailed that Lena gave them "book flights", which has a description, a due date and two subtasks, one done
- **THEN** the email shows the description, the due date and both subtasks with their ticks

### Requirement: Stale emails are dropped
The system MUST NOT send a scheduled email if, when it becomes due, the event no longer holds, the addressee is no longer involved in the todo, the notification has been read, or the addressee has turned email off for its category. A later event that does not undo or repeat the emailed one MUST NOT cancel the email.

#### Scenario: Done then undone
- **WHEN** a todo is marked done and reopened before the email is due
- **THEN** no "done" email is sent

#### Scenario: Flapping
- **WHEN** a todo is marked done, reopened and marked done again within the delay
- **THEN** at most one "done" email is sent, for the latest event

#### Scenario: Reopened then finished
- **WHEN** the owner reopens a todo and it is marked done again before the email is due
- **THEN** no "reopened" email is sent

#### Scenario: Access ended
- **WHEN** the addressee is removed, leaves, or the todo is deleted before an email about it is due
- **THEN** that email is not sent

#### Scenario: Already read
- **WHEN** the addressee reads the notification in the app before the email is due
- **THEN** no email is sent

#### Scenario: Unrelated later event
- **WHEN** Sam marks a todo done and, before the owner's email is due, Mia joins the todo and the owner is notified of that
- **THEN** the "Sam finished" email is still sent

#### Scenario: Category turned off
- **WHEN** the owner has turned email off for Progress and a member marks their todo done
- **THEN** no email is sent about it, and the in-app notification stands

#### Scenario: Read while waiting for the gap
- **WHEN** a notification is waiting for the gap between emails to end and the addressee reads it
- **THEN** it is left out of the next email

### Requirement: Email failures are isolated
A failure to send an email MUST NOT affect the action that caused it or the in-app notification. The system SHALL retry a failed email a bounded number of times and MUST NOT send the same email twice, or email the same notification twice, because the sender ran concurrently.

#### Scenario: Mail server unavailable
- **WHEN** the mail server cannot be reached
- **THEN** the todo change and in-app notification stand, and the email is retried on a later run

#### Scenario: Repeated failure
- **WHEN** an email has failed five times
- **THEN** it is no longer retried

#### Scenario: Overlapping runs
- **WHEN** two sender runs start at the same time
- **THEN** each due email is sent once

#### Scenario: Grouped email fails
- **WHEN** an email covering three notifications fails
- **THEN** all three are retried together on a later run, minus any that stopped holding

### Requirement: Comment emails
The system SHALL email a recipient about new comments once per unread comment notification: due 30 seconds after the first comment it covers, stating who commented and how many comments there are when it is sent, and showing the text of up to the three latest of those comments that still exist, shortened where they are long. Further comments MUST NOT make it due again until the recipient has read the notification.

#### Scenario: Burst
- **WHEN** Sam posts two comments twelve seconds apart and Lena reads neither
- **THEN** Lena is sent one email saying Sam left 2 comments on the todo, showing both, linking to the todo

#### Scenario: Already emailed
- **WHEN** Lena has been emailed about comments on a todo, has not read them, and Mia comments
- **THEN** no further email is sent to Lena

#### Scenario: Re-armed
- **WHEN** Lena opens the todo and Sam comments again an hour later
- **THEN** Lena is sent a new email

#### Scenario: Read in time
- **WHEN** Lena opens the todo within 30 seconds of Sam's comment
- **THEN** no email is sent

#### Scenario: Deleted in time
- **WHEN** Sam deletes their only comment before the email is due
- **THEN** no email is sent

#### Scenario: Access ended
- **WHEN** Lena leaves the todo before the email is due
- **THEN** no email is sent

#### Scenario: One of them deleted
- **WHEN** Sam posts two comments and deletes the first before the email is due
- **THEN** the email shows only the second

#### Scenario: Comments counted when sent
- **WHEN** Sam comments, Lena's email waits for the gap between emails to end, and Sam comments twice more meanwhile
- **THEN** the email says Sam left 3 comments and shows all three

### Requirement: Email actions
Each notification email SHALL offer actions that open the app at the relevant todo with that step ready. Opening a link MUST NOT change anything: a change of status SHALL happen only after the person confirms in the app. An action MUST survive signing in first.

#### Scenario: Actions per email
- **WHEN** a notification email is delivered
- **THEN** its actions are: assigned "Take a look" and "Start it"; done "Take a look" and "Reopen"; subtask done "See what's left" on the parent; reopened "Open todo" and "Mark done"; comments "Reply"; invite declined "Invite someone else"

#### Scenario: Reopen from an email
- **WHEN** Lena follows Reopen in the email saying Sam finished "book venue"
- **THEN** the todo opens asking whether to reopen it, and it stays done until Lena confirms

#### Scenario: Reply
- **WHEN** Lena follows Reply in a comment email
- **THEN** the todo opens with the comment box focused

#### Scenario: Signed out
- **WHEN** Mia follows Start it while signed out and then signs in
- **THEN** the todo opens asking whether to start it

#### Scenario: No longer applies
- **WHEN** Lena follows Reopen and the todo has already been reopened
- **THEN** the todo opens without asking anything

#### Scenario: A scanner follows the links
- **WHEN** a mail scanner requests every link in a notification email
- **THEN** no todo, invite or assignment has changed

#### Scenario: Folded entry
- **WHEN** a grouped email has one entry for Sam marking three todos done
- **THEN** that entry links each title to its todo and offers no Reopen
