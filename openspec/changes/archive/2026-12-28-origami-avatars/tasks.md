# Tasks

## 1. Origami library spike

- [x] 1.1 Create `src/lib/origami/` with `origamiSvg(seed)`, the eight light/dark paper pairs, six background tints and the fox and whale as outlined light/dark polygons in a 64x64 box; verify with `src/lib/origami/origami.test.ts`: same seed gives the same SVG, any integer (including negative and above 383) gives a valid SVG, the module imports nothing outside `src/lib/origami/`.
- [x] 1.2 Render both animals in several colors at 28px and 64px next to the paper set's existing art on a board screenshot, and on a dark background; verify by reviewing the screenshot with the user and recording go or rework before drawing more.

## 2. Picture stored per account

- [x] 2.1 Add a migration: `private.avatar_from(meta, id)` returning the Google address or `origami:<n>` from the UUID's last byte (0..255), `sync_profile` passing `new.id`, the `avatar_url` check accepting `^origami:[0-9]{1,3}$`, and a backfill of every profile; verify with `npm run test:db` after extending `supabase/tests/polish.test.sql`: a profile with no picture gets a stable `origami:` value in range, a foreign picture address gives `origami:`, a Google address is kept, removing the photo gives `origami:`, renaming keeps the value. The column's type is unchanged, so `src/lib/supabase/database.types.ts` stays as it is.

## 3. Avatar component

- [x] 3.1 Change `src/components/ui/avatar.tsx` to render every case as an `<img alt="">`: `origami:<n>` as a data URL of `origamiSvg(n)`, a Google address as today with a hashed-address animal on error, `null` as a hashed-name animal; delete the initials code and colors; add the two `shortcut:` comments; verify `src/components/ui/avatar.test.tsx` updated to cover all four cases passes.
- [x] 3.2 Update `e2e/board-sharing.spec.ts` where it expects `avatar-initials`, and verify `npm run test:e2e -- board-sharing` passes.
- [x] 3.3 Check every place listed by `grep -rn "<Avatar" src` where the avatar is the only thing identifying a person, and give it the person's name as text (for example `title` and a visually hidden label) where it has none; verify with an e2e or unit check on the assignee stack that the name is exposed.

## 4. Full set and demo board

- [x] 4.1 Draw the full set (became 32 native Argentine animals in the spike, see design.md decision 5); verify the origami tests still pass and a screenshot of every animal at 28px and 84px, light and dark, is reviewed with the user.
- [x] 4.2 Give Lena, Sam and Ana fixed `origami:<n>` values with three different animals and colors in `src/app/login/demo-board.tsx`, delete `public/avatars/`, and verify `grep -rn "/avatars/" src e2e` finds nothing and the sign-in page shows the three animals.

## 5. Integration

- [x] 5.1 Sign in by email on the local stack as a new account and check the header, an assigned note, a comment, a mention, the board sharing panel and a notification all show the same animal, in light and dark mode; verify `npm test`, `npm run test:db` and `npm run test:e2e` pass.

## Workflow follow-up

- Archive the change once it is reviewed and merged.
