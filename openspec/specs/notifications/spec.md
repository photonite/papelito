# notifications Specification

## Purpose

Tells each person on a shared todo about the things the other person did that matter to them, in the app and, for the events worth interrupting for, by email.

## Requirements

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

### Requirement: Notifications outlive the todo
A notification SHALL keep the todo's title and the actor's name as they were when the event happened, and SHALL remain readable after the todo is deleted or the reader loses access to it.

#### Scenario: After deletion
- **WHEN** a user reads a notification about a todo that has since been deleted
- **THEN** it still shows the title and who acted

#### Scenario: Renamed later
- **WHEN** the owner renames a todo after a notification was created
- **THEN** the existing notification shows the earlier title

### Requirement: Notifications are private
A notification MUST be readable only by the user it is addressed to. That user SHALL be able to mark it read and MUST NOT be able to create notifications or change their content. This MUST hold for direct requests to the backend as well as through the UI.

#### Scenario: Another user's notification
- **WHEN** user B requests or tries to mark read a notification addressed to user A
- **THEN** nothing is returned or changed

#### Scenario: Forged notification
- **WHEN** a user sends a direct request to create a notification
- **THEN** it is refused

### Requirement: In-app notifications
The system SHALL show a signed-in user their unread count and a list of their notifications, newest first, and SHALL mark their notifications as read when they open the list. Notifications that were unread when the list was opened stay highlighted until it is closed.

#### Scenario: Arrives while the app is open
- **WHEN** a notification is created for a user who has the app open
- **THEN** a toast appears and the unread count increases within a few seconds, without a reload

#### Scenario: Arrives while the app is closed
- **WHEN** a user opens the app after notifications were created for them
- **THEN** the unread count includes them and they appear in the list

#### Scenario: Opening the list
- **WHEN** the user opens the notification list while they have unread notifications
- **THEN** the unread count becomes zero and stays zero after a reload, and those notifications are highlighted until the list is closed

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

### Requirement: Activity notifications
When a shared todo is started, marked done or reopened, the system SHALL give the owner and every current member except the actor an in-app notification naming the actor. It SHALL additionally schedule an email to the owner when a member marks it done, and to each member when the owner reopens it. No other activity schedules an email.

#### Scenario: A member starts it
- **WHEN** Sam starts a todo owned by Alice with members Sam and Mia
- **THEN** Alice and Mia each receive an in-app notification and no email

#### Scenario: A member finishes it
- **WHEN** Sam marks that todo done
- **THEN** Alice receives an in-app notification and an email is scheduled for her, and Mia receives an in-app notification only

#### Scenario: The owner finishes it
- **WHEN** Alice marks that todo done
- **THEN** Sam and Mia each receive an in-app notification and no email

#### Scenario: A member reopens it
- **WHEN** Mia reopens that todo
- **THEN** Alice and Sam each receive an in-app notification and no email

#### Scenario: The owner reopens it
- **WHEN** Alice reopens that todo
- **THEN** Sam and Mia each receive an in-app notification and an email is scheduled for each

### Requirement: Membership notifications
The system SHALL notify in the app, without email, the owner and existing members when someone joins, the owner when a member leaves, a member when the owner removes them, and every member when the owner deletes the todo. A rejected email invite SHALL notify the owner in the app and by email.

#### Scenario: Someone joins
- **WHEN** Sam joins a todo owned by Alice that Mia is already a member of
- **THEN** Alice and Mia each receive an in-app notification naming Sam

#### Scenario: Someone leaves
- **WHEN** Sam leaves that todo
- **THEN** Alice receives an in-app notification and Mia receives nothing

#### Scenario: Someone is removed
- **WHEN** Alice removes Sam
- **THEN** Sam receives one in-app notification saying they no longer have access, and Mia receives nothing

#### Scenario: Deleted
- **WHEN** Alice deletes a todo with members Sam and Mia
- **THEN** Sam and Mia each receive one in-app notification saying it was deleted

