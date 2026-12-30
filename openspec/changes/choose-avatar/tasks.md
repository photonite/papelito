# Tasks

## 1. Database

- [x] 1.1 Add a migration: `private.avatar_from` reads `papelito_avatar` first (`<animal>:<color>` → `origami:<animal>:<color>`; `photo` → the Google photo or the id's animal), and the `profiles.avatar_url` check also accepts `origami:<animal>:<color>` (design.md Decision 1). Verify with a database test: an animal choice, a photo choice with and without a photo, no choice as today, a malformed value refused, and the choice kept when Google's `avatar_url` and the email change.

## 2. Animals and choices

- [x] 2.1 Add `src/lib/avatars.ts` with the animals and colors, a check for a choice, the stored-value-to-picture mapping, and `origami:<n>` to animal and color through a copy of the library's `hash` and `pick` (design.md Decision 2). Verify with a unit test that the copy matches `avatar(n)` for all 256 seeds, and that unknown animals, unknown colors and other forms are refused.
- [x] 2.2 Serve `/avatars/<animal>.<color>.svg` for all 774 combinations, built ahead of time beside the numbered ones (design.md Decision 3). Verify with a route test that a known file is an SVG with the same headers and an unknown one is a 404, and that `next build` lists the new files.
- [x] 2.3 Make `Avatar` show `origami:<animal>:<color>`, falling back to the numbered animal if the file fails to load. Verify in `src/components/ui/avatar.test.tsx`.
- [x] 2.4 Add the 86 animal names under `animals.<key>`, and the picker's text, to `messages/{en,es,ar}.json`. Verify with the i18n tests that every key exists in all three languages and every library animal has a name.

## 3. Picker

- [x] 3.1 Build the shared picker: the photo choice only when the account has a Google photo, a row of 9 colors, and a grid of the 86 animals in the chosen color, each a named button with `aria-pressed` (design.md Decision 4). Verify with a component test that the current choice is pressed, that there is no photo choice without a photo, and that each button's name is the animal's name in the page's language.

## 4. Account page

- [x] 4.1 Add a Picture part to the Account page with the picker and a `saveAvatar` server action that checks the choice and writes `papelito_avatar`. Verify with an action test (an invalid choice is refused and nothing is written) and on the local stack (others see the new avatar after a reload).
- [x] 4.2 Waiting state: a choice shows at once in the page's avatar and the picker, marked as saving; the save runs in a tracked transition, then a tracked refresh; a failed save puts the previous avatar back with a message (design.md Decision 5). Check in the browser with the reload slowed down, and with a save forced to fail.

## 5. Welcome screen

- [x] 5.1 Make the welcome step depend on `papelito_name` alone, in `src/lib/user-name.ts`, the proxy and the welcome page (design.md Decision 6). Verify with the `user-name` and proxy tests that a Google account with only `full_name` is sent to the welcome screen once, and not after saving.
- [x] 5.2 Fill in Google's name on the welcome screen, show the current avatar with a Change button that opens the picker, and save a changed avatar with the name in one update. Verify with `src/app/welcome/actions.test.ts` that an untouched avatar records no choice, and on the local stack that a Google account keeps its photo when it saves without changing it.
- [x] 5.3 Waiting state: Continue runs in a tracked transition, so a slow save shows the loading note. Check in the browser with the save slowed down.

## 6. Tests and checks

- [x] 6.1 Switch the e2e helpers and specs that create accounts with `full_name` to `papelito_name`. Verify that no e2e test lands on the welcome screen unexpectedly.
- [x] 6.2 Add e2e tests: choosing an animal and color on the Account page shows for another account; a Google-style account sees the welcome screen once with its name filled in.
- [x] 6.3 Run the full checks (vitest, tsc, eslint, database tests, e2e), and look at the picker on a phone and a computer, in light and dark mode and in Arabic.
