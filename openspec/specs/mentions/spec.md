# mentions Specification

## Purpose

Lets people point at a person or another card from inside a card's description or a comment, so the right person is told and related cards are one tap apart, without revealing anything a reader isn't allowed to see.

## Requirements

### Requirement: Mentions are picked, not typed
In a card's description and in a comment, typing `@` SHALL open a list of people and typing `#` a list of cards, narrowed by what follows. A mention SHALL be made only by choosing an entry from that list, with a pointer, touch or the keyboard. Text typed without choosing an entry, such as `@Dana`, MUST stay plain text and MUST NOT notify anyone.

#### Scenario: Picking a person
- **WHEN** Lena types "@Da" in a comment and chooses Dana from the list
- **THEN** the comment shows a chip with Dana's name and photo where Lena typed

#### Scenario: Typing a name without picking
- **WHEN** Lena types "@Dana" and saves without choosing from the list
- **THEN** the text reads "@Dana" as typed, and nobody is notified

#### Scenario: Keyboard only
- **WHEN** Sam types "#gro", moves to "Groceries" with the arrow keys and presses Enter
- **THEN** a chip for the "Groceries" card is inserted

#### Scenario: Escaping the list
- **WHEN** Sam types "@" and presses Escape
- **THEN** the list closes and "@" stays as typed text

### Requirement: Who can be mentioned
The `@` list SHALL offer the people on the card: its owner, its members and the members of shared boards it is on. For the card's owner it SHALL also offer their remembered invite addresses and Google contacts, as the invite field does. The writer SHALL NOT be offered. The backend MUST refuse a person mention, made by any means, that names someone the writer could not have picked.

#### Scenario: A member's list
- **WHEN** Sam, a member of Lena's card, types "@"
- **THEN** the list offers Lena and the card's other members and board people, and no remembered addresses or contacts

#### Scenario: The owner's list
- **WHEN** Lena, the owner, types "@dan"
- **THEN** the list offers matching people on the card, then the remembered addresses and Google contacts that match

#### Scenario: A forged mention
- **WHEN** Sam sends the backend a description that mentions a person not on the card
- **THEN** the save is refused and nobody is notified

### Requirement: Mentioning someone outside the card invites them
When the owner saves a description or comment that mentions an address that isn't on the card, the system SHALL invite that address to the card, as inviting by email does, without asking first. Inviting MUST NOT happen for a mention a member writes.

#### Scenario: Owner mentions a new person
- **WHEN** Lena mentions dana@example.com, who isn't on the card, in the description and saves
- **THEN** Dana is invited to the card, and the mention is shown as Dana's chip

#### Scenario: Already invited
- **WHEN** Lena mentions an address that already has a pending invite to the card
- **THEN** no second invite is made, and the mention points at the existing invite

### Requirement: An invite by mention can be undone
The save toast SHALL name each address invited by the save and offer Undo for as long as it is shown. The invite email MUST NOT be sent until the toast ends, is closed or is replaced, or the page is put away. Undo SHALL withdraw those invites without sending any email and SHALL leave the saved text as it is.

#### Scenario: Undo
- **WHEN** Lena saves a comment mentioning dana@example.com and presses Undo on the toast
- **THEN** the invite is withdrawn, Dana receives no email, and the mention reads "someone"

#### Scenario: Toast ends
- **WHEN** the toast ends without Undo
- **THEN** Dana receives the invite email

#### Scenario: Leaving the page
- **WHEN** Lena closes the tab while the toast is shown
- **THEN** the invite email is sent

### Requirement: Card mentions
The `#` list SHALL offer the cards the writer can open, matched by title as search matches. A card mention SHALL NOT notify anyone or invite anyone, and the mentioned card SHALL NOT show where it is mentioned.

#### Scenario: Mentioning a card
- **WHEN** Sam mentions "Groceries" in a comment
- **THEN** the comment shows a chip for "Groceries", and nobody on "Groceries" is notified

### Requirement: Mentions show what the reader may see
A mention SHALL be shown according to the reader's own access, now. A person shows their current name and photo. A pending invite shows its address to the owner and "invited person" to anyone else. A withdrawn, declined or removed invite shows "someone". A card the reader can open shows its title and color and opens it. Otherwise it shows "private card", or "deleted card" once deleted, with no link. A mention MUST NOT reveal a name, address or title the reader couldn't otherwise see.

#### Scenario: Name change
- **WHEN** Dana changes their name to "Dani" after being mentioned
- **THEN** every mention of Dana reads "Dani"

#### Scenario: A member sees an invite
- **WHEN** Sam, a member, reads a description that mentions Lena's pending invite to dana@example.com
- **THEN** the chip reads "invited person" and does not show the address

#### Scenario: The invite is accepted
- **WHEN** Dana accepts that invite
- **THEN** everyone on the card sees the chip as Dana's name and photo

#### Scenario: A card the reader can't open
- **WHEN** Sam reads a comment mentioning a card of Lena's that isn't shared with Sam
- **THEN** the chip reads "private card", with no title and no link

#### Scenario: Directly to the backend
- **WHEN** Sam asks the backend to resolve a mention of a card Sam can't open
- **THEN** Sam gets no title for it

### Requirement: Mentions read as text elsewhere
Wherever the text leaves the card's screen, a mention SHALL read as the reader would see it in the app, with no ids: in notification emails, in export, in the description's history in the activity, and in the search excerpt. Search SHALL match a mention by what it shows.

#### Scenario: Email
- **WHEN** Mia receives a comment email for a comment that mentions Dana
- **THEN** the email reads "@Dana" where the mention is

#### Scenario: Export
- **WHEN** Lena exports a card whose description mentions "Groceries"
- **THEN** the export reads "#Groceries" there

#### Scenario: Searching
- **WHEN** Lena searches for "dana"
- **THEN** cards whose description mentions Dana are found

### Requirement: Mentions are live
New, changed and removed mentions, and changes to what a mention shows, SHALL reach everyone with the card open without a reload, as the text they are in does.

#### Scenario: Accepted while open
- **WHEN** Sam has the card open and Dana accepts the invite
- **THEN** Sam's "invited person" chip turns into Dana's name without a reload

### Requirement: Mentions are reachable
The mention list SHALL be announced to assistive technology as a list of suggestions for the field, and a chip SHALL be read out as the person or card it shows. Chips SHALL follow the text's reading direction.

#### Scenario: Screen reader
- **WHEN** Ana, using a screen reader, types "@"
- **THEN** Ana hears that suggestions are available and hears each one as Ana moves through them
