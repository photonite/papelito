# device-promos Specification

## Purpose

Offers a person, at moments where it helps, what the device they are using can do for Papelito but isn't doing yet, such as installing the app or turning on push, and stops offering it once they have said no often enough.

## Requirements

### Requirement: Promos stay on the device
A promo SHALL be a toast about the device in use. Whether a promo is shown, snoozed or retired SHALL be kept on that device only. A promo MUST NOT appear in the notification list, change the unread count, be emailed or be pushed. Each promo SHALL be offered only while it is still true for that device, so a device where the app is installed is never offered install, and one with push on is never offered push.

#### Scenario: Not in the notification list
- **WHEN** Lena is shown the push promo on her phone
- **THEN** her notification list and unread count are unchanged, and she gets no email or push about it

#### Scenario: Another device is asked on its own
- **WHEN** Lena has retired the push promo on her phone and sets a reminder on her laptop, where push is off
- **THEN** her laptop offers the push promo

#### Scenario: No longer true
- **WHEN** Sam turns push on for his laptop from the notification settings and then sets a reminder there
- **THEN** no push promo is shown

### Requirement: One promo at a time
The app SHALL show at most one promo per page load. A promo MUST NOT be shown while another toast is on screen. If a promo becomes due while one is, the promo SHALL wait and show after that toast has gone, as long as the page is still open.

#### Scenario: After another toast
- **WHEN** Sam sends an invitation and a toast confirms it, while the push promo is due
- **THEN** the push promo shows only after that toast has gone

#### Scenario: Only one per page load
- **WHEN** Lena has seen the install promo on a page and then sets a reminder on the same page
- **THEN** no push promo is shown until the page is loaded again

### Requirement: Dismissing snoozes a promo
Closing a promo, or letting it end on its own, SHALL count as a dismissal. After a dismissal, that promo SHALL NOT be shown again on that device for 14 days.

#### Scenario: Closed
- **WHEN** Lena closes the push promo and sets another reminder on the same phone 3 days later
- **THEN** no push promo is shown

#### Scenario: Snooze is over
- **WHEN** Lena closed the push promo 15 days ago and sets a reminder on the same phone
- **THEN** the push promo is shown

#### Scenario: Timed out
- **WHEN** the install promo ends on its own without Sam touching it
- **THEN** it counts as a dismissal and is snoozed on that device for 14 days

### Requirement: Retired after three dismissals
After a promo has been dismissed 3 times on a device, it SHALL NOT be shown on that device again.

#### Scenario: Third dismissal
- **WHEN** Lena closes the push promo on her phone for the third time
- **THEN** her phone never offers the push promo again

### Requirement: Accepting retires a promo
Using a promo's action SHALL retire that promo on the device, whatever happens next. A promo SHALL also be retired when the browser reports that what it offers can never be granted to the page, such as push permission being blocked.

#### Scenario: Accepted
- **WHEN** Sam taps the push promo's action on his laptop and then refuses the browser's permission dialog
- **THEN** his laptop never offers the push promo again

#### Scenario: Blocked before it was offered
- **WHEN** Lena has blocked notifications for Papelito in her browser and sets a reminder
- **THEN** no push promo is shown, and none will be on that browser

### Requirement: Push promo at a moment it helps
On a device where push can work and is not on for the signed-in person, the push promo SHALL be offered right after they save a reminder, or send an invitation from a card's or a board's sharing panel. Its words SHALL fit the moment: getting the reminder as a push, or hearing when people reply. It SHALL NOT be offered at any other moment.

#### Scenario: After setting a reminder
- **WHEN** Sam saves a reminder on a card on his laptop, where push is off
- **THEN** the push promo offers to send him that reminder as a push

#### Scenario: After inviting someone
- **WHEN** Lena sends an invitation to a board on her Android phone, where push is off
- **THEN** the push promo offers to tell her by push when people reply

#### Scenario: Not for an invitation from a mention
- **WHEN** Sam mentions someone who isn't on the card and lets the toast invite them
- **THEN** no push promo is shown

#### Scenario: Not on page load
- **WHEN** Sam opens his boards on a device where push is off
- **THEN** no push promo is shown

### Requirement: Push promo turns push on
The push promo's action SHALL ask the browser for permission and, when it is given, turn push on for that device exactly as the notification settings do. Closing the promo MUST NOT ask the browser for anything. If push could not be turned on, the person SHALL be told, and the notification settings remain the place to try again.

#### Scenario: Turned on
- **WHEN** Sam taps the push promo's action and allows notifications in the browser's dialog
- **THEN** push is on for his laptop and the notification settings show it as on

#### Scenario: Closing asks nothing
- **WHEN** Lena closes the push promo
- **THEN** her browser shows no permission dialog

#### Scenario: Could not turn on
- **WHEN** Sam allows notifications but saving his device fails
- **THEN** he is told push could not be turned on

### Requirement: iPhone and iPad are offered install instead
On an iPhone or iPad where Papelito is not installed, push cannot work. At the push promo's moments, such a device SHALL be offered the install promo instead, saying that installing is how to get notifications there. It SHALL count as the install promo for snoozing and retiring.

#### Scenario: Reminder on an iPhone
- **WHEN** Sam saves a reminder in Safari on his iPhone, where Papelito is not installed
- **THEN** he is offered installing, with words saying that is how to get the reminder as a notification, and a link to the install page

#### Scenario: Counts against install
- **WHEN** Sam closes that offer, and opens his boards on the same iPhone the next day
- **THEN** no install promo is shown, because install is snoozed
