## MODIFIED Requirements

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
