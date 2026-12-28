# installable-app Specification

## Purpose

Lets people install Papelito to their device's home screen and use it there as a standalone app, with its own name, icon and colors, without leaving that app to sign in.

## Requirements

### Requirement: Installable
Every page SHALL let a browser that supports installing web apps, including Chrome on Android, offer to install Papelito. Papelito's own install controls, the menu row, the phone hint and the install page, SHALL open the browser's own install dialog wherever the browser allows a page to open it. None of them SHALL be shown inside the installed app.

#### Scenario: Installing from Chrome on Android
- **WHEN** Lena opens Papelito in Chrome on her Android phone and chooses "Add to home screen" or "Install app" from the browser menu
- **THEN** Papelito is installed and a Papelito icon appears on her home screen

#### Scenario: No prompt of our own
- **WHEN** Sam opens the installed app
- **THEN** no Papelito-made install row, hint or button is shown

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
In a phone browser where Papelito is not installed, a signed-in person SHALL see a hint shortly after a page loads, saying that Papelito can be put on the home screen. On an iPhone or iPad it SHALL also say that this is how to get notifications there. It SHALL offer Install where the browser lets a page open its install dialog, and a link to the install page otherwise. It SHALL follow `device-promos` as the install promo. It SHALL NOT be shown on a computer.

#### Scenario: First visit on Android
- **WHEN** Lena opens her boards in Chrome on her Android phone for the first time
- **THEN** a hint offers to put Papelito on her home screen, and its Install button opens Chrome's install dialog

#### Scenario: On an iPhone
- **WHEN** Sam opens his boards in Safari on his iPhone for the first time
- **THEN** the hint says that putting Papelito on the home screen lets it send him notifications, and links to the install page instead of offering Install

#### Scenario: Shown once
- **WHEN** Lena has closed the hint and opens her boards again on the same phone a week later
- **THEN** no hint is shown

#### Scenario: Offered again after the snooze
- **WHEN** Lena closed the hint once, 15 days ago, and opens her boards on the same phone
- **THEN** the hint is shown again

#### Scenario: Retired after three dismissals
- **WHEN** Lena has closed the hint three times on the same phone
- **THEN** that phone never shows the hint again

#### Scenario: Retired once used
- **WHEN** Sam taps Install on the hint, or follows its link to the install page
- **THEN** that phone never shows the hint again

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

### Requirement: Earlier install hint counts as one dismissal
A device that showed the install hint under the earlier once-per-device rule SHALL count it as one dismissal of the install promo, with no snooze left to run.

#### Scenario: Seen before this rule
- **WHEN** Lena's phone showed the old hint before this rule, and she opens her boards there
- **THEN** the hint is shown again, and it is retired after two more dismissals

### Requirement: Email sign-in stays in the app
A person who asks for a sign-in email from the installed app SHALL be able to finish signing in inside the installed app by entering the code. Following the email's link SHALL sign them in wherever the link opens.

#### Scenario: Code in the installed app
- **WHEN** Lena, in the installed app on her iPhone, asks for a sign-in email and types its code
- **THEN** she is signed in inside the installed app, on the page she was going to

#### Scenario: Link opens the browser
- **WHEN** Lena instead taps the email's link and it opens in Safari
- **THEN** she is signed in in Safari, and the installed app still shows the code screen where she can enter the code
