## ADDED Requirements

### Requirement: Comment authors' pictures
An email that shows comments SHALL show each comment's author with their Google profile photo when they have one, and otherwise with their origami animal, carried in the message itself. No author SHALL be shown as initials. The Google photo SHALL be the only picture an email loads from a server, and MUST only be loaded from Google's profile image host.

#### Scenario: Author with a Google photo
- **WHEN** Lena is emailed about a comment by Alice, whose Google account has a photo
- **THEN** Alice's photo is shown beside her name

#### Scenario: Author without a photo
- **WHEN** Lena is emailed about a comment by Mia, who signed in by email
- **THEN** Mia's origami animal is shown beside her name, without requesting anything from the network

#### Scenario: Several comments by one person
- **WHEN** an email shows three comments by Mia
- **THEN** her animal is attached to the email once

#### Scenario: Images off
- **WHEN** a client does not show images
- **THEN** each comment still shows its author's name and its text
