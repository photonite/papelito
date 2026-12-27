# Spec Delta

## MODIFIED Requirements

### Requirement: Installable
Every page SHALL let a browser that supports installing web apps, including Chrome on Android, offer to install Papelito. Papelito's own install controls, the menu row, the phone hint and the install page, SHALL open the browser's own install dialog wherever the browser allows a page to open it. None of them SHALL be shown inside the installed app.

#### Scenario: Installing from Chrome on Android
- **WHEN** Lena opens Papelito in Chrome on her Android phone and chooses "Add to home screen" or "Install app" from the browser menu
- **THEN** Papelito is installed and a Papelito icon appears on her home screen

#### Scenario: No prompt of our own
- **WHEN** Sam opens the installed app
- **THEN** no Papelito-made install row, hint or button is shown

## ADDED Requirements

### Requirement: Install from the account menu
Outside the installed app, the account menu SHALL offer "Install app". Where the browser lets a page open its install dialog, choosing it SHALL open that dialog. Otherwise it SHALL open the install page.

#### Scenario: Chrome can install
- **WHEN** Lena, in Chrome on her computer, opens the account menu and chooses "Install app"
- **THEN** Chrome's install dialog for Papelito opens, and accepting it installs the app

#### Scenario: Browser cannot install from a page
- **WHEN** Sam, in Safari on his iPhone, opens the account menu and chooses "Install app"
- **THEN** the install page opens

#### Scenario: Already installed
- **WHEN** Lena opens the account menu in the installed app
- **THEN** there is no "Install app" row

### Requirement: Install hint on phones
In a phone browser where Papelito is not installed, a signed-in person SHALL see a hint, once per device, saying that Papelito can be put on the home screen. It SHALL offer Install where the browser lets a page open its install dialog, and a link to the install page otherwise. Once it has been closed, used or timed out, it SHALL NOT be shown again on that device. It SHALL NOT be shown on a computer.

#### Scenario: First visit on Android
- **WHEN** Lena opens her boards in Chrome on her Android phone for the first time
- **THEN** a hint offers to put Papelito on her home screen, and its Install button opens Chrome's install dialog

#### Scenario: On an iPhone
- **WHEN** Sam opens his boards in Safari on his iPhone for the first time
- **THEN** the hint links to the install page instead of offering Install

#### Scenario: Shown once
- **WHEN** Lena has closed the hint and opens her boards again on the same phone
- **THEN** no hint is shown

#### Scenario: On a computer
- **WHEN** Sam opens his boards in Chrome on his laptop
- **THEN** no hint is shown

### Requirement: Install page
The system SHALL serve an install page at `/install`, without requiring a session. It SHALL say how to install Papelito on Android, on an iPhone or iPad, and on a computer. It SHALL offer an Install button where the browser lets a page open its install dialog, and SHALL say that Papelito is installed when it is opened in the installed app. It SHALL be in the visitor's language.

#### Scenario: Shared link, signed out
- **WHEN** Lena sends Sam the `/install` link and he opens it on his iPhone without being signed in
- **THEN** he sees the steps for each kind of device, including tapping Share and then Add to Home Screen on an iPhone, and no Install button

#### Scenario: Install button where it works
- **WHEN** a visitor opens `/install` in Chrome on Android, where Papelito is not installed
- **THEN** an Install button is shown, and it opens Chrome's install dialog

#### Scenario: Opened in the installed app
- **WHEN** Lena opens `/install` inside the installed app
- **THEN** the page says Papelito is already installed, and shows no Install button
