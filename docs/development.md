# Development

## Database

Schema and row-level security policies live in `supabase/migrations/`.

- Create a migration: `npx supabase migration new <name> < /dev/null`, then edit the new file
- Rebuild the local database from the migrations (deletes local data): `npx supabase db reset`
- Apply new migrations to your local database, keeping its data: `npx supabase migration up`
- Run the database tests, including the access tests: `npm run test:db`. Each test checks only the rows it makes, so they pass on a local database that holds other data. To check a new test stays that way, load some other people's data first with `npm run test:db:noise` (CI does this on every release).

## Checks

```sh
npm run lint
npm test          # unit tests
npm run test:db   # database tests, needs Supabase running
npm run build
npx playwright test e2e/notes.spec.ts   # one browser suite while working: dev server, one worker
npm run test:e2e:full                   # every browser suite before a commit: one production build, four workers
```

The browser suites read `.env.local`, which must point at the local Supabase. They make their own throwaway users, so they need no signed-in session.

## Bundle size

What each page sends to the browser before any lazy loading, gzipped. Search, the board list and the header live in the `(app)` layout, so they're counted in `/`, `/b/[id]` and `/t/[id]`.

```sh
npx next analyze --output --snapshot <name>     # writes .next/diagnostics/analyze, no app build needed
node scripts/bundle-size.mjs <name>             # the table below
node scripts/bundle-size.mjs <name> --top /b/[id]   # the largest modules on one route
```

Sizes add up each module gzipped on its own, so they run slightly high. Compare them with each other, not with the network tab.

| Route | JS before | JS after | CSS before | CSS after |
|---|---|---|---|---|
| `/` | 434.2K | 357.5K | 26.2K | 26.2K |
| `/b/[id]` (board) | 434.2K | 357.5K | 26.2K | 26.2K |
| `/t/[id]` (open card) | 456.6K | 379.9K | 26.2K | 26.2K |
| `/login` | 403.6K | 326.9K | 26.2K | 26.2K |

Measured 2026-12-26 in `measure-and-trim-bundle`. What moved and what didn't:

- The Supabase client (auth, realtime, storage, the `buffer` polyfill) was 76.7K on every page. Its five browser users now load it with `import()` inside the effect or click handler that uses it, so it arrives after the page has drawn. Keep new browser uses of `@/lib/supabase/client` that way: one static import puts it back on every page.
- The line art (`art/line.tsx`) is 1.5K on the board, so splitting it isn't worth it.
- The OpenMoji code list (12.3K), `@dnd-kit` (12.6K) and the message parser behind translations (5.5K) are needed to draw the first frame, so they stay.
- CSS: two rules no element used were deleted. Every feature file is also used outside the `(app)` routes, by the login page's demo board or the root layout, so none moved to a route layout.
