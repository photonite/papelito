## 1. Verify the assumptions

- [x] 1.1 On the local Supabase stack, enable the email provider, request a sign-in email and log the Send Email hook payload; verify that `email_data` carries `token`, `token_hash` and `redirect_to` (with our `next` and `lang`), and that signing in by email with a Google account's address lands in that same user (same `auth.users.id`). If either fails, stop and revise design.md before going on.

## 2. Name limits

- [x] 2.1 Add a migration that caps `private.display_name_from` at 60 characters after trimming, still falling back to "Someone"; verify with a pgTAP test (200-character name gives 60, spaces give "Someone") under `supabase/tests/` and `npm run test:db`.

## 3. Sending the sign-in email

- [x] 3.1 Add the sign-in email to `src/lib/email/` with `renderLayout`: code on a default-color note, button, validity and "ignore if you didn't ask", in en/es/ar, code left to right in Arabic, plain-text part with code and link; verify with a unit test per language and one for the plain text.
- [x] 3.2 Add `src/app/api/auth/send-email/route.ts`: Standard Webhooks signature check with `node:crypto` and a 5-minute window, language from `redirect_to`, link to `/auth/confirm?token_hash=...&type=email&next=...`, send with `createTransport`, non-2xx on any failure; exclude it from the proxy matcher. Verify with `route.test.ts`: good signature sends, bad or stale signature is refused and sends nothing, unknown `lang` falls back, an outside `next` becomes `/`.
- [x] 3.3 Document `SEND_EMAIL_HOOK_SECRET` and the Supabase dashboard steps (email provider, hook URL, redirect allowlist) where the README lists setup; verify by following them on the local stack.

## 4. Signing in

- [x] 4.1 Add `/auth/confirm` (GET): `verifyOtp({ token_hash, type })`, redirect to `safeReturnPath(next)`, or to `/login?error=link` on failure; verify with a route test for success, a used or expired link, and an outside `next`.
- [x] 4.2 Add `SignInOptions` (email field, code screen with "send again" and "use another email", Google button) calling `signInWithOtp` (redirect with `next` and the current locale) and `verifyOtp({ email, token })` from the browser, so Supabase limits each visitor by their own address; show errors for a send failure and a wrong or expired code; en/es/ar messages. Verify with unit tests for the actions and the error messages.
- [x] 4.3 Replace `GoogleButton` with `SignInOptions` on `/login`, `/s/[token]` (both places) and `/board-invite/[token]`, keeping `returnTo`; update the page copy that says "continue with Google" (en/es/ar); verify the existing page tests pass and that each page shows both options.

## 5. Name at first sign-in

- [x] 5.1 Add `/welcome`: "What should we call you?", trimmed, required, `maxlength=60`, saved with `auth.updateUser({ data: { full_name } })`, session refreshed, then redirect to `safeReturnPath(next)`; en/es/ar. Verify with a unit test of the action (blank refused, trimmed, outside `next` ignored).
- [x] 5.2 In `src/proxy.ts`, redirect a signed-in GET to `/welcome?next=<path>` when the claims' `user_metadata` has neither `full_name` nor `name`, except for `/welcome`, `/privacy`, `/auth/*` and `/api/*`; verify with proxy tests: no name is redirected with the path kept, a Google-style name passes, excluded paths pass.

## 6. End to end

- [x] 6.1 Add a Playwright test against the local stack: a signed-out visitor opens a todo invite for an address with no account, signs in by code (read from the local mail catcher), gives a name, accepts, and the owner sees that name; and the same flow by link for a board invite. Verify with `npm run test:e2e`.
- [x] 6.2 Check the sign-in screens and the email in light and dark, at 320px wide, and in Arabic; verify by screenshots on the preview.
- [x] 6.3 Review the privacy page for email sign-in (the typed address is stored, the sign-in email is sent by Papelito) in en/es/ar; verify the page states it.

## Workflow follow-up

- Set up email sign-in on the production Supabase project with Phase 1 production setup (backlog task 5), then run backlog task 10 (every invite end to end with email sign-in).
- Update the `user-auth` main spec's Purpose, which says people are identified "through their Google account", when archiving.
- Archive the change after review.
