# Design

## Context

- `private.avatar_from(meta, id)` sets `profiles.avatar_url` from the account's metadata on every change to `auth.users`. It uses the Google photo if there is one, otherwise `origami:<n>`, where n is the id's last byte (0 to 255).
- `/avatars/<n>.svg` draws those 256 animals at build time with `coquena-avatars` (face style). `Avatar` reads `avatar_url`, and when a photo fails to load it falls back to an animal picked from the photo's address.
- The name works the same way: `saveName` writes `papelito_name` to the metadata, and `display_name_from` prefers it over Google's `full_name`.
- The welcome step depends on `hasName`, which also counts Google's name, so Google accounts never see the welcome screen.
- `coquena-avatars` names its 86 animals in kebab case (`aguara-guazu`), and each comes in `red`, `green`, `purple`, `orange`, `cyan`, `gray`, `yellow`, `blue` and `original`. For seed n, `avatar(n)` picks an animal and a paper color with an internal hash that the library doesn't export.

## Goals / Non-Goals

**Goals:**
- Any animal in any color, or the Google photo, chosen on the Account page and on the welcome screen, and kept until changed.
- Nobody's avatar changes until they choose.
- The welcome screen shows the current avatar and lets the person change it.

**Non-Goals:**
- Emails. The `email-avatars` branch is set aside.
- Uploading photos, or styles other than face.
- Changing the 256 animals given to people who haven't chosen.

## Decisions

### 1. The choice lives in the user metadata as `papelito_avatar`

The value is `photo`, or `<animal>:<color>`. `avatar_from` reads it first:
- `<animal>:<color>` gives `origami:<animal>:<color>`.
- `photo` gives the Google photo, or the id's animal when there is no photo.
- No value works as today.

The `profiles.avatar_url` check also accepts `origami:<animal>:<color>`, so a malformed value can't be stored. The existing trigger then carries the choice to everyone, through sign-ins and email changes, because nothing else writes `papelito_avatar`.

- *Alternative:* a column on `profiles` with its own RPC. That would mean a second write path beside the trigger, which already rebuilds the profile from the metadata on every change.
- Anyone can write their own metadata, so the database only checks the form. The app checks the animal and color against the library before saving. An unknown animal that still gets through shows the account's fallback animal (Decision 3).

### 2. Today's numbered avatars are turned into an animal and a color in the app

The picker opens with the current avatar chosen, so `origami:<n>` must turn into an animal and a color. `src/lib/avatars.ts` copies the library's `hash` and `pick`, which are about 15 lines. The library says they change only in a major version. A unit test checks the copy against `avatar(n)` for all 256 seeds, so a library update that changes them fails the test.

The same module lists the animals and colors, checks a choice, and maps a stored value to its picture address.

### 3. The chosen avatars are drawn ahead of time

`/avatars/[file]` also serves `<animal>.<color>.svg` for all 774 combinations, built at build time like the 256 numbered ones. `Avatar` maps `origami:<animal>:<color>` to that file. If the image fails to load, it falls back to the numbered animal from the account's address or name, as the photo fallback does today.

- *Alternative:* draw on request. That avoids 774 build files, but they total about 1.5 MB and build like the rest, and a static file is cached like today's.

### 4. One picker, used by the Account page and the welcome screen

The picker is a client component with three parts:
- the photo choice, only when the account has a Google photo;
- a row of the 9 colors;
- a grid of the 86 animals, each drawn in the chosen color.

Every choice is a button with `aria-pressed` and the animal's or color's name. The 86 animal names are under `animals.<key>` in `messages/{en,es,ar}.json`. The colors use names that already exist where possible.

- *Alternative:* unlabeled pictures. The spec requires each animal to be named for screen readers.

### 5. What a person sees while a choice is saved

- **Account page:** a choice shows at once in the page's avatar and in the picker, marked as saving. A `saveAvatar` server action checks it and writes `papelito_avatar`, inside a tracked transition, so a slow save shows the loading note. Then a tracked `router.refresh` brings the new avatar to the rest of the page. If the save fails, the previous avatar comes back with a message.
- **Welcome screen:** the choice is held in the form and saved with the name, in one metadata update. That way a person who never opens the picker doesn't record a choice and keeps today's avatar, and it is still today's when they leave. The Continue button runs in a tracked transition, so a slow save shows the loading note.

### 6. The welcome step depends on `papelito_name` alone

`hasName` becomes a check for `papelito_name`, used by the proxy and the welcome page. The welcome page fills in Google's `full_name` or `name` to begin with. Every Google account sees the screen once. After that `papelito_name` is set and `display_name_from` already prefers it, so a rename in Google no longer changes the name.

The e2e helpers that create accounts with `full_name` switch to `papelito_name`, so tests don't land on the welcome screen.

## Risks / Trade-offs

- [774 more files at build] → They are small SVGs made by the same route. If build time grows noticeably, draw them on request with the same cache headers.
- [The copied `hash` and `pick` drift from a new library version] → The unit test compares all 256 seeds with the library and fails first.
- [Every existing Google account gets one extra screen] → It is pre-filled and saved with one press. This was accepted in the proposal.
- [A hand-written metadata value names a missing animal] → The database refuses a malformed one, and an unknown animal falls back to the account's own animal, never a broken image.
