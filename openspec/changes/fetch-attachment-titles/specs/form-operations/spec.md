## MODIFIED Requirements

### Requirement: Card details show saves at once
Posting, editing and deleting a comment, adding a subtask or subnote from the comment field, adding, changing and removing a reminder, and adding or deleting an attachment SHALL show their result at once, without waiting for the server. New and changed items SHALL be marked as saving until the server confirms them. The rest of the card SHALL stay usable meanwhile. For a pasted link attachment, the card SHALL show the address's host at once while saving and, once confirmed, silently swap in the fetched page title when the backend worker delivers it.

#### Scenario: Posting a comment
- **WHEN** Lena posts a comment on a card
- **THEN** it shows at once at the end of the conversation, marked as saving, and the comment field is empty and ready for another

#### Scenario: Posting two comments quickly
- **WHEN** Lena posts a comment and, before it is confirmed, posts another
- **THEN** both show at once, in the order she wrote them, and they are saved in that order

#### Scenario: Adding a reminder
- **WHEN** Sam picks a moment for a new reminder
- **THEN** the reminder shows in the panel at once, in the same words as a saved one and marked as saving, and the card's bell counts it

#### Scenario: Adding a link attachment
- **WHEN** Lena pastes `https://example.com/guide` and submits it
- **THEN** "example.com" appears in the attachments list at once, marked as saving, the attach box stays usable, and once the server confirms and the worker resolves the page title, the label silently swaps to that title

#### Scenario: Deleting an attachment
- **WHEN** Lena confirms removing an attachment
- **THEN** it disappears from the card at once

#### Scenario: Editing a comment
- **WHEN** Lena saves a change to her comment
- **THEN** the comment shows the new text at once, marked as saving, and editing closes

#### Scenario: The server confirms
- **WHEN** a save that showed at once is confirmed
- **THEN** the saving mark goes away and the item stays where it was, without disappearing or jumping in between
