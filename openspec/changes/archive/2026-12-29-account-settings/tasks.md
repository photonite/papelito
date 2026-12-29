# Tasks

## 1. Check Supabase behavior on the local stack

- [x] 1.1 Turn on `passkey`, `webauthn` (rp_id `localhost`, origins `http://localhost:3000` and `http://localhost:3100`; `127.0.0.1` cannot match rp_id `localhost`) and `enable_manual_linking`, and turn off `double_confirm_changes` in `supabase/config.jsonc`; verify `supabase start` comes up with them
- [x] 1.2 Sign in with a passkey and record the `amr` method name and timestamp in the JWT; verify whether `signInWithPasskey()` while signed in keeps the same user and refreshes `amr`, and whether `auth.passkey` can authenticate without replacing the session; note findings in design.md Decision 2
- [x] 1.3 Call `updateUser({ email })` and record the Send Email hook payload for `email_change` (which token, token hash and address fields go to the new address); verify whether Supabase sends an email-changed or identity-linked notification through the hook; note findings in design.md Decisions 4 and 5
- [x] 1.4 Sign in with Google after typing a name and after an email change; record whether `full_name`/`name`, custom metadata keys and the account email are rewritten; note findings in design.md Decision 7
- [x] 1.5 Verify whether a Google-only account can unlink its Google identity, and whether `max_enrolled_factors` limits passkeys; note findings in design.md Risks

## 2. Database

- [x] 2.1 Add `supabase/migrations/20270105100000_account_settings.sql` with the grant tables, `allow_passkey_enrollment`, `allow_email_change`, `remove_passkey`, `email_change_granted`, the passkey and email-change gate triggers, and the `security_notices` outbox with `claim_security_notices` (design.md Decisions 1, 3, 5); verified by `supabase/tests/account_settings.test.sql` and against the real auth server (a change with no grant is refused and sends nothing to the new address)
- [x] 2.2 In the same or a following migration, change `private.display_name_from()` to prefer `papelito_name`, backfill `papelito_name` from `full_name` for accounts with no Google identity, and refresh `profiles`; verify with a database test that a typed name survives a later `full_name` change and the 60-character cap still applies
- [x] 2.3 Not needed: task 1.3 found Supabase sends `email_changed_notification` and `identity_linked_notification` through the hook (design.md Decisions 4 and 5); verified by the captured payloads
- [x] 2.4 Give every account an `email` identity at its account email (backfill, plus a trigger when Google is an account's first identity), per design.md Decision 11; verify with a database test that a new Google-first user gets one, and on the local stack that switching Google keeps the account email

## 3. Name

- [x] 3.1 Make `saveName` write `papelito_name` and `hasName()` read it first; verify `src/app/welcome/actions.test.ts` and a new `user-name` test pass, including a blank and a 61-character name

## 4. Passkeys

- [x] 4.1 Not needed: `allow_passkey_enrollment`, `allow_email_change` and `remove_passkey` return false when proof is missing, and the page asks for a sign-in or passkey on false; verified by the database test's false cases
- [x] 4.2 Send the queued "passkey added" notices from `/api/notifications/send` through `claim_security_notices`; verify with a unit test next to the route's tests that a claimed notice is mailed to its address in its language
- [x] 4.3 Add passkey adding on the client (`allow_passkey_enrollment`, then `registerPasskey`, then rename it from the browser and platform; an old session goes to reauthentication; at 10 passkeys Add is hidden); verify in the browser on the local stack with a virtual authenticator
- [x] 4.4 Add passkey removal through `remove_passkey`, asking for a passkey confirmation when it returns false and the person has another passkey; verify in the browser on the local stack for each removal case in the `passkeys` spec
- [x] 4.5 Add the on-the-spot passkey confirmation on the client with the same-user check from design.md Decision 2; verify in the browser that confirming with another account's passkey signs out and shows an error
- [x] 4.6 Add the passkey button and conditional UI to the sign-in page, keeping the return path; verify in the browser on the local stack that signing in from a board invite lands on it, and that a cancelled prompt leaves the page usable

## 5. Email change

- [x] 5.1 Add the email change on the client (`allow_email_change`, then `updateUser({ email })`, showing a taken address and a missing passkey proof as their own messages); verify in the browser on the local stack for each `Change account email` refusal
- [x] 5.2 Route the Send Email hook by `email_action_type` (sign-in types to the sign-in email; `email_change` to the new address only when `email_change_granted` says so; notification types to their notices; anything else an error); verify with route tests, including a direct `email_change` with no grant sending nothing
- [x] 5.3 Accept `type=email_change` in `src/app/auth/confirm/route.ts`, refresh the session and land on the Account page; verify with a route test and in the browser
- [x] 5.4 Verify that after a change, invitations to the old address no longer match, invitations to the new address do, and notification emails go to the new address; verified by reading: every invitation match (`canonical_email(u.email) = canonical_email(invited_email)`) and `claim_due_emails` read the live `auth.users.email`, never the JWT's

## 6. Emails

- [x] 6.1 Add the email-change confirmation email in `src/lib/email/` (button, code on a default-color note, current address, validity, ignore line, plain-text part, en/es/ar); verify with tests next to `sign-in.test.ts`, including Arabic right-to-left with the code left-to-right
- [x] 6.2 Add the email-changed notice (new address partly hidden, time, how to report, no link or code) and the passkey-added and Google-connected notices; verify with tests that they hold no sign-in link or code and escape user text

## 7. Google

- [x] 7.1 Add connect, switch and disconnect on the Account page with manual linking, showing "already connected to another account" on refusal; verify in the browser on the local stack for each `Connect Google` scenario
  - Verified on the staging PR preview with a real Google account, not on the local stack.

## 8. Account page

- [x] 8.1 Add `src/app/account/page.tsx` (a page of its own, like `/welcome`, outside the board frame) (name form, account email and change flow, Google, passkeys with the backup suggestion, invitations line) linked from `account-menu.tsx`, with en/es/ar messages; verify in the browser that each section shows what the `Account page` scenarios describe
- [x] 8.2 Let `/login?reauth=1&next=/account` through the proxy's signed-in redirect, keeping `next` safe; verify with a proxy test and in the browser that reauthenticating returns to the Account page

## 9. Integration

- [x] 9.1 Run the full test suite, lint and typecheck; verify all pass
  - Passing except three that fail without this change: `email_details.test.sql` test 7 (the local database holds the `email-avatars` branch's function), and e2e `board-sharing.spec.ts:9` and `install.spec.ts:42` (both fail on a clean main).
- [x] 9.2 Walk the end-to-end flow on the local stack (email account, add two passkeys, change the email, connect then switch Google, sign in with Google, check the name and notices); verify every notice arrived in the local inbox
  - Verified on the staging PR preview with a real Google account, not on the local stack.

## Workflow follow-up

- Apply the hosted Supabase settings in design.md's Migration Plan step 3 during deploy.
- Archive the change after review.
