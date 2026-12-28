## Context

The name "todo-max" appears in about 20 files: the page title, login heading, footer, loading skeleton, privacy page, en/es/ar messages (pitch, privacy, email subjects and footer), the email layout and its `cid` suffix, the README and six main specs. The icon is a yellow sticky note with a checkmark. The app is deployed on Vercel; production is migrated by pushing to `main`.

## Decisions

**D1. Name: Papelito.** Chosen for its warmth and because it names the object (a small piece of paper) in the language the app leans on. Known risks, accepted for the test phase:
- A Brazilian rolling-paper brand uses the name, so searches will mix results.
- "Papelito" is slang for a drug wrap in parts of Latin America. An Argentine speaker found the name fine and validated the Spanish copy.
- The app Papelzinho (Portuguese) is nearly identical.
Fallbacks if the preview feels wrong: Fijate, Anota, Recado.

**D2. One source for the name.** Add a small module (for example `src/lib/brand.ts`) exporting the name and an identifier-safe slug. Messages take the name as an interpolation value (`{app}`) so en/es/ar never hard-code it. The email `cid` suffix uses the slug. Renaming later is then one edit plus a rebuild.

**D3. Logo.** A smiling yellow sticky note with an orange header band and a curled corner, pinned with a red pin, with a blue and a pink note stacked behind it (the same three colors as the sign-in page). It follows the reference the user supplied, minus its checkmark: the smile stays, the check goes, so the mark does not read as a todo list. The favicon's viewBox is cropped to the drawing so it fills a tab. The wordmark is the mark beside the name in the existing hand font. Tab, apple-touch icon and the sign-in and invitation pages draw the same shape; emails keep a text wordmark for now (see tasks).

**D4. Preview-first rollout.** Work on a branch, deploy a Vercel preview, and use `papelito.vercel.app` by renaming the Vercel project. No push to `main`, no new domain, no migration. Production keeps the old name until the name is confirmed. Outcome: production now runs at `mipapelito.com` (see D5).

**D5. What waits for confirmation.**
- Custom domain. Decided: `mipapelito.com`, registered on Cloudflare at $11.17 a year. `papelito.com` belongs to the rolling-paper brand, `papelito.app` is listed at $25,000, `papelito.co` costs $100 a year and `papelito.io` $50 a year at renewal. The domain was misused as a gambling redirect in 2022; before buying, Spamhaus, Google Safe Browsing and VirusTotal showed nothing, and the Wayback Machine had nothing after 2022. `www` redirects to the bare domain. Invitation links are token-based, so old links keep working when the domain changes if the old one keeps redirecting.
- Google OAuth consent screen. Done: renamed to Papelito with `hola@mipapelito.com` as the support email. With the two contacts scopes removed, Google requires no verification, since `drive.file` is not sensitive. Contact search stays off until those scopes pass Google's sensitive-scope review.
- Sender name and address for emails. Done: `Papelito <notificaciones@mipapelito.com>` through Resend, with SPF, DKIM and DMARC (`p=none`); `hola@` forwards through Cloudflare Email Routing.
- Done: GitHub repository `photonite/papelito`, package `papelito` and local Supabase `project_id` `papelito`. Internal Postgres setting names (`todo_max.handover`, `todo_max.kind_change`) stay, since they live in applied migrations.

**D6. Positioning copy.** From "a todo list" to "boards of notes and todos you keep for yourself and share with people". Final taglines for en/es/ar are drafted in the tasks and reviewed by the user.

**D7. Invitation pages say who shared and what.** A todo invitation already returns sender, title, description and due date to a signed-in visitor. A board invitation returned only a state, so a migration (`20261219200000_board_invitation_details.sql`) makes `get_board_share_preview` also return the board's name and color and the owner's name and photo, in the `available` state only (signed in, and allowed by the invitation or link). Signed-out, wrong-account, member and unavailable states still carry nothing. An invitation does not record who sent it, so the board's owner is named. This reverses the earlier rule that the preview reveals no board details; the database tests are updated to the new rule. It runs on production when this reaches `main`.

**D8. Sample board from the app's own parts.** The landing and invitation pages show the real card and people-tag components, made inert, on a cork surface the visitor can restyle. Sticker frames keep to the right corner and a title gets right padding so it never runs under one, which also fixes real Arabic cards.

## Risks / Trade-offs

- Search visibility starts low and the rolling-paper results will compete.
- A rename of messages in three languages needs a native read, especially the Arabic text around a Latin-script name.
- Some existing tests assert the old name; they are updated with the rename.

## Open Questions

- Final tagline wording in en/es/ar.
- Whether to show the mark in emails as an attached image.
