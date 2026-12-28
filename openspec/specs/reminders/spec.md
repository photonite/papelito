# reminders Specification

## Purpose

Lets a person be reminded about a card at moments they choose, once, on a rule of their own, or every time a repeating card comes around, without anyone else on the card seeing or receiving it.

## Requirements

### Requirement: Reminders belong to a card and a person
A person SHALL be able to add reminders to any card they can read, a todo or a note, and to have several on one card. A reminder SHALL belong to exactly one card and to the person who set it. Only that person SHALL see, change or be notified by it; the database MUST refuse anyone else.

#### Scenario: Several on one card
- **WHEN** Lena adds a reminder for Tuesday 9:00 and another for Friday 17:00 to "book flights"
- **THEN** both are kept and each fires at its moment

#### Scenario: On a shared card
- **WHEN** Lena sets a reminder on a card Sam and Mia are on
- **THEN** only Lena is reminded, and Sam and Mia see no sign of it

#### Scenario: Someone else's reminder
- **WHEN** Sam tries to read, change or delete Lena's reminder
- **THEN** he is refused and the reminder is unchanged

#### Scenario: On a note
- **WHEN** Lena adds a reminder to the note "call the bank"
- **THEN** it fires as on a todo

### Requirement: A limit per card
A person SHALL be able to have at most 10 reminders on one card.

#### Scenario: The eleventh
- **WHEN** Lena has 10 reminders on a card and adds another
- **THEN** nothing is saved and a validation message is shown

### Requirement: Once reminders
A reminder SHALL be able to fire once, at a date and time the person chooses, in the zone their device was in when they set it. After firing, it SHALL be gone.

#### Scenario: Fires and goes
- **WHEN** Lena, in Buenos Aires, sets a reminder on "renew passport" for 30 December 9:00
- **THEN** she is reminded at 9:00 Buenos Aires time on 30 December, and the card no longer has that reminder

#### Scenario: Travelling
- **WHEN** Lena set that reminder in Buenos Aires and is in Madrid on 30 December
- **THEN** she is reminded at 9:00 Buenos Aires time, and the card shows that moment in Madrid time with Buenos Aires alongside

#### Scenario: In the past
- **WHEN** Lena submits a once reminder for a moment that has passed
- **THEN** nothing is saved and a validation message is shown

### Requirement: Reminders with their own rule
A reminder SHALL be able to repeat from a first date and time by its own rule, of the same forms and limits as a card's repeat rule, on any card, dated or not. Its time SHALL stay the same in the zone it was set in, across changes of daylight saving. It SHALL be gone after its last occurrence.

#### Scenario: Every Monday until done
- **WHEN** Lena gives the undated todo "renew passport" a reminder every week on Monday at 9:00
- **THEN** she is reminded every Monday at 9:00 until the todo is done or she removes the reminder

#### Scenario: Daylight saving
- **WHEN** Lena, in Madrid, has a daily 9:00 reminder and the clocks change
- **THEN** it still fires at 9:00 Madrid time

#### Scenario: Ends after a number of times
- **WHEN** Lena's reminder repeats daily and ends after 3 times
- **THEN** she is reminded three times and the reminder is then gone

#### Scenario: Card's rule changes
- **WHEN** a card repeats weekly on Monday, Lena's own-rule reminder on it is every Monday, and Sam moves the series to Tuesday
- **THEN** Lena's reminder still fires on Mondays

### Requirement: Reminders for each occurrence
On a repeating card, a reminder SHALL be able to fire for every occurrence at an offset from it. With a time, the offset SHALL be at its time or a number of minutes, hours or days before. Without one, it SHALL be on the day or a number of days before, at a time of day in the zone the person was in.

#### Scenario: Before a timed series
- **WHEN** the note "standup" repeats every weekday at 10:00 Madrid time and Lena sets a reminder 15 minutes before each time
- **THEN** she is reminded at 9:45 Madrid time on every weekday it falls on

#### Scenario: An untimed series
- **WHEN** "water plants" repeats every 3 days with no time and Lena sets a reminder on the day at 9:00
- **THEN** she is reminded at 9:00 on every day it falls on

#### Scenario: Days before
- **WHEN** a yearly untimed card "Mia's birthday" falls on 12 May and Lena sets a reminder 2 days before at 18:00
- **THEN** she is reminded on 10 May at 18:00

#### Scenario: Only on repeating cards
- **WHEN** Lena looks for a reminder for each occurrence on a card that does not repeat
- **THEN** there is none, and the database refuses one if asked

#### Scenario: No minutes on an untimed series
- **WHEN** a reminder 1 hour before is submitted for a series with no time
- **THEN** nothing is saved and a validation message is shown

