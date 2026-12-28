## MODIFIED Requirements

### Requirement: The kind switch
The new-card form SHALL show the kind as a switch that names both todo and note and marks the current one. A card's screen SHALL instead offer, in its more-actions menu, one row that converts the card to the other kind, named for that kind.

#### Scenario: Which kind it is
- **WHEN** Lena opens the more-actions menu of a todo she manages
- **THEN** it offers "Convert to note", and no switch

#### Scenario: Converting a note
- **WHEN** Lena chooses "Convert to todo" in a note's more-actions menu
- **THEN** the note becomes an open todo, as changing its kind does
