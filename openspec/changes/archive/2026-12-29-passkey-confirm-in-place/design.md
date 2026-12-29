## Context

The Passkeys part of the Account page calls `allow_passkey_enrollment()` before adding a passkey and `remove_passkey()` to remove one. Both check the session's `amr` claim on the server (`private.signed_in_since`): adding accepts a sign-in by any method within 10 minutes, and removing needs a passkey within 10 minutes, or any method when it is the person's only passkey. When the check fails, the page sends the person to `/login?reauth=1&next=/account`. That is the only caller of `reauth=1`.

The email change already confirms in place with `confirmWithPasskey()` in `src/lib/passkeys.ts`: it signs in with a passkey without signing out, and signs out if the passkey belongs to another account. Sign-in by email code (`signInWithOtp`, then `verifyOtp` with `type: "email"`) is what the sign-in page uses, through the Send Email hook. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- Every confirmation the Passkeys part needs happens on the Account page.
- The server checks stay exactly as they are; only how the person gives the proof changes.

**Non-Goals:**
- Changing the 10-minute window or what counts as proof for each action.
- The email change. It already confirms in place, and it still needs a passkey, never an email code.
- A new email template for the code.

## Decisions

### 1. A fresh email-code sign-in is the proof for "any recent sign-in"

The page sends a code with `signInWithOtp({ email: <account email>, options: { shouldCreateUser: false } })`, and the person types it in. `verifyOtp({ email, token, type: "email" })` then gives the same person a new session whose `amr` has an `otp` entry from just now, so `allow_passkey_enrollment()` and `remove_passkey()` accept it with no database change. As with `confirmWithPasskey()`, the page checks the new session is the same user, and signs out if it isn't, which can only happen if the account email changed meanwhile.

- *Alternative:* `auth.reauthenticate()`. It sends a nonce that only `updateUser` with a new password accepts, and it doesn't refresh `amr`, so it can't satisfy these checks.
- *Alternative:* a database grant issued by a server action after checking a code we generate ourselves. That means a second code system next to Supabase's, for no gain in safety.

### 2. The sign-in email carries the code

The code arrives in the normal sign-in email, through the same hook and in the same language. That email also has a sign-in button. Pressing it signs the person in, which is just as good as typing the code, so it is harmless. `emailRedirectTo` points at `/auth/confirm?next=/account`, so the button returns them to the Account page.

- *Alternative:* a dedicated "confirm it's you" email. It reads better but needs a new hook branch and template in three languages. Deferred until people find the sign-in wording confusing.

### 3. One confirmation step, chosen by what the person has

A small confirmation step inside the Passkeys part replaces the redirect:

```
 add, without a recent sign-in
   has a passkey? --yes--> passkey prompt --ok--> add
        |                       |
        no                 cancel or fail
        |                       |
        v                       v
   [Send a code] ---------> code field --verified--> add

 remove the only passkey, without a recent sign-in
   [Send a code] --> code field --verified--> remove
```

When the person has a passkey, the passkey prompt comes first, with "Use an email code instead" beside it, since their passkey may be on another device. Removing one of several passkeys still needs a passkey, so that path keeps today's in-place `confirmWithPasskey()` and offers no code.

### 4. `reauth=1` goes away

With no caller left, the `reauth` exception in `src/proxy.ts`, the note on `src/app/login/page.tsx`, the `login.reauth` messages and their tests are removed. A signed-in visit to `/login` goes back to redirecting home in every case.

## Risks / Trade-offs

- [The code counts against the sign-in email limits: Supabase allows one request per address about every 60 seconds and caps emails per hour] → Show the limit error as "wait a minute and ask again", and keep the button disabled while a request is in flight.
- [On a project without the Send Email hook, such as staging today, the email is Supabase's default, link only, and sent only to organization members] → The code field can't be used there. This is a project setup issue, the same as sign-in, and is covered by the staging setup that is still to be done.
- [`verifyOtp` replaces the session in the browser] → It is the same user, and the page refreshes afterwards as it does after a passkey confirmation. Other tabs pick up the new session through Supabase's storage events.
