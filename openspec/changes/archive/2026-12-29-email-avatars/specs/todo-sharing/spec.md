## MODIFIED Requirements

### Requirement: Profile photos
The system SHALL show the people on a todo with their Google profile photo, and with their origami animal when they have none or it cannot be loaded. A photo SHALL be visible only to people who can already see that person's name, and MUST only be loaded from Google's profile image host.

#### Scenario: Member with a photo
- **WHEN** Alice opens a todo that Sam is a member of and Sam has a Google photo
- **THEN** she sees Sam's photo among the people on the todo, named Sam

#### Scenario: No photo
- **WHEN** a person has no photo, or their photo fails to load
- **THEN** their origami animal is shown in its place

#### Scenario: Photo address on another host
- **WHEN** a user sets their account's photo address to a server that is not Google's profile image host
- **THEN** it is not stored as their photo and nobody's browser requests it

#### Scenario: Not connected
- **WHEN** a user who shares no todo with Sam requests Sam's profile
- **THEN** neither Sam's name nor Sam's photo is returned, except through the inviting owner's uniquely matched invitee lookup

#### Scenario: Before joining
- **WHEN** someone views an invite link they have not accepted
- **THEN** no profile photos are shown
