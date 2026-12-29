## Why

Adding a passkey, or removing your only passkey, sends a signed-in person to the sign-in page when their last sign-in was more than 10 minutes ago. Being asked to sign in while already signed in is confusing, and people lose their place on the Account page. The 10-minute rule itself must stay: without it, someone holding a stolen session could add their own passkey and then change the account email.

## What Changes

- Adding a passkey without a recent sign-in asks for confirmation on the Account page, never by leaving it:
  - someone who already has a passkey confirms with one in the browser's passkey prompt, as an email change already does;
  - someone adding their first passkey gets a 6-digit code at their account email and enters it in the Passkeys part.
- Removing your only passkey, which needs a recent sign-in, asks for the same email code in place.
- A sign-in within the last 10 minutes still lets either happen with no extra step.
- The redirect to `/login?reauth=1` from the Passkeys part goes away. Confirming with a passkey from another account still signs the person out, as it does today.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `passkeys`: "Add a passkey" and "Remove a passkey" change from being asked to sign in again to confirming on the Account page, with a passkey or an email code. "Recent passkey proof" is unchanged: an email code is accepted only where any recent sign-in already is.

## Impact

- `src/app/account/passkey-section.tsx`: in-place confirmation in place of `REAUTH_URL`; reuses `confirmWithPasskey` from `src/lib/passkeys.ts`.
- Sign-in by email code (`signInWithOtp` and `verifyOtp` for the account email), now also used while signed in; it counts against the same email limits as sign-in and needs the Send Email hook on any project where it is tested.
- `messages/{en,es,ar}.json`: text for the code step.
- `/login?reauth=1` and its handling in `src/proxy.ts` and `src/app/login/page.tsx` may no longer have any caller; remove them if nothing else uses them.
- No database change: `allow_passkey_enrollment` and `remove_passkey` already accept any sign-in method within 10 minutes.
