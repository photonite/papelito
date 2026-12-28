# Design

## Context

- `public.profiles.avatar_url` is filled by the `private.sync_profile` trigger on `auth.users` through `private.avatar_from(meta)`, which keeps only `https://lh3.googleusercontent.com/` addresses; a check constraint on the column enforces the same (`20261216260000_add_polish.sql`). Every list of people (`src/app/(app)/` queries, `src/lib/todos/view.ts`, export, mentions, the board invitation and invitee RPCs) already carries this column to the client as `avatar`.
- `src/components/ui/avatar.tsx` takes only `name` and `url`. It shows the photo, and on a missing or failed photo, initials on one of six colors hashed from the name. It is used in 18 places at sizes from 14px to 44px, always `aria-hidden` or `alt=""`.
- Some callers have no person id: notifications match actors by name (`src/app/(app)/notices.ts`, `null` when two people share a name) and the optimistic owner of a new note (`src/components/card/new-todo.tsx`) has `avatar: null`.
- The demo board's people are hand-drawn SVGs in `public/avatars/` in the paper set's outlined style.

## Goals / Non-Goals

**Goals:**
- The animal is decided once, in the database, so every page, device and export agrees without passing ids through the 18 callers.
- The drawing code is a self-contained library inside this repo that could be moved into its own package without edits.

**Non-Goals:**
- A separate package, workspace or published library (decided: module in this repo first).
- Server-rendered or PNG avatars (for emails later; the library's output allows it).

## Decisions

### 1. The animal is a number stored in `avatar_url` as `origami:<n>`

`private.avatar_from(meta, id)` returns the Google address when it passes the existing check, otherwise `'origami:' || n` with `n` in 0..255: the last byte of the user's UUID (`get_byte(uuid_send(id), 15)`), which is exactly the 256 combinations. `sync_profile` passes `new.id`; the check constraint accepts `^origami:[0-9]{1,3}$` beside the Google host; a backfill updates every profile.

- Why: every query, RPC and type already carries `avatar_url` to `<Avatar>`, so no caller changes. Losing a photo, a foreign address and a new account all fall out of the same function. The UUID's bytes are stable across Postgres versions, unlike `hashtext`, and random in a v4 UUID.
- Alternative: a separate `origami` column, or passing the person id to `<Avatar>` and hashing it in the browser. Rejected: both mean touching every query, RPC, type and caller.
- Trade-off: the column now holds "the picture to show", not only a URL. Its name stays to keep this change small.
- A stored number lets a later "choose your animal" write a different value without a new column; nothing here builds that.

### 2. `src/lib/origami/` is a framework-free library

`origamiSvg(seed: number): string` returns a complete SVG document. `seed` is reduced modulo the 256 combinations: animal `seed % 32`, paper `floor(seed / 32) % 8`. Animals are lists of polygons in a 64x64 box, each tagged with a face: `l`, `m`, `d` (the paper's light, middle and dark face), `p`, `q` (its white back, lit and shaded), `e` (eyes, ink at 70%) or `ink` (noses and markings). Faces are mostly drawn as a left half mirrored to the right (`sym`). Papers are fixed three-shade palettes, not computed. Polygons have no stroke. The background is a pale tint of the paper, with a faint 12% edge so the avatar stays apart from a note of the same color. Every point stays within 30 of the center, so the round frame never cuts a fold.

The library imports nothing from the app, React or Node, and has its own tests beside it. Moving it to a package later is a `git mv` plus a `package.json`.

- Why a string, not React: it works the same in a client component, a route handler, or an email renderer, and it stays testable without a DOM.

### 3. `<Avatar>` renders everything as an `<img>`

- `origami:<n>`: `src` is `data:image/svg+xml,` plus the encoded `origamiSvg(n)`.
- A Google address: as today; on error, an animal seeded from a hash of the address.
- `null`: an animal seeded from a hash of the name.

The initials branch and its six colors are deleted. One element type keeps sizing, rounding and `alt=""` in one place.

- The two hashed cases cover what has no stored number: a failed photo (rare, and the same for everyone who sees that photo) and the callers without ids. `// shortcut:` comments mark both: the animal can differ from the account's stored one; upgrade by passing the stored number if it shows up in practice.

### 4. The demo board uses stored numbers

Lena, Sam and Ana get fixed `origami:<n>` values chosen to show three different animals and colors. `public/avatars/` is deleted.

### 5. The set came out of a spike

Started as two outlined animals and was reviewed in six rounds of screenshots at 28 to 96px. What it settled: whole-sheet origami without outlines (the outlined set looked like stickers, not folded paper), native Argentine animals, faces where the animal has one, eyes as folds rather than dots, and a background tinted to the paper. Once shipped, adding an animal changes which animal every stored number decodes to, and redrawing one changes it for everyone who has it, so the set is treated as fixed.

## Risks / Trade-offs

- [Hand-drawn polygons look poor at 14-28px] → Reviewed in the spike at 28px on light and dark; at that size the silhouette and color carry the animal, the facets show from about 44px.
- [Some animals stay close to each other (the chinchilla and the cats, the three camelids)] → Their color and the other animals around them still tell people apart; redraw later only before many accounts depend on them, since a redraw changes those people's avatar.
- [Two people share a name in notifications and are both shown as one hashed animal] → Same limit as today's photos there; noted in the shortcut comment.
- [A Google user's photo fails and their animal differs from the one they would get without a photo] → Accepted; the photo normally loads.
- [The `avatar_url` check now accepts a non-URL] → It accepts only `origami:` and up to three digits; `<Avatar>` treats anything that is neither that nor the Google host as `null`.

## Migration Plan

Either order of deploy is safe: today's `<Avatar>` given `origami:<n>` fails to load it as an image and falls back to initials. One migration: replace `private.avatar_from` with the two-argument version, update `sync_profile`, swap the check constraint, backfill all profiles. Rollback: the previous migration's functions and constraint, then `update profiles set avatar_url = null where avatar_url like 'origami:%'`; the old `<Avatar>` shows initials for those.
