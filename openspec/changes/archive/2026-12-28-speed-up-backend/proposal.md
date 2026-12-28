# Proposal

## Why

The app is slow in production and fast locally. Production measurements (see `baseline.md`) show two costs that add up, on a Free Supabase project where every service shares one small machine:

- **Heavy reads.** With only 88 todos, `todo_overview()` averages 0.8 s per call (up to 7 s). The `todos` selects take 0.1–0.4 s and the `profiles` select 0.13 s. The access helpers behind them (`people_shown_on`, `manages_todo`, `board_people_on`, `owns_todo`, `is_recipient`, `is_connected`) run once per row, and each one walks card ancestry and checks boards.
- **Many calls.** A board reload makes about 37 Supabase calls: `getUser()` in the proxy, once more in `BoardList` and once more in `Flags`; 16 queries in `BoardList`; 15 in `Flags`, with `todo_overview` and `todos` run a second time; then notices and mentions, one after the other. A reminder save makes 4 calls one after another. Each call to the API sometimes takes 1–4 s on its own.

A measured reminder save took 4.7 s, and the reload after it streamed for 29.6 s.

## What Changes

- Make the heavy reads cheap: `todo_overview()`, the `todos` select policy, the `profiles` select policy and `get_deletable_cards()` work out the viewer's visible cards, people and roles once per call, not once per row. The rows returned and the access decisions stay the same.
- Verify sessions with `getClaims()` instead of `getUser()` in the proxy, `requireUser()` and `authorizeSave()`, and check the session once per render instead of in every component.
- Load the account's board data once per render, shared by `BoardList` and `Flags`, so `todo_overview` and `todos` run once per reload.
- Count comments in the database instead of fetching every comment row, and start notices and mentions together with the rest of the load instead of after it.
- Cut the calls one after another in the reminder save.
- Measure each step by Postgres time per call (`explain analyze`, slow-query table) and by the number of Supabase calls per reload and per save.
- Not in this change: the screens, and how they update after a save (the follow-up "instant interactions"); Realtime, which has the largest share of database time but costs about 0.5% of one CPU; and the time zone check, which does not appear in the slow-query list.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. Behavior does not change: the same data is shown to the same people, the access rules allow and refuse the same rows, and the errors are the same. The change sets `skip_specs: true`.

## Impact

- Database: migrations that replace `public.todo_overview()`, `public.get_deletable_cards()`, the `todos` and `profiles` select policies and the helpers they rely on, plus a comment-count view or RPC. The pgTAP access tests in `supabase/tests/` must pass unchanged.
- Server code: `src/proxy.ts`, `src/lib/auth.ts`, `src/lib/form-operations/save-request.ts`, `src/app/(app)/board-list.tsx`, `src/app/(app)/flags.tsx`, `src/app/(app)/notices.ts`, `src/lib/mentions-load.ts` and `src/lib/todos/reminder-mutations.ts`.
- Supabase project: `getClaims()` verifies a session without a network call only when the project uses asymmetric JWT signing keys. If it does not, switching is a dashboard step.
- No new dependencies. No changes to the API or the screens.
