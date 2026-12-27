# Tasks

## 1. Install state

- [x] 1.1 Add the inline script to `src/app/layout.tsx`, following design decision 1, and `src/lib/install.ts`, with `useInstall()` and `install()`, following decision 2. Add a unit test for the state function covering standalone, a kept event, and neither, plus `install()` calling `prompt()` once and clearing the event. Verify: the test passes.

## 2. Account menu row

- [x] 2.1 Add `InstallGlyph`, and an "Install app" row in `account-menu.tsx` between Import and Sign out, with messages in en, es and ar. Verify: a unit test renders the row as a button for `prompt`, as a link to `/install` for `manual`, and renders nothing for `installed`.

## 3. Install page

- [x] 3.1 Add `src/app/install/page.tsx`, following design decision 5, with the client `InstallButton` and the en, es and ar messages. Verify: a signed-out request to `/install` on a production build returns 200 with the three sections and the footer, and a browser check shows the page in Spanish when the locale cookie is `es`.

## 4. Phone hint

- [x] 4.1 Add the optional `action` label to `Toast`, then add `InstallHint` in `(app)/layout.tsx`, following design decision 4. Verify: `toast.test.tsx` covers the custom label, and a unit test of the show rule covers phone versus computer, installed, and already seen.
- [x] 4.2 Verify in the running app at phone size with touch emulation: the hint appears once, closing it writes `install-hint`, and after a reload it is not shown. At desktop width, no hint is shown.

## 5. Check the whole

- [ ] 5.1 On your Android phone: the menu row opens Chrome's install dialog, the hint appears once, `/install` shows the Install button, and none of them appear in the installed app. Run the full test suite before committing.
