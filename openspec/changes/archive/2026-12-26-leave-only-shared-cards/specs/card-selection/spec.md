# Spec Delta

## MODIFIED Requirements

### Requirement: Delete or leave selected cards
Delete/Leave SHALL delete each selected card the person owns, SHALL leave each selected card shared with them directly that they do not own, and SHALL skip a card they see only through the shared board, which is not theirs to remove, following the rules for deleting and leaving a single card from the board. Deleted cards SHALL leave the board at once, and the deletions SHALL be carried out only when the undo window ends or the person leaves the page.

#### Scenario: Mixed ownership
- **WHEN** a person deletes a selection of three cards they own and two cards shared with them
- **THEN** the three are deleted and the person leaves the two

#### Scenario: Seen only through the board
- **WHEN** a person on a shared board deletes a selection of one card they own and one card of another member's that was not shared with them
- **THEN** the confirmation warns that one card is not theirs to remove, their own card is deleted, and the other card stays as it was
