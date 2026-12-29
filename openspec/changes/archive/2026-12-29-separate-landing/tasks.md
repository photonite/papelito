## 1. Landing page at `/`

- [x] 1.1 Add `src/app/landing/page.tsx` (design.md Decision 2): wordmark with tagline, a Sign in link in the header and a primary Sign in button to `/login`, the install link (`data-testid="landing-install"`, hidden in the installed app), `Intro`, the privacy note and the footer; title per Decision 3; messages in `messages/{en,es,ar}.json` with voseo in Spanish. Verify typecheck, lint and the i18n test pass
- [x] 1.2 In `src/proxy.ts`, rewrite a signed-out `GET /` to `/landing`, and redirect a direct `GET /landing` to `/` (design.md Decision 1); verify with tests in `src/proxy.test.ts`: signed out `/` is rewritten and keeps its address, signed in `/` is untouched, `/landing` redirects to `/`, and signed-out todo links still go to `/login?next=…`

## 2. Sign-in page on its own

- [x] 2.1 Reduce `src/app/login/page.tsx` to the wordmark, the error notes, the sign-in options, the privacy note, `LanguageLinks`, `ThemeSwitch`, a "What is Papelito?" link to `/` and the footer, with the title "Sign in · Papelito" in each language (design.md Decisions 2 and 3); verify typecheck, lint, the i18n test and the login unit tests pass

## 3. Tests and check

- [x] 3.1 Move the e2e checks that open `/login` for the install link to `/`, and add an e2e test for the landing page: signed out `/` shows the sample board and a Sign in button that opens `/login`, `/login` shows the sign-in options without the sample board, and its link returns to `/`. Find out why `install.spec.ts:42` fails on main and fix it if the cause is in that test; verify the new and moved tests pass
- [x] 3.2 Check in the browser on the local stack, in English and Arabic and in light and dark: the landing page and the sign-in page on a phone and a desktop, and a signed-out todo link landing on the sign-in page and then on the todo; verify with screenshots
- [x] 3.3 Run the unit tests, typecheck, lint and the e2e suite; verify they pass, apart from failures that also happen on main
  - Full run: 111 passed. `board-sharing.spec.ts:9` also fails on main. `board-search.spec.ts:63` and `inline-edit.spec.ts:327`/`:338` failed once on a doubled header while streaming under load, the race `waitForSingleHeader` exists for; both files pass in full on their own (19 of 19).
