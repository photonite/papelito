## Why

The sign-in page is also the landing page: the sample board, what Papelito is for, the install link and the sign-in options all share `/login`. Someone who only wants to sign in, for example from an invitation or a notification email, has to find the buttons among the introduction. Someone new opening `papelito` lands on a page titled for signing in.

## What Changes

- `/`, for a signed-out visitor, is the landing page: what Papelito is for, the sample board, the install link, the language and color-mode choices, and buttons to sign in, which open `/login`. Signed in, `/` shows the boards as now.
- `/login` shows only signing in: the wordmark, Google, email and passkey, the privacy note, the language and color-mode choices, and a link to the landing page for anyone who wants to know what Papelito is.
- Links that need an account (todos, invitations, shares) still take a signed-out visitor straight to `/login` and back to the link afterwards, never through the landing page.
- A signed-in visit to `/login` still goes on to where it was headed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `public-pages`: "Landing content" moves to `/` and points to the sign-in page instead of holding it; a new requirement describes the sign-in page on its own; "Visitor controls" covers the landing page, with the sample board's look tried there.
- `user-auth`: "Protected pages" changes so a signed-out visitor opening `/` sees the landing page instead of being sent to sign in, while still getting no todo data.
- `art-styles`: in "Origami avatars", the demo board scenario names the landing page, where the demo board now is.

## Impact

- `src/proxy.ts`: a signed-out `GET /` is served the landing page.
- New landing page route; `src/app/login/page.tsx` loses the introduction; `src/app/login/intro.tsx` stays shared with the invitation pages.
- `src/lib/auth.ts`: `requireUser()` still sends a signed-out visitor of other app pages to `/login`.
- `messages/{en,es,ar}.json`: the landing page's buttons and title, and the sign-in page's link back.
- `e2e/`: tests that open `/login` for the install link or the sample board move to `/`; `install.spec.ts:42`, which already fails on main, is looked at while it moves.
