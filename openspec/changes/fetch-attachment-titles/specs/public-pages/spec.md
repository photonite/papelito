## MODIFIED Requirements

### Requirement: Privacy policy
The system SHALL serve a privacy policy at `/privacy` without requiring a session. It SHALL state what is stored, what other people on a todo can see, what is loaded from or requested from Google, that attaching a web link causes Papelito's server to fetch that public address's page header (without user credentials) to read its title, and how long data is kept, consistent with how the app behaves.

#### Scenario: Signed out
- **WHEN** a signed-out visitor opens `/privacy`
- **THEN** the policy is shown

#### Scenario: Non-obvious retention
- **WHEN** a reader looks for what happens to deleted text
- **THEN** the policy says that a todo's activity records who did what, keeps earlier titles and descriptions, and is visible to people who join later, that invited addresses are remembered, and that notifications keep a deleted todo's title

#### Scenario: Attached web links
- **WHEN** a reader looks for what happens when they attach a web link
- **THEN** the policy says Papelito stores the address and its title, and that Papelito's server fetches the page header without their credentials to read the title (without copying or storing the file or page)

#### Scenario: Contacts
- **WHEN** a reader looks for what happens to their Google contacts
- **THEN** the policy says contacts are read in the browser only when they ask, and are not sent to or stored by Papelito

#### Scenario: Comments
- **WHEN** a reader looks for what happens to their comments
- **THEN** the policy says comments are visible to everyone on the todo including people who join later, stay after their author leaves, keep their earlier versions when edited, and have all of their text removed when deleted

#### Scenario: Emoji credit
- **WHEN** a reader opens the privacy policy
- **THEN** it credits OpenMoji for the drawn emoji and names the license