### Requirement: Each-occurrence reminders follow the series
A reminder for each occurrence SHALL follow the card's series: changes to its date, time, zone, rule or end SHALL move it, and a skipped or done occurrence SHALL NOT be reminded. If the card stops repeating, or its time is removed or added so the offset no longer fits, the reminder SHALL be removed.

#### Scenario: The standup moves
- **WHEN** Lena is reminded 15 minutes before a 10:00 standup and Sam moves it to 10:30
- **THEN** she is reminded at 10:15

#### Scenario: A skipped day
- **WHEN** Sam skips the 12 January occurrence of the standup
- **THEN** Lena is not reminded for 12 January, and is for the next one

#### Scenario: Ticked early
- **WHEN** Lena ticks the 4 March occurrence of "water plants" before her reminder for it
- **THEN** she is not reminded for 4 March

#### Scenario: Rule removed
- **WHEN** Sam removes the repeat rule from the standup
- **THEN** Lena's reminders for each occurrence on it are removed

### Requirement: Done todos pause their reminders
While a todo is done, none of its reminders SHALL fire. When it is reopened, its reminders SHALL fire from their next moment after the reopening; moments passed while it was done SHALL NOT be reminded. A once reminder whose moment passed while the todo was done SHALL be gone. Notes have no status and are not paused.

#### Scenario: Done before the reminder
- **WHEN** Lena has a reminder on Tuesday 9:00 and the todo is marked done on Monday
- **THEN** she is not reminded on Tuesday

#### Scenario: Reopened
- **WHEN** Lena's todo with a reminder every Monday is done on 5 January and reopened on 14 January
- **THEN** she is not reminded on 12 January, and is on 19 January

#### Scenario: Reopened before the moment
- **WHEN** a todo with a once reminder for Friday is done on Wednesday and reopened on Thursday
- **THEN** Lena is reminded on Friday

### Requirement: Late reminders
A reminder SHALL be delivered at its moment. If the system cannot deliver it within an hour of its moment, it SHALL NOT be delivered; a repeating reminder SHALL move on to its next moment and a once reminder SHALL be gone.

#### Scenario: A short delay
- **WHEN** the system is down from 9:00 to 9:10 and Lena has a reminder at 9:00
- **THEN** she is reminded when it is back, around 9:10

#### Scenario: A long outage
- **WHEN** the system is down for three hours over a daily reminder
- **THEN** that day's reminder is not delivered, and the next day's is

#### Scenario: Several missed
- **WHEN** Lena has a once reminder and a daily reminder that both fall inside a three-hour outage
- **THEN** neither is delivered late, the once reminder is gone, and the daily one fires the next day

### Requirement: Reminders end with access
A person's reminders on a card SHALL be removed when the card is deleted or when they can no longer read it, by leaving it, being removed, or losing access to its board. Changes others make to the card SHALL NOT change their once and own-rule reminders.

#### Scenario: Leaving
- **WHEN** Lena has reminders on Sam's card and leaves it
- **THEN** her reminders on it are removed and never fire

#### Scenario: Card deleted
- **WHEN** Sam deletes a card Lena has a reminder on
- **THEN** her reminder is removed and never fires

#### Scenario: Card edited
- **WHEN** Sam changes the title and due date of a card Lena has a once reminder on
- **THEN** her reminder keeps its moment, and the reminder shows the new title

### Requirement: Setting reminders on the card's screen
The card's screen SHALL list the viewer's reminders on it, next to its date, each described in words, and SHALL let them add, change and remove reminders. When the card has a date, adding SHALL offer quick choices from it. Each-occurrence choices SHALL be offered only on repeating cards.

#### Scenario: Quick choices on a dated card
- **WHEN** Lena adds a reminder to a todo due 20 December at 15:00
- **THEN** she is offered at its time, 1 hour before and 1 day before, alongside choosing a moment

#### Scenario: Described in words
- **WHEN** Lena has a reminder every Monday at 9:00 and one 15 minutes before each standup
- **THEN** the list says "Every week on Monday, 09:00" and "15 minutes before each time"

#### Scenario: Removing
- **WHEN** Lena removes a reminder
- **THEN** it is gone and does not fire

#### Scenario: Keyboard and screen readers
- **WHEN** Lena uses only the keyboard and a screen reader
- **THEN** she can add, change and remove reminders, and each is read out in words

### Requirement: A card shows its reminders to their owner
A card with one or more of the viewer's reminders SHALL show a bell to the viewer, with the next moment one fires in its tooltip and read out to assistive technology. Others on the card SHALL NOT see it.

#### Scenario: On the board
- **WHEN** Lena has a reminder on "book flights" for Tuesday 9:00
- **THEN** its card on her board shows a bell whose tooltip says Tuesday 9:00

#### Scenario: Paused
- **WHEN** the todo is done
- **THEN** the bell is not shown while it stays done

#### Scenario: Not someone else's
- **WHEN** Sam views a card Lena has reminders on
- **THEN** he sees no bell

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
