## Why

Only Google accounts can sign in, so anyone invited to a board or todo without one cannot join. That is the weakest step of the sharing loop Papelito's growth depends on, and the pilot groups planned for launch (Argentine and Arabic-speaking households) will include people without Google accounts. Email sign-in is a launch must in the 2027 roadmap.

## What Changes

- Offer email sign-in beside "Continue with Google" on the sign-in page and on both invitation pages (`/s/[token]`, `/board-invite/[token]`).
- One email carries both a sign-in button (link) and a 6-digit code. The link works when opened in another browser or on another device; the code lets someone stay in the installed app or switch devices by typing it.
- The return path (a share, board invite or todo URL) survives sign-in by email, as it does for Google.
- Papelito sends the sign-in email itself, in the person's language and in the same sticky-note style as its other emails, rather than Supabase's single-language template.
- A person who signs in for the first time without a name from Google is asked once "What should we call you?" before reaching any page. Names are trimmed, cannot be blank and are capped at 60 characters, for every account.
- Not in this change: renaming oneself later (for anyone), Apple sign-in, passwords, merging two accounts that differ only by Gmail dots (`a.b@gmail.com` and `ab@gmail.com` stay separate accounts; invites still match both).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `user-auth`: sign-in by email link or code beside Google; the first-sign-in name step; name limits; the return path for email sign-in.
- `email-design`: the sign-in email, which has no todo, presents its code on a default-color sticky note.
- `todo-sharing`: a signed-out visitor to an invite or link is offered both ways to sign in, not only Google.
- `public-pages`: the landing page shows both sign-in options.
- `installable-app`: signing in from the installed app by code keeps the person in the app.

## Impact

- Code: `src/app/login/` (email form and code screen beside `google-button.tsx`), a new `/auth/confirm` route beside `src/app/auth/callback/`, a new `/welcome` name page, `src/proxy.ts` (the name gate), a new route for Supabase's Send Email hook, a new email in `src/lib/email/`, `src/app/s/[token]/page.tsx`, `src/app/board-invite/[token]/page.tsx`, and en/es/ar messages.
- Database: one migration capping `private.display_name_from` at 60 characters.
- Supabase project settings (dashboard, not in the repo): enable email sign-in, register the Send Email hook and its secret, allow the `/auth/confirm` redirect URL. A new server secret for the hook.
- Email volume: sign-in emails share Resend's free plan (100 a day) with notifications.
- Privacy page: email sign-in stores the address the person types, as Google sign-in does today; review the wording.
