# send Specification

## Purpose

Lets a person send a copy of a card out of the app, to another app or person, in a format they choose. Sending gives no access to the card; that is sharing.

## Requirements

### Requirement: The Send control
A card's screen SHALL offer Send as a row of its more-actions menu, beside Export, for anyone who can open the card and for cards of every kind. It SHALL be an icon with its name, reachable by keyboard. Its icon SHALL differ from the icons for sharing, exporting, sending an invite and sending a comment.

#### Scenario: A member sends a note
- **GIVEN** a person who is a member of a note, not its owner
- **WHEN** they open the note's screen
- **THEN** the card's more-actions menu has a Send row, named "Send card"

#### Scenario: Send is not shown while editing
- **WHEN** the card's screen is editing the card or confirming a change of kind
- **THEN** the more-actions menu, and Send with it, is not shown

### Requirement: Choosing a format
The Send row SHALL open a menu listing the formats a card can be sent in, each as an icon with its name. Choosing a format SHALL send the card in it and close the menu. Text SHALL be the only format until others are added.

#### Scenario: The menu lists Text
- **WHEN** a person chooses Send in the card's more-actions menu
- **THEN** a menu opens showing Text as a choice

#### Scenario: Closing the menu sends nothing
- **WHEN** a person opens the menu and closes it without choosing
- **THEN** nothing is sent or copied

### Requirement: What the text holds
The text SHALL start with the card's title, then its date and time as the screen shows them, then its description, then the sub-items its screen lists, in order. A sub-item that is a todo SHALL be marked done or open; a note SHALL have no mark. Empty parts SHALL be left out. The text SHALL be plain, with no markup.

#### Scenario: A note with sub-items
- **GIVEN** a note "Groceries" with the description "for Saturday", a done sub-task "milk", an open sub-task "eggs" and a subnote "brands"
- **WHEN** it is sent as text
- **THEN** the text reads "Groceries", then "for Saturday", then "☑ milk", "☐ eggs" and "brands", each on its own line

#### Scenario: A card with only a title
- **WHEN** a card with no date, description or sub-items is sent as text
- **THEN** the text is the title alone

#### Scenario: A dated todo
- **GIVEN** a todo due on a date at a time
- **WHEN** it is sent as text
- **THEN** the date and time appear on the line after the title, in the person's language, as the screen shows them

### Requirement: Only what the person can see
The text SHALL hold only what the card's screen shows the person. Each mention SHALL appear as the screen names it, never as its stored code. Comments, activity, people, attachments and reminders SHALL never be included.

#### Scenario: A mention of a person
- **GIVEN** a description that mentions a person the screen shows as "@Dana"
- **WHEN** the card is sent as text
- **THEN** the text holds "@Dana" and no identifier

#### Scenario: A mention of a card the person cannot open
- **WHEN** the description mentions a card the screen shows as a private card
- **THEN** the text names it as the screen does, without its title

#### Scenario: Comments stay behind
- **GIVEN** a card with comments
- **WHEN** it is sent as text
- **THEN** no comment, name of a person on the card or email address is in the text

### Requirement: Text keeps its language and direction
Words the app adds to the text, such as dates, SHALL be in the person's language. Text people wrote SHALL be sent as written, and right-to-left text SHALL keep its direction beside left-to-right text.

#### Scenario: An Arabic note
- **GIVEN** a note with an Arabic title and an English word in its description
- **WHEN** it is sent as text
- **THEN** the Arabic reads right to left in the receiving app and the English word stays in place

### Requirement: Where the text goes
Sending text SHALL open the device's share sheet with the text, where the device has one. Where it has none, the text SHALL be copied and the app SHALL say it was copied. Closing the share sheet without sending SHALL say nothing. A failure SHALL say so and let the person try again.

#### Scenario: A phone with a share sheet
- **WHEN** a person on a phone chooses Text
- **THEN** the share sheet opens with the text, and the person can pick WhatsApp

#### Scenario: A browser without a share sheet
- **WHEN** a person chooses Text in a browser that has no share sheet
- **THEN** the text is copied and the app says it was copied

#### Scenario: The person changes their mind
- **WHEN** the share sheet opens and the person closes it
- **THEN** no error or message is shown

#### Scenario: Copying fails
- **WHEN** the text cannot be shared or copied
- **THEN** the app says it could not be sent, and the person can choose Text again

### Requirement: Sending changes nothing
Sending a card SHALL NOT change the card, add to its activity, notify anyone or give anyone access to it.

#### Scenario: Activity after sending
- **WHEN** a person sends a card as text
- **THEN** the card's activity and the notifications of the people on it are unchanged
