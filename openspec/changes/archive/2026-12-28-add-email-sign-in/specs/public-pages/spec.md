## MODIFIED Requirements

### Requirement: Landing content
The sign-in page SHALL say what Papelito is for: personal boards of sticky notes and todos that can be shared with other people, including the optional use of Google contacts, alongside the sign-in options. Below the sign-in options it SHALL link to the install page, except inside the installed app.

#### Scenario: First visit
- **WHEN** a signed-out visitor opens the app
- **THEN** they see a description of what it does, the Continue with Google button and a way to sign in by email, without signing in

#### Scenario: Install link
- **WHEN** a signed-out visitor follows the install link on the sign-in page
- **THEN** the install page opens, without signing in

#### Scenario: Inside the installed app
- **WHEN** someone signed out opens the installed app
- **THEN** the sign-in page shows no install link

#### Scenario: A sample board
- **WHEN** a visitor reads the sign-in page
- **THEN** it shows a sample board with cards and people tags drawn by the app's own components, so the picture cannot drift from the real board, and it cannot be interacted with

#### Scenario: Not described as a list
- **WHEN** a visitor reads the landing copy
- **THEN** it describes boards, notes and sharing, and does not describe the app only as a todo list
