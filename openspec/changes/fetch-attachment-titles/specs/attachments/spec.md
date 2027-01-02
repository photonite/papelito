## MODIFIED Requirements

### Requirement: Attach a link
The system SHALL let anyone who is on a todo or subtask attach an `http` or `https` address to it, up to 20 attachments per todo, without asking for a custom name. When saved, the attachment SHALL start with the address's host as its name, and a backend worker SHALL fetch the web page's title asynchronously and update its stored name. Other schemes MUST be refused, through the UI or directly.

#### Scenario: Pasting a web address
- **WHEN** Sam attaches `https://example.com/floor-plan`
- **THEN** the attachment saves immediately as "example.com" and updates automatically to the page's title once fetched

#### Scenario: Unsafe address
- **WHEN** anyone tries to attach `javascript:alert(1)`
- **THEN** nothing is attached and they are told to enter a web address

#### Scenario: Not on the todo
- **WHEN** a user who is not on a todo requests to attach something to it
- **THEN** nothing is attached

#### Scenario: Too many
- **WHEN** a todo has 20 attachments and someone adds another
- **THEN** nothing is attached and they are told the limit

## ADDED Requirements

### Requirement: Automatic page title fetching
When a non-Drive link is attached, the system SHALL save the attachment first and fetch its page title in a backend worker—triggered immediately after the save and backed up by the periodic worker tick. If a usable plain-text title is found on a public HTML `2xx` response, the worker SHALL update the attachment's stored name (capped at 200 characters) and deliver the updated name to open clients silently, with no additional notification. If the page cannot be fetched, times out, is not HTML, returns a non-`2xx` status, or has no title, the attachment SHALL keep the address's host. Google Drive attachments picked through the Drive picker SHALL keep their Drive file names and MUST NOT be fetched. Existing non-Drive attachments SHALL be queued for the worker to fetch and update their names. Outbound fetches MUST allow only public `http` and `https` addresses (blocking local and private network addresses before and after redirects), MUST NOT send user cookies or credentials, and MUST enforce short time and response-size limits.

#### Scenario: Title fetched and shown silently
- **WHEN** Sam attaches `https://example.com/guide` whose page title is "Packing guide" while Lena has the card open
- **THEN** the attachment first appears as "example.com", then silently updates to "Packing guide" for both Sam and Lena without creating a new notification

#### Scenario: Page unavailable or not HTML
- **WHEN** Sam attaches a link to a PDF or a page that times out or returns 404
- **THEN** the attachment remains saved and stays named after the address's host

#### Scenario: Private or local address
- **WHEN** someone attaches `http://127.0.0.1/secret` or a link that redirects to a private network address
- **THEN** the worker refuses to fetch it and the attachment keeps the address's host

#### Scenario: Google Drive pick keeps its name
- **WHEN** Sam picks "Budget 2027" from Google Drive
- **THEN** the attachment is stored as "Budget 2027" and the worker does not fetch or overwrite its name

#### Scenario: Attachment removed while fetching
- **WHEN** Sam removes an attachment before the worker finishes fetching its title
- **THEN** the worker discards the fetched title and leaves no trace of it in the card or its activity

#### Scenario: Existing attachments backfilled
- **WHEN** the upgrade runs on a database that already holds pasted web links and Google Drive attachments
- **THEN** the worker gradually fetches and updates titles for the pasted web links while leaving the Google Drive attachment names untouched
