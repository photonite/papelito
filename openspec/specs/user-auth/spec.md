# user-auth Specification

## Purpose

Identifies the people using Papelito through their Google account or their email address, so that todos have a known owner and access can be controlled.

## Requirements

### Requirement: Sign in with Google
The system SHALL let a visitor sign in with a Google account, by email, as defined in "Sign in by email", or with a passkey, as defined by the `passkeys` capability, and SHALL NOT offer any other sign-in method or guest access. A visitor who starts signing in from a share URL or a todo URL SHALL be returned to that URL.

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
The system SHALL require a valid session for every page and operation that reads or changes todos. The only exceptions are the limited, read-only preview of a share URL defined by the `todo-sharing` capability, and the server-to-server email sender defined by the `notifications` capability, which requires a shared secret and returns no todo data to its caller. The site's root SHALL show the landing page to a signed-out visitor instead of the boards.

#### Scenario: Signed-out visitor
- **WHEN** a signed-out visitor opens the site's root
- **THEN** they see the landing page and no todo data is returned

#### Scenario: Signed-out visitor on another page
- **WHEN** a signed-out visitor opens a board or todo page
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
A signed-in person who hasn't chosen a name in Papelito SHALL be asked once what to call them before any other page opens, and SHALL then continue to the page they were going to. This SHALL include Google accounts, whose Google name SHALL be filled in to begin with. The same screen SHALL show their avatar and let them change it. A name chosen in Papelito SHALL NOT be replaced by the name on their Google account.

#### Scenario: New email account
- **WHEN** Mia signs in by email for the first time from a board invite
- **THEN** she is asked "What should we call you?", and after saving "Mia" she lands on the board invite and others see her as Mia

#### Scenario: Leaving before saving
- **WHEN** Mia closes the tab on the name step and opens Papelito again later
- **THEN** she is asked for her name again before any other page

#### Scenario: Google account
- **WHEN** a visitor signs in with Google for the first time as "Alice Smith"
- **THEN** they are asked what to call them with "Alice Smith" filled in, and after saving they continue to the page they were going to

#### Scenario: Existing Google account
- **WHEN** Alice, who signed in with Google before this screen existed, opens Papelito
- **THEN** she is asked once what to call her, and never again after she saves

#### Scenario: Google rename
- **WHEN** Alice saved "Ali" in Papelito and later renames herself in Google and signs in again
- **THEN** others still see her as "Ali"

### Requirement: Name limits
A person's name SHALL be trimmed, SHALL NOT be blank and SHALL be at most 60 characters, whatever the sign-in method and however it is set.

#### Scenario: Blank name
- **WHEN** Mia submits only spaces on the name step
- **THEN** the name is not saved and she is asked again

#### Scenario: Long name
- **WHEN** an account's name is set to 200 characters by any means
- **THEN** others see only its first 60 characters

### Requirement: Account email
Each account SHALL have exactly one account email. Invitations SHALL match a person only at their account email, notifications SHALL go only to it, and signing in by email at it SHALL always reach the account, whatever Google account is connected.

#### Scenario: Invite to the account email
- **WHEN** Alice's account email is `alice@new.test` and Bob invites `alice@new.test` to a board
- **THEN** Alice sees and can accept the invitation

#### Scenario: Invite to a connected Google address
- **WHEN** Alice's account email is `alice@new.test`, her connected Google account is `alice@gmail.com`, and Bob invites `alice@gmail.com`
- **THEN** the invitation does not match Alice's account

#### Scenario: Email sign-in at the account email
- **WHEN** Alice's connected Google account is `alice@gmail.com` and she signs in by email with `alice@new.test`
- **THEN** she is in her account

### Requirement: Account page
A signed-in person SHALL be able to open an Account page from the account menu. It SHALL show their name, their language, their account email, their connected Google account if any, and their passkeys, and SHALL say that invitations reach them only at their account email.

#### Scenario: Opening the Account page
- **WHEN** Alice opens the account menu and chooses Account
- **THEN** she sees her name, `alice@new.test` as her account email, `alice@gmail.com` as her Google account, her passkeys, and that invitations reach her only at `alice@new.test`

#### Scenario: No Google account
- **WHEN** Mia, who has only ever signed in by email, opens the Account page
- **THEN** she sees that no Google account is connected and can connect one

