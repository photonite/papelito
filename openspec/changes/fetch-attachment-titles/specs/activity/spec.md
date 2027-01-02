## MODIFIED Requirements

### Requirement: Attachments are recorded
The system SHALL record in a todo's activity who attached and who removed an attachment. An attach entry SHALL show the attachment's name while the attachment exists, and SHALL update to the fetched page title if the background worker resolves one while the attachment still exists, without adding a second activity entry. Once the attachment is removed, its name MUST NOT remain in the activity or be written back by an in-flight title fetch.

#### Scenario: Attached
- **WHEN** Sam attaches "Budget 2027"
- **THEN** the activity says Sam attached "Budget 2027"

#### Scenario: Title resolved after attach
- **WHEN** Sam attaches `https://example.com/guide` and the background worker resolves its title to "Packing guide"
- **THEN** the existing attach activity entry updates to say Sam attached "Packing guide", and no second attach entry is added

#### Scenario: Removed
- **WHEN** Lena removes it
- **THEN** the activity says Sam attached a file and Lena removed an attachment, and its earlier name appears in neither

#### Scenario: Removed before title resolves
- **WHEN** Lena removes an attachment while its page title is still being fetched
- **THEN** when the fetch finishes, the scrubbed attach activity entry stays without a name
