# user-auth Specification

## Purpose

Identifies the people using Papelito through their Google account or their email address, so that todos have a known owner and access can be controlled.

## Requirements

### Requirement: Sign in with Google
The system SHALL let a visitor sign in with a Google account or by email, as defined in "Sign in by email", and SHALL NOT offer any other sign-in method or guest access. A visitor who starts signing in from a share URL or a todo URL SHALL be returned to that URL.

#### Scenario: First sign-in
- **WHEN** a visitor completes Google sign-in for the first time
- **THEN** a user account is created and they land on their todo list

#### Scenario: Returning sign-in
- **WHEN** an existing user completes Google sign-in
- **THEN** they are signed in to the same account and see their existing todos

#### Scenario: Cancelled or failed sign-in
- **WHEN** the visitor cancels at Google or the provider returns an error
- **THEN** they return to the sign-in page, remain signed out, and see a message that lets them retry

#### Scenario: Sign-in from a share URL
- **WHEN** a visitor completes Google sign-in that they started from a share URL
- **THEN** they land back on that share URL, ready to accept

#### Scenario: Sign-in from a todo URL
- **WHEN** a signed-out visitor opens a todo URL, such as from a notification email, and completes Google sign-in
- **THEN** they land on that todo URL

#### Scenario: Untrusted return address
- **WHEN** a sign-in request carries a return address outside Papelito
- **THEN** it is ignored and the user lands on their todo list

### Requirement: Protected pages
The system SHALL require a valid session for every page and operation that reads or changes todos. The only exceptions are the limited, read-only preview of a share URL defined by the `todo-sharing` capability, and the server-to-server email sender defined by the `notifications` capability, which requires a shared secret and returns no todo data to its caller.

#### Scenario: Signed-out visitor
- **WHEN** a signed-out visitor opens the todo list
- **THEN** they are sent to the sign-in page and no todo data is returned

#### Scenario: Signed-out write
- **WHEN** a signed-out visitor tries to accept or change a shared todo
- **THEN** nothing changes

#### Scenario: Email sender without the secret
- **WHEN** the email sender is called without the correct secret
- **THEN** the request is refused, no email is sent and nothing is returned about any todo

### Requirement: Session persistence
The system SHALL keep a user signed in across page reloads until they sign out or their session is no longer valid.

#### Scenario: Reload
- **WHEN** a signed-in user reloads the page
- **THEN** they remain signed in

### Requirement: Sign out
The system SHALL let a signed-in user sign out.

#### Scenario: User signs out
- **WHEN** a signed-in user chooses to sign out
- **THEN** their session ends and protected pages require signing in again

### Requirement: Sign in by email
The system SHALL let a visitor sign in by typing an email address and then either following the link or entering the 6-digit code from the email it sends. The link SHALL work in any browser or device it is opened on. Either one SHALL work only once and only for a limited time. A visitor who started from a share, board invite or todo URL SHALL be returned to that URL. Signing in by email for the first time SHALL create an account.

#### Scenario: Link on another device
- **WHEN** Sam asks for a sign-in email on his phone and opens the link on his laptop
- **THEN** he is signed in on the laptop

#### Scenario: Code
- **WHEN** Lena asks for a sign-in email and types the code on the code screen
- **THEN** she is signed in on that screen's browser or app

#### Scenario: Wrong or expired code
- **WHEN** a visitor enters a wrong code, or a code or link that has expired or was already used
- **THEN** they remain signed out and see a message that lets them ask for a new email

#### Scenario: Return path kept
- **WHEN** Mia opens a board invite while signed out, asks for a sign-in email and opens its link
- **THEN** she lands on that board invite, ready to join

#### Scenario: Untrusted return address by email
- **WHEN** an email sign-in request carries a return address outside Papelito
- **THEN** it is ignored and the user lands on their todo list

#### Scenario: Same address as a Google account
- **WHEN** Alice, who signs in with Google as `alice@gmail.com`, signs in by email with `alice@gmail.com`
- **THEN** she is in the same account and sees her existing boards

#### Scenario: Email cannot be sent
- **WHEN** the sign-in email cannot be sent
- **THEN** the visitor sees that the email was not sent and can try again

### Requirement: Name at first sign-in
A signed-in person whose account has no name SHALL be asked once what to call them before any other page opens, and SHALL then continue to the page they were going to. Accounts with a name from Google SHALL NOT be asked.

#### Scenario: New email account
- **WHEN** Mia signs in by email for the first time from a board invite
- **THEN** she is asked "What should we call you?", and after saving "Mia" she lands on the board invite and others see her as Mia

#### Scenario: Leaving before saving
- **WHEN** Mia closes the tab on the name step and opens Papelito again later
- **THEN** she is asked for her name again before any other page

#### Scenario: Google account
- **WHEN** a visitor signs in with Google for the first time
- **THEN** they are not asked for a name

### Requirement: Name limits
A person's name SHALL be trimmed, SHALL NOT be blank and SHALL be at most 60 characters, whatever the sign-in method and however it is set.

#### Scenario: Blank name
- **WHEN** Mia submits only spaces on the name step
- **THEN** the name is not saved and she is asked again

#### Scenario: Long name
- **WHEN** an account's name is set to 200 characters by any means
- **THEN** others see only its first 60 characters
