## MODIFIED Requirements

### Requirement: Activity event icons and names
The system SHALL show an activity-type icon at the start of each activity event. A person's picture SHALL appear only immediately beside that person's displayed name, not in place of the event icon or detached from their name.

#### Scenario: An identifiable actor
- **WHEN** an activity event names a person
- **THEN** its leading icon indicates the event type and any image of that person is adjacent to their name

#### Scenario: An identifiable invitee
- **WHEN** an owner sees an invitee's name in an activity entry
- **THEN** any image of the invitee is adjacent to that name rather than at the end of the entry

#### Scenario: Name is not displayed
- **WHEN** an entry does not display a person's name
- **THEN** it does not display that person's image

#### Scenario: Localized word order
- **WHEN** an activity entry is shown in a right-to-left or differently ordered language
- **THEN** each image remains next to its associated name and the event icon remains distinct
