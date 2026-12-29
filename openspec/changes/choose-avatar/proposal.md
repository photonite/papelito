## Why

A person's avatar is picked for them: their Google photo, or an origami animal set by their account id. They can't choose an animal they like, its paper color, or show the animal instead of their photo. coquena-avatars has 86 animals in 8 paper colors and their natural colors, but the app shows only 256 combinations and nobody can pick one.

## What Changes

- A person can choose their avatar: an animal, its paper color (8 colors or the natural colors), and, if they have a Google photo, whether to show the photo or the animal.
- The choice is made in a picker on the Account page, and on the welcome screen from a "Change" button under the avatar. The welcome screen opens with the current avatar chosen, so nobody has to pick.
- The welcome screen is shown to anyone who hasn't chosen a name in Papelito, so Google accounts see it too. New Google accounts see it on their first sign-in, with their Google name filled in. Existing Google accounts see it once, on their next visit. **BREAKING** for Google accounts: they get one screen before their first page, and the name they save stays even when they rename themselves in Google.
- The choice is kept with the account, so a sign-in, an email change or a new Google photo never replaces it. Until someone chooses, their avatar is the same as today.
- Every animal and color combination can be shown.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `avatars`: "Photo or origami animal" changes so a person's choice comes first: the animal they chose, or their Google photo if they chose it or haven't chosen; "Animal belongs to the account" adds that a chosen animal and color stay the same everywhere. A new requirement covers choosing the avatar.
- `user-auth`: "Name at first sign-in" changes from asking only accounts with no name to asking anyone who hasn't chosen a name in Papelito, including Google accounts, with the avatar choice on the same screen.

## Impact

- `supabase/migrations/`: `private.avatar_from` reads the choice, held as `papelito_avatar` in the user metadata like `papelito_name`, before the Google photo and the id; `profiles.avatar_url` accepts `origami:<animal>:<color>` beside `origami:<n>`.
- `src/app/avatars/[file]/route.ts`: serves every animal and color, built ahead of time; `src/components/ui/avatar.tsx` reads the new form.
- New shared picker component; `src/app/account/` gains a Picture part; `src/app/welcome/` gains the avatar and its "Change" button; `saveName` also saves the avatar.
- `src/proxy.ts` and `src/lib/user-name.ts`: the welcome step depends on `papelito_name` instead of any name.
- `e2e/`: about 26 test files create users with `full_name` and would land on the welcome screen; they set `papelito_name` instead.
- `messages/{en,es,ar}.json`: text for the picker; animal names, if the picker shows them.
- Open question: the unmerged `email-avatars` branch moves the photo-or-animal rules into `src/lib/avatar.ts` and draws animals for emails. The new form has to work there too; merging that branch first keeps it to one place.
