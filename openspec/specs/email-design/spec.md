# email-design Specification

## Purpose
Defines how the emails Papelito sends look and degrade, so that they read as part of the app in ordinary mail clients.

## Requirements

### Requirement: Emails look like the todo
Every email about a todo SHALL present its todo as a sticky note with its title. Notification emails SHALL use the todo's color; the invitation SHALL use the default color. The sign-in email SHALL present its code on a sticky note in the default color. The layout SHALL be readable on a 320px-wide screen without horizontal scrolling and MUST NOT depend on web fonts, scripts or external stylesheets.

#### Scenario: A blue todo
- **WHEN** an email about a blue todo is delivered
- **THEN** its note is blue

#### Scenario: On a phone
- **WHEN** an email with a long title and description is viewed 320px wide
- **THEN** the text wraps and nothing scrolls sideways

#### Scenario: Sign-in email
- **WHEN** a sign-in email is delivered
- **THEN** its code is shown on a default-color note

### Requirement: Illustrations
The invitation, assignment, completion and subtask completion emails SHALL show a hand-drawn illustration. Other emails SHALL NOT. Illustrations SHALL be carried in the message itself and MUST NOT be loaded from a server. An email MUST remain understandable with its images hidden.

#### Scenario: Assignment
- **WHEN** Mia is emailed that Alice gave her a todo
- **THEN** the email shows an illustration without requesting anything from the network

#### Scenario: Comments
- **WHEN** Lena is emailed about new comments
- **THEN** the email has no illustration

#### Scenario: Images off
- **WHEN** a client does not show images
- **THEN** what happened, the todo's title and the actions are still shown as text

### Requirement: User text is inert
Names, titles, descriptions, subtask titles and comment text MUST appear in emails as text and MUST NOT be interpreted as markup. Web addresses in them MUST NOT be rendered as links by the email.

#### Scenario: Markup in a title
- **WHEN** a todo is titled `<a href="https://evil.test">click</a>`
- **THEN** the email shows those characters and contains no link to evil.test

### Requirement: Plain-text version
Every email SHALL include a plain-text part with the same information and the same action links.

#### Scenario: Text-only client
- **WHEN** a comment email is read as plain text
- **THEN** it shows who commented, the todo's title, the comment text and the Reply link

### Requirement: Sign-in email
The sign-in email SHALL carry both a sign-in button and its 6-digit code, say how long they stay valid, and say that it can be ignored by someone who did not ask for it. It SHALL be written in the language the visitor was using when they asked for it.

#### Scenario: Spanish visitor
- **WHEN** a visitor using Papelito in Spanish asks for a sign-in email
- **THEN** the email is in Spanish, with the button and the code

#### Scenario: Arabic visitor
- **WHEN** a visitor using Papelito in Arabic asks for a sign-in email
- **THEN** the email is in Arabic and reads right to left, with the code shown left to right

#### Scenario: Plain text
- **WHEN** a sign-in email is read as plain text
- **THEN** it shows the code and the sign-in link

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
