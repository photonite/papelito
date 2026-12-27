# Spec Delta

## MODIFIED Requirements

### Requirement: Install hint on phones
In a phone browser where Papelito is not installed, a signed-in person SHALL see a hint, once per device, saying that Papelito can be put on the home screen. On an iPhone or iPad it SHALL also say that this is how to get notifications there. It SHALL offer Install where the browser lets a page open its install dialog, and a link to the install page otherwise. Once it has been closed, used or timed out, it SHALL NOT be shown again on that device. It SHALL NOT be shown on a computer.

#### Scenario: First visit on Android
- **WHEN** Lena opens her boards in Chrome on her Android phone for the first time
- **THEN** a hint offers to put Papelito on her home screen, and its Install button opens Chrome's install dialog

#### Scenario: On an iPhone
- **WHEN** Sam opens his boards in Safari on his iPhone for the first time
- **THEN** the hint says that putting Papelito on the home screen lets it send him notifications, and links to the install page instead of offering Install

#### Scenario: Shown once
- **WHEN** Lena has closed the hint and opens her boards again on the same phone
- **THEN** no hint is shown

#### Scenario: On a computer
- **WHEN** Sam opens his boards in Chrome on his laptop
- **THEN** no hint is shown
