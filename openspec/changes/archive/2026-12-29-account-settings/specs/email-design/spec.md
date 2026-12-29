# Spec Delta

## MODIFIED Requirements

### Requirement: Emails look like the todo
Every email about a todo SHALL present its todo as a sticky note with its title. Notification emails SHALL use the todo's color; the invitation SHALL use the default color. The sign-in email and the email-change confirmation SHALL present their code on a sticky note in the default color. The layout SHALL be readable on a 320px-wide screen without horizontal scrolling and MUST NOT depend on web fonts, scripts or external stylesheets.

#### Scenario: A blue todo
- **WHEN** an email about a blue todo is delivered
- **THEN** its note is blue

#### Scenario: On a phone
- **WHEN** an email with a long title and description is viewed 320px wide
- **THEN** the text wraps and nothing scrolls sideways

#### Scenario: Sign-in email
- **WHEN** a sign-in email is delivered
- **THEN** its code is shown on a default-color note

#### Scenario: Email-change confirmation
- **WHEN** an email-change confirmation is delivered
- **THEN** its code is shown on a default-color note

## ADDED Requirements

### Requirement: Email-change confirmation email
The email sent to a new address SHALL carry a confirm button and its 6-digit code, name the account's current email, say how long they stay valid, and say that it can be ignored by someone who did not ask for it. It SHALL be written in the language the person was using when they asked for the change.

#### Scenario: Confirming
- **WHEN** Alice, using Papelito in Spanish, asks to change her email to `alice@new.test`
- **THEN** `alice@new.test` receives a Spanish email naming her current address, with the button and the code

#### Scenario: Plain text
- **WHEN** an email-change confirmation is read as plain text
- **THEN** it shows the code and the confirm link

### Requirement: Email-changed notice
When an account email change takes effect, the old address SHALL receive a notice that names the new address with its local part partly hidden, says when the change happened, and tells someone who did not make the change how to report it. It SHALL carry no sign-in link or code. It SHALL be written in the language the person was using when they asked for the change.

#### Scenario: Notice to the old address
- **WHEN** Alice's email change from `alice@old.test` to `alice@new.test` takes effect
- **THEN** `alice@old.test` receives a notice that names `a***@new.test`, says when, and says how to report it if it was not her

#### Scenario: No way in from the notice
- **WHEN** someone reads the notice at the old address
- **THEN** it contains no link or code that signs in to the account

### Requirement: Security notices
When a passkey is added or a Google account is connected to an account, the account email SHALL receive a notice naming what was added and when, and telling someone who did not do it to remove it from the Account page and how to report it. It SHALL carry no sign-in link or code.

#### Scenario: Passkey added
- **WHEN** a passkey is added to Alice's account
- **THEN** her account email receives a notice that a passkey was added, with its name and the time

#### Scenario: Google connected
- **WHEN** the Google account `alice@gmail.com` is connected to Alice's account
- **THEN** her account email receives a notice naming `alice@gmail.com`
