## MODIFIED Requirements

### Requirement: Invite privacy
The system MUST NOT reveal anything about the todo behind an invite-mode URL until a user with the invited, verified email address is signed in.

#### Scenario: Signed-out visitor opens an invite
- **WHEN** a signed-out visitor opens an invite-mode URL
- **THEN** they see only that they have been invited and a prompt to sign in with Google or by email

#### Scenario: Wrong account
- **WHEN** a signed-in user whose verified email differs from the invited address opens the URL
- **THEN** they cannot accept, see the invited address masked (such as `s***@work.com`), and are offered a way to switch account

#### Scenario: Invited account
- **WHEN** a user with the invited, verified address opens the URL signed in
- **THEN** they see the title, the sender's name, the description and due date if set, and buttons to accept or reject

#### Scenario: Invited person without a Google account
- **WHEN** `sam@work.com` is invited, has no Google account, and signs in by email with `sam@work.com` from the invite URL
- **THEN** after giving his name he is back on the invite URL and can accept it

### Requirement: Invite link preview
The system SHALL show anyone opening an active link the todo's title and the owner's name, and SHALL also show the description and due date once they are signed in. It MUST NOT reveal the description or due date to a signed-out visitor, or the activity, other members or the owner's email address to anyone before they join.

#### Scenario: Signed-out visitor
- **WHEN** a signed-out visitor opens an active link
- **THEN** they see the title, the owner's name and a prompt to sign in with Google or by email

#### Scenario: Signed-in user
- **WHEN** a signed-in user who is not involved in the todo opens an active link
- **THEN** they see the title, the owner's name, the description and due date if set, and buttons to accept or reject

#### Scenario: Link others have used
- **WHEN** a signed-in user who is not involved opens a link that other people have already joined through
- **THEN** they can still accept, and are not shown who the members are

#### Scenario: Dead link
- **WHEN** anyone opens a URL that does not exist, was turned off or was replaced
- **THEN** they see the same "no longer available" response
