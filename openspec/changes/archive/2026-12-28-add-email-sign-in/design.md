## Context

See proposal.md for why. Today sign-in is Google OAuth only:

- `src/app/login/google-button.tsx` stores the return path in a 10-minute `RETURN_COOKIE`, then calls `signInWithOAuth` (PKCE).
- `src/app/auth/callback/route.ts` exchanges the code and redirects to `safeReturnPath(cookie)`, or to `/login?error=signin`.
- `src/proxy.ts` reads JWT claims on every request (`getClaims()`), redirects signed-in visitors away from `/login`, and sends signed-out visitors on todo paths to `/login?next=...`.
- `GoogleButton` is used on `/login`, `/s/[token]` (twice) and `/board-invite/[token]`.
- Invites match `auth.users.email` (confirmed) with `private.canonical_email`, independent of the sign-in method.
- `private.sync_profile()` copies `display_name_from(raw_user_meta_data)` (`full_name`, then `name`, else "Someone") into `profiles` on insert and on metadata update. `profiles` is read-only to users.
- App emails go through `src/lib/mail.ts` (`SMTP_URL`, `MAIL_FROM`) with `renderLayout` from `src/lib/email/layout.ts`; `src/lib/sharing/invite-email.ts` is the pattern to follow. `src/app/api/notifications/send/route.ts` shows the shared-secret check.
- Local Supabase auth settings are in `supabase/config.jsonc`; production ones are set in the hosted dashboard.
- Verified on the local stack (task 1.1): the hook receives `email_data.token`, `token_hash` and `redirect_to` with its query intact; `token_hash` (plain or `pkce_`-prefixed) verifies in any browser without the code verifier; signing in by email with a Google account's address signs into that same user; a wrong and an expired code give the same `otp_expired` error; a new address also arrives as `magiclink`.

## Goals / Non-Goals

**Goals:**
- One sign-in email that works by link on any device and by code in the installed app.
- Keep one return-path mechanism (`safeReturnPath`) for both methods.
- No new npm dependency.

**Non-Goals:**
- A settings page for the name. The `/welcome` page is written so it could later be opened from the account menu, but nothing links to it.
- Custom rate limiting or code expiry: Supabase's own limits apply.

## Decisions

### 1. `signInWithOtp` with a `token_hash` link, not the PKCE link

The browser calls `signInWithOtp({ email, options: { emailRedirectTo: <origin>/auth/confirm?next=<path>&lang=<locale>, shouldCreateUser: true } })`. Our own email builds the link as `/auth/confirm?token_hash=<hash>&type=email&next=<path>`, and the route calls `verifyOtp({ token_hash, type: "email" })`, which sets the session cookies on whatever browser opens it.