#### Scenario: Invite rejected
- **WHEN** an invited person rejects their invite for the first time
- **THEN** the owner receives an in-app notification and an email is scheduled

#### Scenario: Link rejected
- **WHEN** a user rejects an invite link
- **THEN** no notification is created

#### Scenario: Pending invite withdrawn
- **WHEN** the owner withdraws an invite nobody has accepted
- **THEN** no notification is created

### Requirement: Notifications open their todo
The system SHALL let a user open the todo a notification is about by selecting that notification in the list. A notification whose todo has been deleted MUST NOT be offered as a link.

#### Scenario: Todo still exists
- **WHEN** a user selects "Sam finished “book the flights”"
- **THEN** the notification list closes and that todo's screen opens

#### Scenario: Todo was deleted
- **WHEN** a user reads a notification about a deleted todo
- **THEN** it is shown as text and selecting it does nothing

#### Scenario: Access has ended
- **WHEN** a user selects a notification about a todo they can no longer read
- **THEN** they see the "not available" screen

### Requirement: Undone completions
When a completion is undone, the system SHALL remove the notifications that completion created, cancel any email it scheduled that has not been sent, and MUST NOT create a "reopened" notification or email.

#### Scenario: Member undoes
- **WHEN** Sam marks a shared todo done and undoes it
- **THEN** "Sam finished" is no longer in anyone's notification list, the owner is sent no email, and nobody is told it was reopened

#### Scenario: Owner undoes
- **WHEN** the owner marks a shared todo done and undoes it
- **THEN** no member receives a "reopened" email

#### Scenario: Earlier notifications
- **WHEN** a completion is undone on a todo that has older notifications
- **THEN** the older notifications are unaffected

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

### Requirement: Opening a todo reads its comment notification
The system SHALL mark a user's comment notification for a todo as read when the user has that todo's screen open and visible, including for comments that arrive while it is open.

#### Scenario: Opened from the board
- **WHEN** Lena has an unread comment notification for a todo and opens that todo from the board
- **THEN** the notification becomes read, without Lena opening the notification list

#### Scenario: Arrives while looking
- **WHEN** Lena has the todo open in a visible tab and Sam comments
- **THEN** Lena's notification for it becomes read

#### Scenario: Tab in the background
- **WHEN** Lena has the todo open in a hidden tab and Sam comments
- **THEN** the notification stays unread until Lena returns to the tab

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

### Requirement: Subtask notifications
When a subtask is added, the system SHALL give everyone on its parent except the person who added it an in-app notification. Marking a subtask done or reopening it SHALL notify everyone else on it in the app. Marking it done SHALL additionally schedule an email to the subtask's owner and to the owner of its direct parent, one per person and never to the actor. Adding and reopening schedule no email.

#### Scenario: A subtask is added
- **WHEN** Sam adds "book flights" to a todo owned by Alice with members Sam and Mia
- **THEN** Alice and Mia each receive an in-app notification naming Sam and "book flights", and no email

#### Scenario: A subtask is finished
- **WHEN** Sam marks "book flights" done
- **THEN** everyone else on it receives an in-app notification, and an email is scheduled for Alice, who owns the parent

#### Scenario: Someone else's subtask is finished
- **WHEN** Mia marks done a subtask that Sam added to Alice's todo
- **THEN** an email is scheduled for Sam and one for Alice, and none for Mia

#### Scenario: Creator owns the parent too
- **WHEN** Sam marks done a subtask that Alice added to her own todo
- **THEN** Alice is sent one email

#### Scenario: Unticked in time
- **WHEN** a subtask is marked done and reopened before the email is due
- **THEN** no email is sent

#### Scenario: Reopened
- **WHEN** anyone reopens a done subtask
- **THEN** no email is scheduled

### Requirement: Attachment notifications
When something is attached to a todo or subtask, the system SHALL give everyone on it except the person who attached it an in-app notification naming that person and the todo. The notification MUST NOT contain the attachment's name or address. No email is scheduled, and removing an attachment notifies nobody.

