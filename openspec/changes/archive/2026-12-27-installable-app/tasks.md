# Tasks

## 1. Icons

- [x] 1.1 Add `scripts/app-icons.mjs`. It renders `src/app/icon.svg` with Playwright's Chromium into `public/icons/icon-192.png` and `icon-512.png` (the mark as it is, transparent background), and into `icon-maskable-512.png` (a full-bleed `#ece6d8` square with the mark centred inside the 80% safe-zone circle). Verify: run it, then check that `sips -g pixelWidth -g pixelHeight public/icons/*.png` reports 192 and 512, and that the maskable icon shows the whole mark under a circle and a squircle mask in the Chrome DevTools manifest preview or at maskable.app.

## 2. Manifest and theme color

- [x] 2.1 Add `src/app/manifest.ts`, following design decision 1: `name`/`short_name` from `APP_NAME`, `id`/`start_url`/`scope` set to `/`, `display: "standalone"`, `#ece6d8` colours, and the three icons with their `purpose`. Add a unit test that checks these fields and that each icon file exists in `public/`. Verify: the test passes.
- [x] 2.2 Export `viewport` from `src/app/layout.tsx`, with `themeColor` set to `#ece6d8` for light and `#1c1b19` for dark, each with a one-line comment pointing to `--page` in `theme.css`. Verify: after `next build`, the `/login` HTML has two `<meta name="theme-color" media=...>` tags and a `<link rel="manifest" href="/manifest.webmanifest">`, and `/manifest.webmanifest` returns the JSON without a redirect when signed out.
- [x] 2.3 Verify installability on desktop Chrome against the production build: the DevTools Application > Manifest panel shows no install errors, and the browser offers "Install Papelito".

## 3. On a real Android phone

- [ ] 3.1 Against a deployed HTTPS build, install from Chrome's menu on an Android phone. Verify: the home-screen icon shows the whole mark inside the launcher's shape, the app opens at `/` with no address bar, and opening a card, a board and the notifications stays in the app window.
- [ ] 3.2 Sign out in the installed app and sign in with Google. Then, while signed out, open a share link in the installed app and sign in. Verify: both times you end up back in the app window, signed in, on your boards and on the shared card. If either lands in a browser tab, stop and update the design before changing any code.
- [ ] 3.3 Switch the phone between light and dark, and set the in-app mode to differ from it. Verify: the status and title bar follow the phone's setting, as the spec says. Run the full test suite before committing.

## Workflow follow-up

- Archive the change once it has shipped and been checked on the phone.
- Start the push notifications change (rung B) from here.
