# installable-app Specification

## Purpose

Lets people install Papelito to their device's home screen and use it there as a standalone app, with its own name, icon and colors, without leaving that app to sign in.

## Requirements

### Requirement: Installable
Every page SHALL let a browser that supports installing web apps, including Chrome on Android, offer to install Papelito. Papelito SHALL NOT show an install button, banner or prompt of its own. Installing uses only the browser's prompt and menu.

#### Scenario: Installing from Chrome on Android
- **WHEN** Lena opens Papelito in Chrome on her Android phone and chooses "Add to home screen" or "Install app" from the browser menu
- **THEN** Papelito is installed and a Papelito icon appears on her home screen

#### Scenario: No prompt of our own
- **WHEN** Sam visits Papelito in a browser where it is not installed
- **THEN** no Papelito-made install button, banner or dialog is shown

### Requirement: Standalone app window
The installed app SHALL be named "Papelito", SHALL open at the site root and SHALL show its pages without the browser's address bar or toolbar. Every Papelito page SHALL open inside the installed app.

#### Scenario: Opening the installed app
- **WHEN** Lena taps the Papelito icon on her home screen
- **THEN** Papelito opens at its start page in its own window, with no address bar, and the system lists it as "Papelito"

#### Scenario: Following a link inside the app
- **WHEN** Lena, in the installed app, opens a card, a board or her notifications
- **THEN** the page opens in the same app window

### Requirement: App icon
The installed app's icon SHALL be the Papelito note mark. Where the device crops icons into a circle, a squircle or another shape, the whole mark SHALL stay visible inside the crop, on a background that fills the shape.

#### Scenario: Icon on a phone with round icons
- **WHEN** Papelito is installed on an Android phone whose launcher shows round icons
- **THEN** the icon shows the whole note mark inside the circle, with no part of the mark cut off and no transparent corners

### Requirement: Window colors follow the device's color scheme
The browser toolbar, and the installed app's title and status bar where the device colors them, SHALL use Papelito's light page color when the device is set to light and its dark page color when the device is set to dark. The splash screen shown while the installed app starts SHALL use the light page color. A color mode chosen inside Papelito does not change these colors.

#### Scenario: Device in dark mode
- **WHEN** Sam's phone is set to dark and he opens the installed app
- **THEN** the status and title bar take Papelito's dark page color

#### Scenario: App mode differs from device
- **WHEN** Sam's phone is set to light and he chose Dark inside Papelito
- **THEN** the pages are dark, and the status and title bar keep the light page color

### Requirement: Sign-in stays in the app
A person who signs in with Google from the installed app SHALL land back in the installed app, signed in, on the page they would have reached in the browser. They SHALL NOT be left in a browser tab.

#### Scenario: Signing in from the installed app
- **WHEN** Lena opens the installed app while signed out and signs in with Google
- **THEN** after choosing her Google account she is back in the installed app window, signed in, on her boards

#### Scenario: Signing in from a share link
- **WHEN** Sam opens a share link in the installed app while signed out and signs in with Google
- **THEN** he is back in the installed app, on the shared card