### Requirement: Change account email
A person SHALL be able to change their account email after a recent passkey sign-in, as defined by the `passkeys` capability. The change SHALL take effect only once the link or code sent to the new address is used, within a limited time. The old address SHALL be told every time a change takes effect. Boards and todos already joined SHALL stay; invitations still pending for the old address SHALL no longer match.

#### Scenario: Changing the email
- **WHEN** Alice confirms with her passkey, enters `alice@new.test`, and follows the link sent there
- **THEN** her account email is `alice@new.test`, she keeps her boards and todos, and `alice@old.test` receives a notice that the email was changed

#### Scenario: No recent passkey proof
- **WHEN** Alice asks to change her email without a passkey sign-in in the last 10 minutes, by any means, including directly against the sign-in service
- **THEN** no email is sent to the new address and her account email does not change

#### Scenario: No passkey yet
- **WHEN** Mia, who has no passkey, opens the email change
- **THEN** she is told to add a passkey first, which needs a recent sign-in, and can then change her email

#### Scenario: Link not used
- **WHEN** Alice asks to change her email to `alice@new.test` and never follows the link
- **THEN** her account email stays the old one and the link stops working after its time limit

#### Scenario: Address already taken
- **WHEN** Alice asks to change her email to an address that is another account's email
- **THEN** the change is refused and nothing is sent to that address

#### Scenario: Pending invitation to the old address
- **WHEN** Bob invited `alice@old.test` to a board and Alice changes her email before accepting
- **THEN** that invitation no longer matches her account

#### Scenario: Notifications follow the new address
- **WHEN** Alice's email change to `alice@new.test` takes effect and Bob then assigns her a todo
- **THEN** the assignment email goes to `alice@new.test` only

### Requirement: Connect Google
A person SHALL be able to connect a Google account at any address, switch it for another Google account, or disconnect it. A Google account already connected to another Papelito account SHALL be refused. Accounts SHALL never be merged. Connecting, switching or disconnecting SHALL NOT change the account email. The account email SHALL be told when a Google account is connected.

#### Scenario: Connecting a different address
- **WHEN** Mia, whose account email is `mia@work.test`, connects the Google account `mia@gmail.com`
- **THEN** she can sign in with that Google account and her account email stays `mia@work.test`

#### Scenario: Switching
- **WHEN** Mia switches her connected Google account from `mia@gmail.com` to `mia.b@gmail.com`
- **THEN** only `mia.b@gmail.com` signs her in with Google

#### Scenario: Disconnecting
- **WHEN** Mia disconnects her Google account
- **THEN** Google no longer signs her in, and email sign-in at her account email still does

#### Scenario: Google account used elsewhere
- **WHEN** Mia tries to connect a Google account that is already connected to Bob's Papelito account
- **THEN** it is refused, neither account changes, and she sees why

### Requirement: Google sign-in reaches an existing email account
A first Google sign-in with a Google address that is an existing account's email SHALL sign in to that account and connect that Google account to it, as the account email always reaches its account. The account's owner SHALL be told by email that a Google account was connected.

#### Scenario: Email first, Google second
- **WHEN** Mia, who signs in by email as `mia@gmail.com`, signs in with Google as `mia@gmail.com` for the first time
- **THEN** she is in the same account, sees her existing boards, and receives a notice that a Google account was connected

### Requirement: Change name
A signed-in person SHALL be able to change their name from the Account page at any time, under the same limits as "Name limits". Others SHALL see the new name.

#### Scenario: Changing the name
- **WHEN** Alice changes her name from "Alice Smith" to "Ali" on the Account page
- **THEN** others see her as "Ali" on boards, comments and emails sent after the change

#### Scenario: Blank name
- **WHEN** Alice saves only spaces as her name
- **THEN** her name stays "Alice Smith" and she sees that a name is required

### Requirement: Chosen name kept
A name a person typed, at first sign-in or on the Account page, SHALL be kept when they later sign in with Google, connect or switch Google, or change their email. A person who never typed a name SHALL keep showing their name from Google.

#### Scenario: Google sign-in after typing a name
- **WHEN** Mia typed "Mia" at first sign-in and later signs in with Google, where she is "Mia Brown"
- **THEN** others still see her as "Mia"

#### Scenario: Google name without a chosen name
- **WHEN** Alice signed up with Google as "Alice Smith" and never typed a name
- **THEN** others see her as "Alice Smith"
