# Spec Delta

## ADDED Requirements

### Requirement: Card details show saves at once
Posting, editing and deleting a comment, adding a subtask or subnote from the comment field, adding, changing and removing a reminder, and deleting a subtask or an attachment SHALL show their result at once, without waiting for the server. New and changed items SHALL be marked as saving until the server confirms them. The rest of the card SHALL stay usable meanwhile.

#### Scenario: Posting a comment
- **WHEN** Lena posts a comment on a card
- **THEN** it shows at once at the end of the conversation, marked as saving, and the comment field is empty and ready for another

#### Scenario: Posting two comments quickly
- **WHEN** Lena posts a comment and, before it is confirmed, posts another
- **THEN** both show at once, in the order she wrote them, and they are saved in that order

#### Scenario: Adding a reminder
- **WHEN** Sam picks a moment for a new reminder
- **THEN** the reminder shows in the panel at once, in the same words as a saved one and marked as saving, and the card's bell counts it

#### Scenario: Deleting an attachment
- **WHEN** Lena confirms removing an attachment
- **THEN** it disappears from the card at once

#### Scenario: Editing a comment
- **WHEN** Lena saves a change to her comment
- **THEN** the comment shows the new text at once, marked as saving, and editing closes

#### Scenario: The server confirms
- **WHEN** a save that showed at once is confirmed
- **THEN** the saving mark goes away and the item stays where it was, without disappearing or jumping in between

### Requirement: A detail save that fails puts things back
When a save shown at once fails, the system SHALL put the card back as the server has it: a removed item returns, a changed one shows its saved version, and a new one is taken away. The person's words SHALL NOT be lost: the text of a failed new or edited comment SHALL go back into its field, and the failure SHALL be said on the item or field it concerns and kept in the Save activity panel with its recovery.

#### Scenario: A comment fails to post
- **WHEN** Lena's comment is shown as saving and the server refuses it
- **THEN** the comment is taken out of the conversation, its text is back in the comment field, and the reason is shown under the field

#### Scenario: A delete fails
- **WHEN** Lena deletes a subtask and the delete fails
- **THEN** the subtask comes back in its place, with the message on it

#### Scenario: A reminder fails
- **WHEN** Sam's new reminder is refused because the card already has the most reminders it may have
- **THEN** the reminder is taken out of the panel and the panel says why

#### Scenario: Unknown outcome
- **WHEN** a save shown at once ends with an unknown outcome
- **THEN** the card is refreshed to what the server has, and the save is in the Save activity panel with Check

### Requirement: Sharing actions wait for the server
Sending, withdrawing and answering invitations, and turning on, replacing or turning off a share link, SHALL keep showing a pending state until the server answers, and SHALL show their result only once it is confirmed.

#### Scenario: Inviting someone
- **WHEN** Lena invites an address to a card
- **THEN** the invite control shows it is inviting, and the person appears as invited only once the server confirms
