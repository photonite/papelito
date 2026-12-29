## MODIFIED Requirements

### Requirement: Landing content
The landing page, shown at the site's root to anyone signed out, SHALL say what Papelito is for: personal boards of sticky notes and todos that can be shared with other people, including the optional use of Google contacts. It SHALL offer signing in through buttons that open the sign-in page, and SHALL link to the install page, except inside the installed app. It SHALL NOT hold the sign-in options itself.

#### Scenario: First visit
- **WHEN** a signed-out visitor opens the app
- **THEN** they see a description of what it does and a button to sign in, without signing in

#### Scenario: Going to sign in
- **WHEN** a visitor presses the sign-in button on the landing page
- **THEN** the sign-in page opens

#### Scenario: Install link
- **WHEN** a signed-out visitor follows the install link on the landing page
- **THEN** the install page opens, without signing in

#### Scenario: Inside the installed app
- **WHEN** someone signed out opens the installed app
- **THEN** the landing page shows no install link

#### Scenario: A sample board
- **WHEN** a visitor reads the landing page
- **THEN** it shows a sample board with cards and people tags drawn by the app's own components, so the picture cannot drift from the real board, and it cannot be interacted with

#### Scenario: Not described as a list
- **WHEN** a visitor reads the landing copy
- **THEN** it describes boards, notes and sharing, and does not describe the app only as a todo list

### Requirement: Visitor controls
The landing page, the sign-in page and the invitation pages SHALL let a visitor who has not signed in choose the language and the color mode without an account, and the landing and invitation pages SHALL let them try the look of the sample board. These choices SHALL use the same language setting and color mode the app uses once signed in.

#### Scenario: Language links
- **WHEN** a visitor presses another language's name on the landing or sign-in page
- **THEN** the page is shown in that language, in its reading direction, and the choice is kept for their next visit

#### Scenario: Color mode
- **WHEN** a visitor picks light or dark on the landing page, the sign-in page or an invitation page
- **THEN** the page switches at once and keeps the choice

#### Scenario: Trying a board's look
- **WHEN** a visitor picks another surface or surface color under the sample board
- **THEN** the sample board is drawn with it, and nothing is saved

## ADDED Requirements

### Requirement: Sign-in page
The sign-in page SHALL show the product's wordmark, the ways to sign in, the privacy note and a link to the landing page, and nothing else that introduces the product. A signed-out visitor following a link that needs an account SHALL be taken to the sign-in page, not the landing page, and returned to that link after signing in.

#### Scenario: Only signing in
- **WHEN** a visitor opens the sign-in page
- **THEN** they see Continue with Google, signing in by email and with a passkey, and the privacy note, without the sample board or the description of the product

#### Scenario: Back to what Papelito is
- **WHEN** a visitor on the sign-in page follows the link to the landing page
- **THEN** the landing page opens

#### Scenario: From a link
- **WHEN** a signed-out visitor opens a todo link from a notification email
- **THEN** the sign-in page opens, and after signing in they land on that todo
