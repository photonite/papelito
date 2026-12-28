## MODIFIED Requirements

### Requirement: Comments only
When a todo has both comments and other activity, its screen SHALL offer two tabs: the comments, and all activity. The comments tab SHALL be the default.

#### Scenario: Only the conversation
- **WHEN** a user opens a todo with comments and status changes
- **THEN** only the comments are listed, and selecting the all activity tab brings the rest back
