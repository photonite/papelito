# Design

## Context

See proposal.md for why; the specs (`passkeys`, `user-auth`, `email-design`) hold the requirements.

Today:
- Supabase Auth signs people in with Google (OAuth) or an email link/code. Every auth email goes through one Send Email hook, `src/app/api/auth/send-email/route.ts`, which sends a sign-in email whatever the action is.
- `src/app/auth/confirm/route.ts` only verifies `type=email`.
- The name lives in `user_metadata.full_name`. It is written by Google, or by `saveName` in `src/app/welcome/actions.ts`. `private.sync_profile()` copies it into `public.profiles.display_name` through `private.display_name_from()`, on every change to `raw_user_meta_data`.
- Invitations match `auth.users.email` through `private.canonical_email()`.
- Server code that needs elevated access uses `SUPABASE_SECRET_KEY`, as `src/lib/notifications/send.ts` does.
- `@supabase/auth-js` 2.120.1 ships passkeys (`registerPasskey`, `signInWithPasskey`, `auth.passkey.*`, `auth.admin.passkey.*`) with no flag. The session JWT's `amr` claim lists each sign-in method with a timestamp.

The constraint that shapes most of this design: **a signed-in browser can call Supabase Auth directly** with the publishable key. It can call `updateUser({ email })`, `registerPasskey()`, `linkIdentity()` and `unlinkIdentity()` without going through any Papelito server code. A check that lives only in our UI or our server actions is not a security boundary.

## Goals / Non-Goals

**Goals:**
- Enforce "recent passkey proof before an email change" at a point the browser cannot skip.
- Never count a passkey the person did not add through Papelito's own flow as proof.
- Keep a typed name from being overwritten by Google.

**Non-Goals:**
- Building an account-recovery flow. Support handles someone who has lost both the old inbox and every passkey.

## Decisions

### 1. The database is the gate for email changes, and the hook is the gate for the email
Supabase stores a pending address in `auth.users.email_change`. The migration puts a `before update of email_change` trigger on `auth.users` that refuses (42501) unless an unexpired, single-use grant exists in `private.email_change_grants` for that user and that exact address.

Grants come from `public.allow_email_change(p_email)`, called with the person's session. It reads the verified JWT through `auth.jwt()` and grants only if `amr` holds a `passkey` entry less than 10 minutes old.

The auth server calls the Send Email hook *before* it saves the pending address. So for `email_change` the hook also checks, through `public.email_change_granted(user_id, email)` (secret key only), that a grant exists, and sends nothing if it doesn't. Without that check, a refused change could still email the new address.

The client calls `allow_email_change`, then `updateUser({ email })`. A direct `updateUser` call without a grant fails, and nothing is stored or sent.

Alternatives considered:
- **A grant check in the hook only.** Its error stops the change, but nothing in the database would protect it.
- **Our own confirmation flow through the admin API.** That means owning tokens and expiry ourselves.
- **A UI-only check.** Bypassable.

`double_confirm_changes` turns off, so Supabase sends a confirmation to the new address only.

Verified on the local stack:
- With single confirmation, the hook receives `email_action_type: "email_change"`, `user.email` = the old address, `user.new_email` = the new one, and the code and hash in `email_data.token` / `email_data.token_hash`. The `_new` fields are empty.
- `verifyOtp({ type: "email_change", token_hash })` completes the change.
- A non-2xx response from the hook makes `updateUser` fail with a 500 and stores nothing pending. The gate holds.
- An address that belongs to another account is refused by Supabase with `email_exists` (422) before the hook runs.

### 2. Recent passkey proof comes from `amr`, confirmed on the spot with a same-user check
To give proof without signing out, the client calls `signInWithPasskey()` while already signed in. That issues a fresh session whose `amr` carries the passkey entry.

If the passkey belongs to a different account, the browser would switch to that account. So the client compares the user id before and after. On a mismatch it signs out and shows an error, and the server check in Decision 1 sees a different user anyway.

Supabase's low-level `auth.passkey` authentication calls also create a session, so they offer no advantage.

Verified on the local stack (GoTrue v2.199.0):
- A passkey sign-in records `amr: [{ method: "passkey", timestamp }]`, with `aal1`.
- `signInWithPasskey()` while signed in keeps the same user and issues a new session.
- While signed in as user B, using user A's passkey silently switches the browser to user A. The same-user check is required.
- `registerPasskey()` names new passkeys "Passkey" by default. The client renames them with `auth.passkey.update()` to a name built from the browser and platform.

