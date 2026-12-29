# passkeys Specification

## Purpose
Lets a person prove it is them with a passkey, both to sign in and as the stronger proof Papelito requires before sensitive account changes such as a new account email.

## Requirements

### Requirement: Add a passkey
A signed-in person SHALL be able to add a passkey from the Account page. Adding one SHALL require a sign-in, by any method, within the last 10 minutes. Without a recent sign-in, the person SHALL confirm it is them on the Account page, never on the sign-in page: with one of their passkeys, or with a 6-digit code sent to their account email, which SHALL always be offered. An account SHALL be able to hold several passkeys.

#### Scenario: Adding after a recent sign-in
- **WHEN** Alice signed in by email 2 minutes ago and adds a passkey on her laptop
- **THEN** the passkey is saved and listed on her Account page

#### Scenario: Old session
- **WHEN** Alice's session started 3 days ago and she tries to add a passkey
- **THEN** no passkey is saved until she confirms it is her, and she stays on the Account page while she does

#### Scenario: First passkey, confirmed by email code
- **WHEN** Alice, with no passkeys and a session from 3 days ago, adds a passkey, receives a code at her account email and enters it on the Account page
- **THEN** her browser asks her to create the passkey, and once she does it is saved and listed

#### Scenario: Confirmed with an existing passkey
- **WHEN** Alice, with a passkey on her laptop and a session from 3 days ago, adds a passkey and confirms with her laptop's passkey
- **THEN** her browser asks her to create the new passkey, and once she does both are listed

#### Scenario: Passkey on another device
- **WHEN** Alice, whose only passkey is on her phone, adds one on her laptop with an old session and chooses the email code instead
- **THEN** she can confirm with the code and add the passkey

#### Scenario: Wrong code
- **WHEN** Alice enters a code that is wrong or more than an hour old
- **THEN** no passkey is saved, she is told the code didn't work, and she can ask for a new one

#### Scenario: Another account's passkey
- **WHEN** Alice confirms with a passkey that belongs to a different Papelito account
- **THEN** no passkey is saved and she is signed out, as for any confirmation with another account's passkey

#### Scenario: Second passkey
- **WHEN** Alice, who has a passkey on her laptop, adds one on her phone
- **THEN** both are listed

### Requirement: Suggest a backup passkey
The Account page SHALL suggest adding a second passkey to a person who has exactly one.

#### Scenario: One passkey
- **WHEN** Alice has one passkey and opens the Account page
- **THEN** she sees a suggestion to add another on a different device

#### Scenario: Two passkeys
- **WHEN** Alice has two passkeys and opens the Account page
- **THEN** no suggestion is shown

### Requirement: List passkeys
The Account page SHALL list a person's passkeys, each with the name of the device or password manager it was added from where known, and the date it was added.

#### Scenario: Listing
- **WHEN** Alice opens the Account page
- **THEN** she sees each of her passkeys with its name and the date it was added

### Requirement: Remove a passkey
A person SHALL be able to remove any of their passkeys. Removing one SHALL require a passkey sign-in within the last 10 minutes. A person whose only passkey is lost SHALL be able to remove it after signing in by email or Google within the last 10 minutes, or after confirming with a 6-digit code sent to their account email on the Account page. Neither SHALL send the person to the sign-in page.

#### Scenario: Removing with a recent passkey sign-in
- **WHEN** Alice signed in with her phone's passkey 1 minute ago and removes her laptop's passkey
- **THEN** the laptop's passkey is removed and can no longer sign in

#### Scenario: Without a recent passkey sign-in
- **WHEN** Alice signed in by email 1 minute ago, has two passkeys and tries to remove one
- **THEN** nothing is removed until she confirms with a passkey, which she does on the Account page

#### Scenario: Only passkey lost
- **WHEN** Alice's only passkey was on a phone she lost, and she signed in by email 1 minute ago
- **THEN** she can remove that passkey

#### Scenario: Only passkey lost, old session
- **WHEN** Alice's only passkey was on a phone she lost, her session started 3 days ago, and she removes the passkey
- **THEN** she is sent a code at her account email, and once she enters it on the Account page the passkey is removed

### Requirement: Sign in with a passkey
The sign-in page SHALL offer signing in with a passkey alongside Google and email, and SHALL offer saved passkeys when the email field is focused where the browser supports it. A passkey sign-in SHALL return the person to the share, board invite or todo URL they started from, under the same rules as other sign-ins.

#### Scenario: Passkey sign-in
- **WHEN** Alice chooses "Sign in with a passkey" and confirms on her device
- **THEN** she is signed in to her account

#### Scenario: Cancelled
- **WHEN** Alice cancels the passkey prompt
- **THEN** she stays on the sign-in page, signed out, and can choose any sign-in method

#### Scenario: Unknown passkey
- **WHEN** a passkey whose account was removed, or that no account holds, is used
- **THEN** the visitor stays signed out and sees that the passkey is not recognized

#### Scenario: Return path kept
- **WHEN** Mia opens a board invite while signed out and signs in with a passkey
- **THEN** she lands on that board invite, ready to join

### Requirement: Recent passkey proof
Where a requirement asks for a recent passkey sign-in, the server SHALL accept only a passkey sign-in or passkey confirmation completed within the last 10 minutes in the same session, and SHALL decide this itself, never from what the browser says. The person SHALL be able to give that proof on the spot without signing out.

#### Scenario: Confirming on the spot
- **WHEN** Alice, signed in by Google an hour ago, starts changing her email and confirms with her passkey
- **THEN** she continues with the change without signing out

#### Scenario: Proof expires
- **WHEN** Alice confirmed with her passkey 11 minutes ago
- **THEN** she is asked to confirm again

#### Scenario: Google is not a passkey
- **WHEN** Alice signed in with Google 1 minute ago and has no recent passkey proof
- **THEN** she is asked to confirm with a passkey
