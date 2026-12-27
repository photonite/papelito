# Spec Delta

## MODIFIED Requirements

### Requirement: Landing content
The sign-in page SHALL say what Papelito does, including sharing todos with other people and the optional use of Google contacts, alongside the sign-in button. Below the sign-in button it SHALL link to the install page, except inside the installed app.

#### Scenario: First visit
- **WHEN** a signed-out visitor opens the app
- **THEN** they see a description of what it does and the Continue with Google button, without signing in

#### Scenario: Install link
- **WHEN** a signed-out visitor follows the install link on the sign-in page
- **THEN** the install page opens, without signing in

#### Scenario: Inside the installed app
- **WHEN** someone signed out opens the installed app
- **THEN** the sign-in page shows no install link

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
