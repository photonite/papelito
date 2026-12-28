## ADDED Requirements

### Requirement: The card's more-actions menu
A card's screen SHALL keep only its style control and a more-actions control on its toolbar. The more-actions control SHALL open a menu holding, for those who may use them: putting the card on boards, converting it to the other kind, Send, Export, and Delete or Leave, each a row with its icon and name. A row SHALL open its own panel or confirmation where it has one, closing the menu first.

#### Scenario: The toolbar of a card
- **WHEN** the owner opens a card's screen
- **THEN** the toolbar shows the style control and the more-actions control, and no board, kind, send, export or delete control

#### Scenario: Deleting from the menu
- **WHEN** the owner chooses Delete in the more-actions menu
- **THEN** the menu closes and the card's screen asks to confirm the delete, as before

#### Scenario: A member who is not the owner
- **WHEN** a member opens the more-actions menu of a card they may not delete or change the kind of
- **THEN** it holds Leave, Send and Export, and no Convert row or Delete

#### Scenario: By keyboard
- **WHEN** a person uses only the keyboard
- **THEN** they can open the menu, move through its rows and open each one's panel