### 3. The database gates adding and removing passkeys
Supabase stores passkeys in `auth.webauthn_credentials`.

**Adding:**
- A `before insert` trigger refuses (42501) unless an unexpired grant exists in `private.passkey_enrollment_grants`, and it uses the grant up.
- Grants come from `public.allow_passkey_enrollment()`, which requires an `amr` entry of any method less than 10 minutes old.
- A direct `registerPasskey()` without a grant fails, so no passkey can exist that Papelito didn't allow. That's why proof checks don't have to look for untrusted passkeys.

**Removing:**
- A `before delete` trigger refuses unless the delete comes through `public.remove_passkey(id)`, or the account itself is being deleted.
- `remove_passkey` requires a recent `passkey` entry, or any recent entry when it's the person's only passkey.

Verified with `supabase/tests/account_settings.test.sql`, and against the real auth server for an email change.

This replaces an earlier plan in which a "trusted passkeys" table was checked, and untrusted passkeys deleted, at each proof check. The triggers are simpler, and the browser can't get around them.

### 4. The email-changed notice comes from Supabase's own notification
`auth.email.notification.email_changed` is turned on. Once a change takes effect, by any path, Supabase calls the hook with `email_action_type: "email_changed_notification"`. That payload has `user.email` = the new address and `email_data.old_email` = the old one. The hook sends the notice to `old_email`, in the account's stored `locale`.

This is verified on the local stack, so no database trigger is needed. Sending the notice from `/auth/confirm` was rejected: a code entered directly against Supabase would skip it.

