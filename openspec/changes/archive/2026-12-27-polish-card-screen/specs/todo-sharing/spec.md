## MODIFIED Requirements

### Requirement: Leave a todo
The system SHALL let a member leave a todo after confirming, ending their own access. The confirmation SHALL say that they will stop seeing the todo and getting its updates. Leaving does not block them from joining again later.

#### Scenario: Leave
- **WHEN** a member leaves a todo
- **THEN** it disappears from their list and they can no longer read or change it

#### Scenario: Last member leaves
- **WHEN** the only member of an `accepted` or `in_progress` todo leaves
- **THEN** its status becomes `open`; a `done` todo stays `done`

#### Scenario: Join again
- **WHEN** a person who left accepts the todo's active link
- **THEN** they are a member again

#### Scenario: Owner
- **WHEN** the owner requests to leave their own todo
- **THEN** nothing changes

#### Scenario: Told what leaving does
- **WHEN** Sam chooses to leave a card Lena shared with him
- **THEN** he is asked whether to leave it and told he'll stop seeing it and getting its updates