- Why: the PKCE link needs the code verifier cookie of the browser that requested it, so it fails when the email opens in another browser (WhatsApp's in-app browser, then Gmail opening the default browser) or on another device. That is the main invite path.
- Alternative: the default PKCE link through `/auth/callback`. Rejected for that reason.
- The return path travels in the link (`next`), still passed through `safeReturnPath`, instead of `RETURN_COOKIE`, for the same reason. `/auth/callback` stays as is for Google.

### 2. The code screen calls `verifyOtp({ email, token, type: "email" })`

After the request, `/login` shows "Enter the code we sent to <email>" with the same `next`. Verification runs in the browser client, which stores the session in the same cookies as Google sign-in, then the page does a full load of `next`, as every account change in the app does (the page's saves belong to the account it was loaded for). The email address is kept in the page state, not a cookie.

Both the request and the code run in the browser, not in server actions, like Google sign-in: Supabase limits sign-in requests and code checks per IP address, and from the server every visitor would share the app's address, so one busy hour or one attacker guessing codes would lock everyone out.

### 3. Papelito sends the email through Supabase's Send Email hook

A new route, `src/app/api/auth/send-email/route.ts`, receives Supabase's hook (`user.email`, `email_data.token`, `token_hash`, `redirect_to`, `email_action_type`), verifies it, renders the sign-in email with `renderLayout`, and sends it with `createTransport(SMTP_URL)`, like `invite-email.ts`.

- Signature: Standard Webhooks headers (`webhook-id`, `webhook-timestamp`, `webhook-signature`), HMAC-SHA256 of `id.timestamp.body` with the base64 secret after `v1,whsec_`, compared with `timingSafeEqual`, and a 5-minute timestamp window. About 15 lines with `node:crypto`, so no `standardwebhooks` dependency. Secret in `SEND_EMAIL_HOOK_SECRET`.
- Language: read from `lang` in `redirect_to`, checked with `isLocale`, falling back to `DEFAULT_LOCALE`. The hook does not see the visitor's cookies or headers, so the request page puts the current locale into the redirect.
- Only `email_action_type` values for sign-in and sign-up (`magiclink`, `signup`) are handled; others get the same sign-in email, because email sign-in is the only email flow Supabase sends for Papelito. Any failure returns a non-2xx so Supabase reports the error to the request, and the form shows "Couldn't send the email".
- Alternative: point Supabase's SMTP at Resend and edit its template in the dashboard. Rejected: one template for all three languages, outside `email-design`, and not reviewable in the repo.
- The route is under `/api/`, so `src/proxy.ts`' matcher still refreshes cookies for it. That is harmless; add it to the matcher's exclusions with the other machine routes.

### 4. The name step is a proxy gate on `user_metadata.full_name`

`src/proxy.ts` already has the claims. When a signed-in user's `user_metadata` has neither `full_name` nor `name`, a GET to any page other than `/welcome`, `/privacy`, `/auth/*` and `/api/*` redirects to `/welcome?next=<path>`. `/welcome` asks "What should we call you?", calls `supabase.auth.updateUser({ data: { full_name } })` in a server action, refreshes the session so the new claims are in the cookie, and redirects to `next`.

- Why the proxy: invitation pages (`/s/...`, `/board-invite/...`) are outside `(app)`, and someone may close the tab during the step; one check covers both cases with no extra request.
- Why user metadata: the existing trigger already copies it to `profiles`, so there is no new table, policy or write path.
- Google users always have `full_name`, so they never see the step.

### 5. Name limits in the database

User metadata is writable by its owner, so the limit is enforced where it becomes a profile: a migration replaces `private.display_name_from` with `left(btrim(...), 60)`, still falling back to "Someone" when blank. The `/welcome` form also trims, requires a non-blank value and sets `maxlength=60`, for a friendly error. The rule applies to Google names too.

### 6. One sign-in block for every page

A `SignInOptions` client component (email form, code screen, Google button) replaces `GoogleButton` on `/login`, `/s/[token]` and `/board-invite/[token]`, with the same `returnTo` prop. `GoogleButton` stays as its child.

## Risks / Trade-offs

- [Supabase auto-links a Google identity and an email identity with the same confirmed address into one user] Expected from Supabase's automatic identity linking; verify with the local stack before building the name gate (task 1.1). If it does not, the same person could have two accounts. Then stop and decide.
- [The hook payload or `redirect_to` differs from what is assumed here] Verify with the local stack first (task 1.1) and log one payload.
- [A link opened in the browser while the person uses the installed app signs in the browser, not the app] That is why the code exists; the email says "or enter this code".
- [Email providers prefetch links (link scanners) and use up the one-time link] `verifyOtp` runs only on GET to `/auth/confirm`. If scanners turn out to burn links, the fallback is a confirm page with a button that posts. The code still works.
- [Sign-in emails eat Resend's 100-a-day free limit] Fine at Phase 1 volume; the roadmap already moves to Resend Pro at Phase 2.
- [Gmail dot variants create two accounts] Accepted; out of scope.
- [Names are no longer controlled by Google] Capped at 60 characters and inert in emails already (`userText`); in the UI they are rendered as text by React.

## Migration Plan

Production is not live yet (main deploys are off), so there is no rollout flag.

1. Locally this is in `supabase/config.jsonc` (with `SEND_EMAIL_HOOK_SECRET` in `.env.local`). In the production Supabase dashboard, as part of Phase 1 production setup: enable the email provider, register the Send Email hook at `<APP_URL>/api/auth/send-email` with its secret, and add `<APP_URL>/auth/confirm` to the redirect allowlist. Set `SEND_EMAIL_HOOK_SECRET` in Vercel.
2. Merge the migration (name cap) and the code.
3. Test every invite end to end on the preview (Phase 1 backlog task 10).
4. Rollback: disable the email provider in Supabase; the form's request then fails with its "Couldn't send the email" message, and Google sign-in is unaffected.