### 5. Security notices for a new passkey or Google account
Supabase has no notification for passkeys (they aren't MFA factors). So the passkey gate trigger writes a row to `private.security_notices (user_id, kind, detail, created_at, sent_at)`. `/api/notifications/send`, which already runs on a schedule, then claims unsent rows through `public.claim_security_notices()` (secret key only) and sends the "passkey added" notice to the account email, in the stored locale. The notice can't be skipped by the browser, because it's written in the same transaction as the passkey.

"Google connected" comes from Supabase's identity-linked notification (`auth.email.notification.identity_linked`) through the hook. The payload names the provider but not the Google address, so the hook reads the account's Google identity with the admin API to name it. Only the payload's field names were seen on the local stack; a real Google link can't be made locally, so task 7.1 confirms the action name and the `provider` value.

### 6. The hook routes by `email_action_type`
The hook routes:
- `magiclink`, `signup` and `email` to the existing sign-in email;
- `email_change` to the grant check and the confirmation email;
- `email_changed_notification` and `identity_linked_notification` to the matching notice;
- anything else to an error.

That error is a deliberate change from today's send-the-sign-in-email-for-everything behavior, so an unexpected action never mails a sign-in link.

`/auth/confirm` also accepts `type=email_change`, redirects to the Account page on success, and refreshes the session.

### 7. The chosen name lives in `user_metadata.papelito_name`
Verified in the GoTrue v2.199.0 source:
- Every Google sign-in, and the automatic linking that joins a Google account to an email account with the same address, merges Google's claims into `user_metadata`. That overwrites `full_name` and `name`.
- Keys Google doesn't send are kept.
- A Google sign-in never changes `auth.users.email`.
- Manual linking (`linkIdentity`) doesn't touch `user_metadata`.

A key Google never writes is therefore required.

- `saveName` writes `papelito_name`.
- `display_name_from()` and `hasName()` prefer `papelito_name`, then `full_name`, then `name`.
- A migration copies `full_name` into `papelito_name` for accounts with no Google identity (their `full_name` was typed). It then refreshes `profiles` through the existing trigger.
- Name limits stay enforced in both places they are today.

A person can write their own `user_metadata` directly. That's acceptable: it's their own name, and the 60-character cap is applied in the database.

### 8. Google connect, switch and disconnect use manual linking
`enable_manual_linking` turns on.
- **Connect:** `linkIdentity({ provider: 'google' })`, started from the Account page.
- **Switch:** link the new account, then unlink the old one once linking succeeded.
- **Disconnect:** `unlinkIdentity()`.

Supabase refuses to link an identity that belongs to another user, and the page shows that as "already connected to another account". Google accounts that share an email with an existing account are linked automatically by Supabase; that's what the spec requires.

### 9. Account page
Route `src/app/account/page.tsx`, a page of its own like `/welcome` and `/privacy`, outside the `(app)` board frame and its parallel list. It's linked from `account-menu.tsx`, and `/account` is an allowed return path after sign-in. It has:
- name, reusing `name-form.tsx`
- account email, with a "change" flow
- Google: connect, switch or disconnect
- passkeys: list, add and remove, plus the backup suggestion when there is exactly one
- the line about invitations

Messages go into en, es and ar.

### 10. Sign-in and reauthentication
The sign-in page gets a passkey button, and `autocomplete="username webauthn"` on the email field for conditional UI.

Adding a passkey needs a recent sign-in. `/login?reauth=1&next=/account` is exempt from the proxy's "signed-in visitors leave `/login`" redirect. It lets a signed-in person sign in again and come back.

### 11. Every account has an email identity at its account email
Supabase moves `auth.users.email` to a remaining identity when one is unlinked, and refuses to unlink the last identity. An account that also has an `email` identity keeps its email through any Google unlink, and Supabase keeps that identity's address in step with email changes. So:
- A migration gives every account without an `email` identity one, in Supabase's own format: `provider = 'email'`, `provider_id` = the user id, `identity_data` = `{sub, email, email_verified, phone_verified}`.
- An `after insert on auth.identities` trigger does the same when a Google identity is the account's first identity, so accounts created by Google get one too.

With that in place, connect, switch and disconnect work for every account, and the account email only changes through "Change account email".

Alternatives considered:
- **Forbid switching and disconnecting for Google-only accounts.** That narrows the spec.
- **Restore the email through the admin API after an unlink.** That leaves a window where the email is wrong, and it sends a false email-changed notice.

Risk: this writes to Supabase's `auth.identities` table. The project already puts a trigger on `auth.users`, so the hosted database allows changes to the `auth` schema, but the hosted migration must be watched when it runs.

## Risks / Trade-offs

- **[Grant used by a failed change]** → the trigger only uses a grant once the update that would store the pending address goes through. If the hook refuses, the transaction rolls back and the grant stays. Grants expire after 10 minutes.
- **[Hook payload fields for `email_change` with single confirmation are named confusingly]** (`token` versus `token_new`, `email` versus `new_email`) → verified on the local stack before building the email. A test pins the payload shape.
- **[`amr` passkey method name or timestamp differ from what is assumed]** → verified first. The check lives in one helper with a test.
- **[Google-only accounts]** Verified on the local stack:
  - An account created by Google has only a Google identity, and signing in by email doesn't add an email identity.
  - Unlinking its only identity is refused (`single_identity_not_deletable`, 422).
  - After linking a second Google account, unlinking the first *moves `auth.users.email` to the remaining Google address*. Supabase promotes the remaining identity's email.
  - Accounts that have an email identity keep their email when Google is unlinked, and an email change updates that email identity's address.
  - Resolution: see Decision 11.
- **[Passkey limit]** An account holds at most 10 passkeys; the 11th is refused with `too_many_passkeys`. The Account page shows that message and hides Add at 10.
- **[Triggers on Supabase's `auth` tables]** → if a Supabase upgrade renames `webauthn_credentials` or `email_change`, the gates stop matching. The database test fails on such an upgrade.
- **[Support burden for lost inbox and no passkey]** → accepted. The Account page encourages a second passkey.
- **[Hosted settings drift from `config.jsonc`]** → the migration plan lists each dashboard setting to change, and each one gets checked off during deploy.

## Migration Plan

1. Deploy the database migration: grant and trust tables, the `display_name_from` change, the `papelito_name` backfill, and the trigger fallbacks if needed.
2. Deploy the app. The hook's new routing is backward compatible for sign-in emails.
3. In the hosted dashboard:
   - turn on passkeys, with relying-party ID = the production domain and origins = the production URL;
   - turn on manual linking;
   - turn off double confirmation of email changes;
   - turn on the email-changed and identity-linked notifications if Supabase offers them.
4. Rollback: turn passkeys and manual linking off in the dashboard, and turn double confirmation back on. The hook still refuses an email change without a grant, so email changes stop safely. The name migration is additive (`papelito_name` is only read first) and needs no rollback.

## Open Questions

- The exact expiry Supabase gives the email-change link and code. The spec says "a limited time", and the confirmation email states whatever the configured value is.
