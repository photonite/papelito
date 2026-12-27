# Spec Delta

## ADDED Requirements

### Requirement: Mentions in the description
A todo's description SHALL be able to hold mentions of people and cards, as the `mentions` capability describes. Each mention SHALL count as one character toward the 2000-character limit, and a description SHALL hold at most 50 mentions.

#### Scenario: Long description with mentions
- **WHEN** a member saves a 1990-character description that includes 5 mentions
- **THEN** it is saved

#### Scenario: Too many mentions
- **WHEN** a member saves a description with 51 mentions
- **THEN** it is refused with a message saying there are too many mentions
