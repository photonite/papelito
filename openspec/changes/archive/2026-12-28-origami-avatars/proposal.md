# Proposal

## Why

Anyone without a Google photo, which now includes everyone who signs in by email, is shown as initials on a colored circle. Next to the paper art on notes and the paper-art people on the demo board, the initials look out of place, and the sign-in page shows faces the app never gives anyone. A folded-paper animal fits the name Papelito, says nothing about a person's looks, and is easier to tell apart than initials in a small stack of assignees.

## What Changes

- A person without a profile photo, or whose photo fails to load, is shown as an origami animal instead of initials. A Google photo still comes first.
- The animal is picked from the person's account, not their name: it is the same on every device and every page, and it stays the same when they rename themselves or change their email. 32 native Argentine animals, such as the puma, yaguareté, carpincho, ñandú, tucán, yacaré and lechuza, each in one of eight paper colors, give 256 combinations; two people can share one.
- Each animal is folded from one sheet of paper: no outlines, its folds told apart by a light, middle and dark face of the paper, with the paper's white back where it is folded over. Faces wherever the animal has one; whole animals otherwise. Eyes are small folds in soft ink, not dots. The animal sits on a pale tint of its own paper. It must stay recognizable at the smallest size avatars are shown.
- Lena, Sam and Ana on the demo board become origami animals, so the sign-in page shows what a real account looks like.
- Decided in the spike: animals rather than origami people; origami without outlines rather than the paper set's outlined style.
- Not in this change: choosing or rerolling one's animal, a Google user choosing the animal over their photo, uploaded photos, avatars in emails.

## Capabilities

### New Capabilities

- `avatars`: how a person is shown as a picture: their Google photo first, otherwise their origami animal; the animal is stable for the account and unaffected by renames or email changes.

### Modified Capabilities

- `art-styles`: origami becomes a third style beside line art and paper art, used for avatars, and the demo board's people become origami animals.

## Impact

- Code: `src/components/ui/avatar.tsx` draws the animal; `src/app/login/demo-board.tsx` and `public/avatars/`. The places that render `Avatar` and the queries that feed them stay as they are (see design.md).
- Database: a migration so a profile without a Google photo holds its animal in the existing picture column, and a backfill of every profile.
- No new dependency and no new image host: the animal is drawn in the page.
- The header's profile control is line-art chrome, but the avatar inside it is a picture of a person, like a Google photo, and stays in the origami style.
