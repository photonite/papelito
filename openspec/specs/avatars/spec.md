# avatars Specification

## Purpose

Shows each person as a picture wherever the app shows people: their Google photo when they have one, otherwise an origami animal that belongs to their account.

## Requirements

### Requirement: Photo or origami animal
Every person with a Papelito account SHALL be shown with the avatar they chose: their origami animal in the color they chose, or their Google photo. A person who hasn't chosen SHALL be shown with their Google profile photo when they have one and it loads, and otherwise with their origami animal. No account SHALL be shown as initials.

#### Scenario: Email account
- **WHEN** Mia, who signed in by email and hasn't chosen an avatar, assigns herself a note
- **THEN** her avatar on the note is her origami animal

#### Scenario: Google account with a photo
- **WHEN** Alice, whose Google account has a photo and who hasn't chosen an avatar, comments on a todo
- **THEN** the comment shows her Google photo

#### Scenario: Photo fails to load
- **WHEN** Alice's Google photo cannot be loaded
- **THEN** an origami animal is shown in its place, not a broken image or initials

#### Scenario: Animal chosen over a photo
- **WHEN** Alice, who has a Google photo, chooses the puma in red
- **THEN** everyone sees her as a red puma, and her photo is not loaded

#### Scenario: Photo chosen again
- **WHEN** Alice, who chose the puma, chooses her Google photo again
- **THEN** everyone sees her Google photo

### Requirement: Animal belongs to the account
A person's origami animal SHALL be the same on every page and every device, for them and for everyone who sees them. It SHALL NOT change when they change their name or their email, or when they sign in a different way. A chosen avatar SHALL stay until its owner chooses another, whatever happens to their Google account.

#### Scenario: Seen by others
- **WHEN** Mia and Sam both open a board Mia shares with Sam, on different devices
- **THEN** both see Mia as the same animal in the same colors

#### Scenario: Rename
- **WHEN** Mia changes her name to "Mia F."
- **THEN** her animal stays the same

#### Scenario: Losing a photo
- **WHEN** a Google account's photo is removed
- **THEN** its owner is shown as their origami animal from then on

#### Scenario: Choice kept across sign-ins
- **WHEN** Alice chose the condor in its natural colors and signs in with Google again after changing her Google photo
- **THEN** she is still shown as the condor in its natural colors

#### Scenario: Choice kept across an email change
- **WHEN** Mia chose the hornero in blue and changes her account email
- **THEN** she is still shown as the hornero in blue

### Requirement: Animals stay recognizable when small
Each animal SHALL be recognizable as that animal at 28px, and two avatars with different paper colors SHALL be distinguishable at the smallest size the app shows an avatar.

#### Scenario: Assignee stack
- **WHEN** a note shows three assignees without photos at 26px
- **THEN** each is recognizable as its animal and the three can be told apart

### Requirement: Avatars are decorative
An avatar SHALL NOT be announced by assistive technology; the person's name SHALL be available as text wherever the avatar is the only thing that identifies them.

#### Scenario: Screen reader on an assignee
- **WHEN** a screen reader reaches an assignee shown only by their avatar
- **THEN** it announces the person's name, not a description of the animal

### Requirement: Only trusted pictures
A profile picture SHALL be loaded only from Google's profile image host. Any other picture address a person puts in their profile SHALL be ignored, and they SHALL be shown as their origami animal.

#### Scenario: Foreign picture address
- **WHEN** a person sets their profile picture to an address on another site
- **THEN** no one's browser loads that address and the person is shown as their origami animal

### Requirement: Choosing an avatar
A signed-in person SHALL be able to choose their avatar from every origami animal, in any of 8 paper colors or the animal's natural colors, and, if they have a Google photo, choose that photo instead. The choice SHALL be offered on the Account page and on the welcome screen, where the current avatar is chosen to begin with. A choice SHALL show at once and be seen by others once it is saved.

#### Scenario: Choosing on the Account page
- **WHEN** Mia opens the Account page, picks the yaguareté and then the green paper
- **THEN** her avatar on the page turns into a green yaguareté at once, and others see it on their next visit

#### Scenario: Every animal and color
- **WHEN** Mia looks through the choices
- **THEN** she can pick any of the 86 animals, each in any of the 9 colors

#### Scenario: Photo choice only with a photo
- **WHEN** Mia, who has no Google photo, opens the choices
- **THEN** no photo choice is offered

#### Scenario: Welcome screen keeps the current avatar
- **WHEN** Sam saves his name on the welcome screen without opening the avatar choices
- **THEN** his avatar stays the one he had, and it is not recorded as a choice

#### Scenario: Save fails
- **WHEN** Mia's choice cannot be saved
- **THEN** her previous avatar comes back and she is told the choice wasn't saved

#### Scenario: Named for assistive technology
- **WHEN** a screen reader reaches an animal in the choices
- **THEN** it announces the animal's name in the page's language and whether it is the chosen one
