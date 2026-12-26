# Tasks

## 1. Measure

- [x] 1.1 Run `npx next build` and `npx next analyze`, and record first-load JS and CSS for the board, the open card, search and login in a table in `docs/development.md` under "Bundle size". Verify: the table is filled in, and the doc names the commands used.
- [x] 1.2 List the ten largest modules in the board page's client graph, with their sizes and which import pulls each in. Verify: the list is in the PR description and names each module's importer.
- [x] 1.3 Take screenshots of the board, the open card, search and login in light and dark themes as the visual baseline. Verify: eight images saved with the PR.

## 2. Cut JavaScript in order of measured size

- [x] 2.1 For the largest proven cost: if it's the Supabase client, replace the static import in each of its five client components with a dynamic `import()` inside the effect or handler that already calls `createClient()`. That means on mount, after idle, for the operation provider, live refresh, notifications and the timeline, and on click for Google sign-in. Verify: the client is gone from the first-load JS of every page, login included, the board page's first-load JS drops by the amount recorded, and the browser suites covering sign-in, sign-out, live refresh and notifications pass.
- [x] 2.2 Only if task 1.2 puts the art over about 5K on the board page: change `scripts/import-art.mjs` so drawings can be imported one at a time, rerun it, and update the 15 importers. Otherwise, record the measured size and skip this task. Verify: the art output diff changes only how drawings are exported, the board page's JS drops, and the screenshots match the baseline.
- [x] 2.3 Repeat for any other module in the top ten that's over about 5K and not needed at first paint. Verify: each cut's before and after numbers are in its commit message, and the covering suites pass.

## 3. Trim CSS

- [x] 3.1 Find unused rules in the feature files under `src/app/styles/` with the browser's coverage tool on the main screens, plus a code search for each selector (including dynamic prefixes such as `note-`, `surface-` and `data-color`). Delete the rules confirmed unused. Verify: the screenshots match the baseline across note colours, papers and frames, and `npm run test:e2e:full` is green.
- [x] 3.2 For each feature file used by only one route, where no other file overrides its selectors, move its `@import` from `globals.css` to that route's layout. Verify: the CSS other routes load gets smaller, the screenshots of the affected route match in both themes, and the e2e suites are green.

## 4. Record the result

- [x] 4.1 Update the "Bundle size" table with the after numbers next to the before ones, and add the command for measuring again. Verify: the doc shows both columns, and the full test run (quick checks, `test:db`, `test:e2e:full`) is green.
