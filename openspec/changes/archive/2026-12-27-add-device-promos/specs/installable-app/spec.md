# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Earlier install hint counts as one dismissal
A device that showed the install hint under the earlier once-per-device rule SHALL count it as one dismissal of the install promo, with no snooze left to run.

#### Scenario: Seen before this rule
- **WHEN** Lena's phone showed the old hint before this rule, and she opens her boards there
- **THEN** the hint is shown again, and it is retired after two more dismissals
