## 1. Email-code confirmation

- [x] 1.1 Add `sendConfirmCode(auth, email, locale)` and `confirmWithCode(auth, email, code)` to `src/lib/passkeys.ts` (design.md Decision 1): sends with `shouldCreateUser: false` and `emailRedirectTo` at `/auth/confirm?next=/account`, verifies with `type: "email"`, signs out and returns `otherAccount` if the user changed, and maps the send rate limit to its own result; verify with unit tests in `src/lib/passkeys.test.ts` for ok, wrong code, rate limit and other account
- [x] 1.2 Check against the local auth server that a session confirmed by code is accepted by `allow_passkey_enrollment()` and by `remove_passkey()` for an only passkey; verify with a probe script that gets `false` before confirming and `true` after

## 2. Passkeys part

- [x] 2.1 Add the confirmation step to `src/app/account/passkey-section.tsx` (design.md Decision 3): passkey prompt first with "Use an email code instead" when the person has a passkey, the code field otherwise; then retry the add or remove. Remove `REAUTH_URL`. Add its text to `messages/{en,es,ar}.json`, with voseo in Spanish; verify typecheck, lint and the i18n test pass
- [x] 2.2 Verify in the browser on the local stack, with a session over 10 minutes old, every scenario of the passkeys delta spec: first passkey by code, add after confirming with an existing passkey, add by code while having a passkey, wrong code, another account's passkey signs out, remove an only passkey by code, remove one of two with a passkey; and that no step leaves `/account`

## 3. Remove the sign-in redirect

- [x] 3.1 Remove the `reauth=1` exception from `src/proxy.ts`, the note from `src/app/login/page.tsx` and the `login.reauth` messages (design.md Decision 4); update `src/proxy.test.ts` so a signed-in `/login?reauth=1` redirects home like any `/login`; verify the proxy and login tests pass and no `reauth` reference is left in `src/` or `messages/`

## 4. Check

- [x] 4.1 Run the unit tests, typecheck, lint and the e2e suite; verify they pass, apart from failures that also happen on main
