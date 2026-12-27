# Proposal

## Why

Papelito installs and runs well as an app on Android, and that has now been checked on a phone. But installing is hidden in the browser's menu, and on an iPhone it is a two-step Share menu trick nobody finds. People need to be shown that the app exists, and need a link they can send to someone else.

## What Changes

- **BREAKING** to the `installable-app` spec: Papelito now offers its own install controls. Where the browser supports it, they open the browser's install dialog, and they are never shown inside the installed app.
- The account menu gets an "Install app" row. Where the browser can install directly (Chrome and Edge, Android and desktop), the row opens the browser's install dialog. Everywhere else it opens the install page.
- A hint shown once on phones: a paper toast in a phone browser where Papelito is not installed. It offers Install where the browser can install directly, and otherwise a link to the install page. Once it has been closed or has timed out, it does not come back on that device.
- A public install page at `/install` that anyone can open and share, with no sign-in needed. It explains how to install on Android, iPhone and iPad, and a computer, offers the Install button where the browser supports it, and says so when it is opened in the installed app. It has the site footer.
- The iPhone steps live on the install page rather than in the toast, so there is one place that explains them and the toast stays short.
- Chrome's automatic install mini-infobar on Android is suppressed, so it doesn't compete with the hint.

## Capabilities

### New Capabilities
<!-- None. -->

### Modified Capabilities
- `installable-app`: "Installable" now allows Papelito's own install controls. Three requirements are added: install from the menu, the hint shown once on phones, and the install page.
- `appearance`: "Profile menu" lists the Install app row.
- `public-pages`: "Footer" also covers the install page.

## Impact

- `src/app/layout.tsx`: a small inline script that keeps the browser's install event before the page loads.
- A new client module for the install state: whether the browser can install, whether the app is installed, and opening the dialog.
- `src/components/account/account-menu.tsx` gets the new row. A new hint toast is mounted in `src/app/(app)/layout.tsx`. `src/components/ui/toast.tsx` gets an optional label for its action button.
- A new `src/app/install/page.tsx`, with messages in en, es and ar, and a new install glyph.
- No database or server changes.
