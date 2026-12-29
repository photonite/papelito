# public-pages Specification

## Purpose

Tells someone who has not signed in what Papelito is and what it does with their data, which visitors need to decide whether to sign in and Google requires for app verification.

## Requirements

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

### Requirement: Privacy policy
The system SHALL serve a privacy policy at `/privacy` without requiring a session. It SHALL state what is stored, what other people on a todo can see, what is loaded from or requested from Google, and how long data is kept, consistent with how the app behaves.

#### Scenario: Signed out
- **WHEN** a signed-out visitor opens `/privacy`
- **THEN** the policy is shown

#### Scenario: Non-obvious retention
- **WHEN** a reader looks for what happens to deleted text
- **THEN** the policy says that a todo's activity records who did what, keeps earlier titles and descriptions, and is visible to people who join later, that invited addresses are remembered, and that notifications keep a deleted todo's title

#### Scenario: Contacts
- **WHEN** a reader looks for what happens to their Google contacts
- **THEN** the policy says contacts are read in the browser only when they ask, and are not sent to or stored by Papelito

#### Scenario: Comments
- **WHEN** a reader looks for what happens to their comments
- **THEN** the policy says comments are visible to everyone on the todo including people who join later, stay after their author leaves, keep their earlier versions when edited, and have all of their text removed when deleted

#### Scenario: Emoji credit
- **WHEN** a reader opens the privacy policy
- **THEN** it credits OpenMoji for the drawn emoji and names the license

### Requirement: Footer
The sign-in page, the privacy page, the install page and the board SHALL have a footer linking to the privacy policy and, except inside the installed app, to the install page. It SHALL be at the bottom of the screen when the content is shorter than the screen and after the content otherwise.

#### Scenario: From the board
- **WHEN** a signed-in user follows the footer's privacy link
- **THEN** the privacy policy opens

#### Scenario: Short page
- **WHEN** a user with one todo opens their board on a tall screen
- **THEN** the footer is at the bottom of the screen

#### Scenario: Install page
- **WHEN** a visitor opens `/install`
- **THEN** the footer with the privacy link is at the bottom of the page

#### Scenario: Install link
- **WHEN** a visitor follows the footer's install link in a browser
- **THEN** the install page opens

#### Scenario: Inside the installed app
- **WHEN** a user opens their board in the installed app
- **THEN** the footer shows the privacy link and no install link

### Requirement: Site icon
The system SHALL provide its own icon, a sticky note without a checkmark, for browser tabs and for home-screen shortcuts.

#### Scenario: Browser tab
- **WHEN** a visitor opens any page
- **THEN** the tab shows the Papelito icon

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

### Requirement: Invitation pages show what is known
An invitation page SHALL, once the visitor is signed in as someone the invitation lets in, say who shared and what: for a todo, who sent it and its title, description and due date; for a board, the board's name, its color and the owner's name and photo (an invitation does not record who sent it). Before that, for a visitor who is signed out or on the wrong account, it SHALL show nothing about the todo or the board.

#### Scenario: Todo invitation
- **WHEN** a signed-in visitor opens a valid todo invitation
- **THEN** the page names who sent it and shows the todo, then the description of the app

#### Scenario: Board invitation, allowed
- **WHEN** a signed-in visitor who may join opens a board invitation or link
- **THEN** the page says the owner shared a board with them, shows the board's name on a note in its color, and offers to join

#### Scenario: Board invitation, not yet allowed
- **WHEN** a signed-out visitor, or someone on the wrong account, opens a board invitation
- **THEN** the page shows no name of a board or of a person, only that it is an invitation and the description of the app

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