#### Scenario: Attached
- **WHEN** Sam attaches "Budget 2027" to a todo owned by Alice with members Sam and Mia
- **THEN** Alice and Mia are each notified that Sam attached a file to the todo, without the file's name, and no email is scheduled

#### Scenario: Removed
- **WHEN** Sam removes it
- **THEN** nobody is notified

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

### Requirement: Notification list presentation
The notification list SHALL group notifications into Today and Earlier by the viewer's local date. Each entry SHALL show who did it, what they did, the todo's title and how long ago, and unread entries SHALL be marked by more than color. The list SHALL open as a sheet from the bottom on a small screen.

#### Scenario: Grouped
- **WHEN** Lena was notified once this morning and once last week, and opens the list
- **THEN** the first is under Today and the second under Earlier

#### Scenario: Unread
- **WHEN** an entry was unread when the list was opened
- **THEN** it shows a dot and is announced as new until the list is closed

#### Scenario: On a phone
- **WHEN** a user opens the list at 375 pixels wide
- **THEN** it opens from the bottom of the screen without horizontal scrolling

### Requirement: Comment preview in the list
An entry about comments SHALL show the start of the latest comment by someone else on that todo, when the viewer can still read it. It MUST NOT show text the viewer can no longer read.

#### Scenario: A comment
- **WHEN** Mia comments "is friday ok?" on a todo Lena is on and Lena opens the list
- **THEN** the entry shows "is friday ok?"

#### Scenario: Deleted since
- **WHEN** Mia deletes that comment before Lena opens the list
- **THEN** its text is not shown

#### Scenario: Access ended
- **WHEN** Lena is no longer on the todo
- **THEN** no text from its comments is shown

### Requirement: Photo of who acted
A notification in the list SHALL show the photo of the person who acted when the viewer can see exactly one person by that name, and their initial otherwise.

#### Scenario: Someone on a shared todo
- **WHEN** Sam, who has a photo, comments on a todo shared with Lena
- **THEN** the notification in Lena's list shows Sam's photo

### Requirement: Respond to invitation notifications
The system SHALL offer eligible recipients clearly labeled actions to accept or decline pending board and todo invitations in their notifications. A todo decline SHALL require confirmation. Failure SHALL be communicated without falsely presenting a successful response.

#### Scenario: Accept an invitation
- **WHEN** an eligible recipient accepts an available invitation from its notification
- **THEN** they join the board or todo and the notification no longer offers the response actions

#### Scenario: Cancel todo rejection
- **WHEN** a recipient chooses to decline a todo invitation and cancels confirmation
- **THEN** the invitation remains available to accept or decline

#### Scenario: Failed response
- **WHEN** a response cannot be saved
- **THEN** the recipient sees an error and is not told that the response succeeded

#### Scenario: Settled or unauthorized invitation
- **WHEN** an account attempts to respond to an invitation it cannot accept or one that is no longer pending
- **THEN** it does not gain access or change the invitation

### Requirement: Occurrence notifications
Marking an occurrence of a shared repeating todo done SHALL notify, and schedule emails, as marking a todo done does, naming the occurrence's date. Undoing it SHALL follow the rules for undone completions. Skipping an occurrence, undoing a skip, and changing or removing a rule SHALL NOT create a notification or an email.

#### Scenario: A member ticks an occurrence
- **WHEN** Sam ticks the 4 March occurrence of "water plants", owned by Lena with Sam and Mia on it
- **THEN** Lena receives an in-app notification naming 4 March and an email is scheduled for Lena, and Mia receives an in-app notification only

#### Scenario: Undone
- **WHEN** Sam undoes that completion before the email is sent
- **THEN** the notifications it created are removed and the email is not sent

#### Scenario: Skipped
- **WHEN** Lena skips an occurrence of a shared series
- **THEN** nobody is notified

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
