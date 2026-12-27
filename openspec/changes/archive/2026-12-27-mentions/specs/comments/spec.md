# Spec Delta

## ADDED Requirements

### Requirement: Mentions in comments
A comment SHALL be able to hold mentions of people and cards, as the `mentions` capability describes, when it is posted or edited. Each mention SHALL count as one character toward the 2000-character limit, and a comment SHALL hold at most 50 mentions. A comment made only of mentions is not empty.

#### Scenario: Only a mention
- **WHEN** Sam posts a comment that is just a mention of Lena
- **THEN** it is saved and shown as Lena's chip

#### Scenario: Mention added by an edit
- **WHEN** Sam edits a comment to add a mention of Mia
- **THEN** the comment is marked as edited, and Mia is notified as a newly mentioned person
