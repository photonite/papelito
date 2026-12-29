# Proposal

## Why

Since email sign-in, a person's account can be reached by Google or by email, but they cannot change anything about how they sign in or what others call them. Someone who leaves a job loses the address their account is tied to, and changing it safely needs a stronger proof than the inbox being replaced; a Google user cannot pick a name other than Google's, and a name typed at the first-sign-in step can be replaced by Google's when the same person later signs in with Google.

## What Changes

- The account email is the account: invites, notifications and email sign-in all use it, and signing in by email at that address always works. An Account page, opened from the account menu, shows the name, the email and the connected Google account, and says that invites reach the person at the account email only.
- A person can change their account email after signing in with a passkey within the last 10 minutes; a Google sign-in does not count. The new address alone confirms the change; the old address is always told it happened, with a way to report that it was not them. Boards and todos already joined stay; pending invitations sent to the old address no longer match.
  - Someone without a passkey adds one first, which needs a recent sign-in, so a person who still has the old inbox proves it that way. Someone who has lost both the old inbox and every passkey goes through support.
- A person can add passkeys, see them and remove them on the Account page, and sign in with a passkey alongside Google and email. An account can hold several passkeys, and the page suggests adding a second one as a backup. Removing a passkey needs a passkey sign-in within the last 10 minutes.
- A person can connect a Google account at any address, switch it for another, or disconnect it. A Google account already connected to another Papelito account is refused; accounts are never merged.
- Signing in with Google for the first time with the address of an existing email account signs into that account (the reverse of the case already specified).
- Anyone can change their display name at any time. A name a person chose is kept when they later sign in with Google, connect or switch Google, or change their email. Google users are still not asked for a name at first sign-in; choosing one is optional.
- The account email is told whenever a passkey is added or a Google account is connected.
- Not in this change: merging two existing accounts, more than one account email, invites matched by a connected Google address, going back to the Google name other than by typing it, Apple sign-in, passwords, phone or SMS verification, recovery codes (Supabase's recovery codes are not yet available to projects).

## Capabilities

### New Capabilities

- `passkeys`: adding, listing and removing passkeys; signing in with a passkey; a recent passkey sign-in as the proof required for sensitive account changes.

### Modified Capabilities

- `user-auth`: the account email as the anchor; changing it after a recent passkey sign-in, confirmed by the new address with the old one notified; connecting, switching and disconnecting Google; same address reaching the same account when Google comes second; changing one's name at any time, with a chosen name surviving Google sign-ins.
- `email-design`: the email-change confirmation email and the email-changed notice to the old address, with its "not you?" link; notices to the account email when a passkey is added or a Google account is connected.

## Impact

- Code: a new Account page under `src/app/(app)/` linked from `src/components/account/account-menu.tsx`, reusing the name form from `src/app/welcome/`, with a passkeys section using `@supabase/auth-js` passkey methods and a passkey button on the sign-in page; a server check of the session's sign-in methods and times (`amr`) before an email change or passkey removal; `src/app/api/auth/send-email/route.ts` handles `email_change` (and the changed notice) instead of sending a sign-in email for every action; `src/app/auth/confirm/route.ts` accepts the email-change type; `src/proxy.ts` name gate reads the chosen name; new emails in `src/lib/email/`; en/es/ar messages.
- Database: a migration changing `private.display_name_from` to prefer a Papelito-only name key over Google's `full_name`/`name`, and refreshing `profiles`.
- Supabase settings, locally in `supabase/config.jsonc` and in the hosted dashboard: `enable_manual_linking` on; `double_confirm_changes` off; `passkey` enabled with `webauthn` relying-party ID and origins for local and production.
- To verify on the local stack before building: whether Google sign-in rewrites `full_name` in user metadata; whether a Google sign-in changes the account email after an email change; the hook payload for `email_change` and whether Supabase offers an email-changed notification; the `amr` method name and timestamp a passkey sign-in records; whether `max_enrolled_factors` limits passkeys.
