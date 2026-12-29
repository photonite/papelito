## Context

`/login` (`src/app/login/page.tsx`) renders the wordmark, the sign-in options, the install link, `Intro` (the sample board, the three notes on what Papelito is for, the language links and the color-mode switch) and the privacy note. `/` is the boards page in the `(app)` group; for a signed-out visitor `requireUser()` (`src/lib/auth.ts`) redirects it to `/login`, and `src/proxy.ts` sends signed-out todo links to `/login?next=…`. `Intro` is also used by the invitation pages. See proposal.md for why.

## Goals / Non-Goals

**Goals:**
- `/` serves two pages by session, with no change to the boards page or its layout.
- The sign-in page keeps everything it needs to work on its own: the error notes, `next`, the passkey autofill.

**Non-Goals:**
- New landing copy. The landing page reuses today's words and sample board.
- Changing where links that need an account send a signed-out visitor.

## Decisions

### 1. The proxy serves the landing page at `/` for a signed-out visitor

For a signed-out `GET /`, `src/proxy.ts` answers with `NextResponse.rewrite` to a `src/app/landing/page.tsx` route, so the address stays `/`. A direct visit to `/landing` redirects to `/`, so the page has one address. A signed-in `/` is untouched.

- *Alternative:* render the landing page from `(app)/page.tsx` when there is no user. The `(app)` layout and its `@list` slot are built for a signed-in person and would each need a signed-out branch.
- *Alternative:* a route group such as `(public)/page.tsx` beside `(app)/page.tsx`. Two groups can't both own `/`.

### 2. `Intro` stays whole for the landing and invitation pages; the sign-in page takes only its choices

The landing page renders the wordmark, a "Get started" button to `/login`, solid like Continue with Google so it is the one thing to do on the page, the install link, `Intro`, the privacy note and the footer. The header area also carries a smaller Sign in link for people who already know the app. The sign-in page renders the wordmark, the sign-in options, the privacy note, `LanguageLinks` and `ThemeSwitch` (the two choices `Intro` holds), a "What is Papelito?" link to `/` and the footer.

### 3. Each page gets its own title

The landing page's `<title>` is the product name with its tagline. The sign-in page's becomes "Sign in · Papelito", in each language.

## Risks / Trade-offs

- [The rewrite runs on every signed-out `GET /`] → The proxy already reads the session for every request, so the rewrite adds no extra round trip.
- [Links and tests that open `/login` expecting the introduction or the install link] → The e2e tests that do so move to `/`. The install page and the footer keep their own links.
- [The passkey autofill request starts as soon as the sign-in page loads] → It is unchanged. Now it only starts when someone has chosen to sign in, which is when it helps.
