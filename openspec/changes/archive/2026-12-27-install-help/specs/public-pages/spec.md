# Spec Delta

## MODIFIED Requirements

### Requirement: Footer
The sign-in page, the privacy page, the install page and the board SHALL have a footer linking to the privacy policy, at the bottom of the screen when the content is shorter than the screen and after the content otherwise.

#### Scenario: From the board
- **WHEN** a signed-in user follows the footer's privacy link
- **THEN** the privacy policy opens

#### Scenario: Short page
- **WHEN** a user with one todo opens their board on a tall screen
- **THEN** the footer is at the bottom of the screen

#### Scenario: Install page
- **WHEN** a visitor opens `/install`
- **THEN** the footer with the privacy link is at the bottom of the page
