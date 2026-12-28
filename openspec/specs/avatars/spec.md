# avatars Specification

## Purpose

Shows each person as a picture wherever the app shows people: their Google photo when they have one, otherwise an origami animal that belongs to their account.

## Requirements

### Requirement: Photo or origami animal
Every person with a Papelito account SHALL be shown with their Google profile photo when they have one and it loads, and otherwise with their origami animal. No account SHALL be shown as initials.

#### Scenario: Email account
- **WHEN** Mia, who signed in by email, assigns herself a note
- **THEN** her avatar on the note is her origami animal

#### Scenario: Google account with a photo
- **WHEN** Alice, whose Google account has a photo, comments on a todo
- **THEN** the comment shows her Google photo

#### Scenario: Photo fails to load
- **WHEN** Alice's Google photo cannot be loaded
- **THEN** an origami animal is shown in its place, not a broken image or initials

### Requirement: Animal belongs to the account
A person's origami animal SHALL be the same on every page and every device, for them and for everyone who sees them. It SHALL NOT change when they change their name or their email, or when they sign in a different way.

#### Scenario: Seen by others
- **WHEN** Mia and Sam both open a board Mia shares with Sam, on different devices
- **THEN** both see Mia as the same animal in the same colors

#### Scenario: Rename
- **WHEN** Mia changes her name to "Mia F."
- **THEN** her animal stays the same

#### Scenario: Losing a photo
- **WHEN** a Google account's photo is removed
- **THEN** its owner is shown as their origami animal from then on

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
