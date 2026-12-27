# Spec Delta

## MODIFIED Requirements

### Requirement: Profile menu
The profile menu SHALL show the user's photo, name and email address, a choice between System, Light and Dark as icons, "Install app" outside the installed app as the `installable-app` capability defines, and a way to sign out. It SHALL open as a sheet from the bottom on a small screen and next to its control otherwise.

#### Scenario: Choosing a mode
- **WHEN** a user opens the menu and selects the moon
- **THEN** the app turns dark, and the moon is shown and announced as the selected mode

#### Scenario: On a phone
- **WHEN** a user opens the menu at 375 pixels wide
- **THEN** it opens from the bottom of the screen and Escape or a tap outside closes it
