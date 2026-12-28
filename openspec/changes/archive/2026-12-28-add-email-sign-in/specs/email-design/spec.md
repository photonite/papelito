## MODIFIED Requirements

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

## ADDED Requirements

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
