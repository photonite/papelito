## MODIFIED Requirements

### Requirement: Choosing a language
The system SHALL let a signed-in user choose their language on their Account page and SHALL save the choice on their profile, so that it applies on every device. Before a choice is made, the system SHALL use the language of the browser when it is supported, and English otherwise. Changing the language SHALL take effect without signing out.

#### Scenario: Chosen once, used everywhere
- **WHEN** a user chooses Spanish on one device and signs in on another
- **THEN** the app is in Spanish on both

#### Scenario: First visit
- **WHEN** a user whose browser is set to Arabic opens the app and has not chosen a language
- **THEN** the app is in Arabic

#### Scenario: Unsupported browser language
- **WHEN** a user whose browser is set to French opens the app and has not chosen a language
- **THEN** the app is in English

#### Scenario: Rapid language switching
- **WHEN** a signed-in user switches languages (including rapidly between multiple languages)
- **THEN** the cookie and document language update immediately, the page refreshes in the chosen language without flipping the whole layout for Arabic, and the profile saves in order in the background without reverting to the previous saved language

#### Scenario: Language on the Account page
- **WHEN** a signed-in user opens their Account page
- **THEN** a Language part offers a list of English, Español and العربية, each written in itself, with the current one chosen, and the user menu no longer holds the choice
