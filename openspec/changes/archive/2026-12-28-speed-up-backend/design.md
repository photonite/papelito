# Design

## Context

See proposal.md (Why) and `baseline.md` for the measurements. Constraints:

- Each call from the server to Supabase (Auth or PostgREST) costs from tens of milliseconds to several seconds, depending on how loaded the Free project is.
- Some reads are slow inside Postgres despite the tiny data. `todo_overview()` (mean 821 ms) calls `people_shown_on()`, `manages_todo()` and `board_people_on()` for each visible card. The `todos` select policy calls `owns_todo()` or `is_recipient()` for each row, and `profiles` calls `is_connected()` for each row. Each helper walks `lineage()` or `subtree()` and scans boards with `board_role()`, so the same work repeats row after row.
- The `(app)` layout renders `BoardList` (the `@list` slot) and `Flags` in the same request. Each one calls `requireUser()`, which calls `getUser()`, and each fetches its own copy of boards, preferences, todos, `todo_overview`, placements, positions, shared boards, shared cards, sorts, members, profiles and focus.
- `BoardList` waits for its 16 queries, then runs `buildNotices` (a query, then `loadMentions`), then `loadMentions` again for the board.
- Saves authenticate with `authorizeSave()`, which calls `getUser(token)`. That is one Auth call before any work.
- Access is enforced by RLS on every PostgREST call. Nothing in this design moves authorization out of the database.

## Goals / Non-Goals

**Goals:**
- `todo_overview()`, the `todos` select and the `profiles` select each well under 50 ms per call for a user on the noise data, measured with `explain analyze`.
- Fewer Supabase calls per reload (from about 37) and per reminder save (from 4), with the same data and the same errors.
- No call waiting on another unless it needs the other's result.

**Non-Goals:**
- Showing changes before the server confirms them, or replacing `router.refresh()`. That belongs to "instant interactions".
- Caching across requests. Every request still reads fresh data.
- Realtime (`realtime.list_changes`). It has the largest share of database time, but it costs about 0.5% of one CPU.
- The time zone triggers. They are not in the slow-query list.
- Choosing the Supabase plan or compute size. That is the user's decision, and it is independent of this change.

## Decisions

### 1. Count calls as the measure

Count the Supabase calls made by one reload of `/` and by one reminder save, using the local Supabase gateway's access log (`docker logs` of the local Kong or gateway container, counting the lines written during the action). Run this before and after each group. Call counts do not depend on how loaded Supabase is, unlike timings. Production timings are still taken once at the end. Alternative: a fetch counter built into the app. That was rejected because it adds code only to measure.

### 1b. Access work once per call, not once per row

Add set-returning helpers that compute the viewer's reach a single time: `private.visible_todos()` (the ids the viewer can see, with what they can manage) and `private.connected_people()` (the user ids they are connected to). Both are `stable security definer`. Rewrite them as follows:
- `todo_overview()` builds people, `manages` and board people for all visible cards in set-based queries joined on those helpers, instead of calling three functions per card;
- the `todos` select policy becomes `id in (select private.visible_todos())` (or the same check over its output), so Postgres evaluates the helper once per statement as an initplan;
- the `profiles` select policy becomes `id = (select auth.uid()) or id in (select private.connected_people())`;
- `get_deletable_cards()` gets the same treatment if its plan shows the same per-row pattern.

The old per-row helpers (`owns_todo`, `is_recipient`, `is_connected` and the rest) stay unchanged. RPCs and write policies call them for single rows, and `supabase/tests/access_sets.test.sql` uses them as the reference that the new sets must match for every person.

Each rewrite must give exactly the same rows as before. The existing pgTAP access tests are the contract. Before any rewrite, add a test for any path they miss: owner, member, shared-board guest, board admin, people on a card placed on a shared board, and subtasks under each. Alternative: add indexes and keep the per-row helpers. That was rejected because the per-row board scan does not depend on the row, so no index removes the repetition.

### 2. `getClaims()`, once for each render

`requireUser()` uses `getClaims()` and is wrapped in React `cache()`, so `BoardList`, `Flags` and the pages under them share one check within a request. It returns `{ supabase, user }` with `user` built from the claims (`id` from `sub`, plus `email`). Any caller that reads more than that gets what it needs from `profiles`, or from the claims if they carry it. The proxy uses `getClaims()` while keeping the cookie refresh and redirects. `authorizeSave()` uses `getClaims(token)`, and keeps its 401 for a bad or expired token and its 503 when verification cannot finish.

This trusts the same JWT signature that PostgREST already trusts for every query, so nothing that was protected becomes reachable. Signing out clears the cookies, as before.

Alternative: keep `getUser()` and only add `cache()`. That would still leave one Auth call per page render and one per save.

### 3. Identical requests, merged by Next

Next merges identical GET requests within one page render (seen in group 2 with the two `GET /auth/v1/user`). React `cache()` did not merge calls between `BoardList` and `Flags` with `cacheComponents` on. So the shared reads are made identical instead:
- `BoardList` and `Flags` use the same column constants for `todos` (`TODO_COLUMNS`), `board_cards` and `board_preferences`;
- `todo_overview` and `get_shared_boards`, both `stable`, are called with `{ get: true }`, so PostgREST takes them as GET and Next merges them too.

Queries only one of them needs stay where they are.

Alternatives: a shared `loadAccount()` with `cache()` (rejected, because it did not merge here), or passing data from the layout as props (rejected, because `@list` is a parallel route slot that the layout cannot hand data to).

### 4. Card-detail read rules over the visible set, and the slow steps started together

The read rules of `todo_members`, `todo_assignees`, `todo_attachments`, `todo_entries` and `todo_activity` used the per-row `owns_todo(todo_id) or is_recipient(todo_id)` check, which `access_sets.test.sql` proves equal to `todo_id in (select private.visible_todos())`. They move to the set form. This matters most for unfiltered reads such as `BoardList`'s comments query, where the old check ran on every row in the database. Comment counts keep coming from that one small query; a view would still run the per-row check. `buildNotices` and the board's `loadMentions` run alongside each other. The notices' mention lookup needs the comments query's result first, so the two lookups stay separate calls.

### 5. Reminder save in fewer calls

`saveReminderMutation` reads the person's reminders as an embed of the card read (`reminders(id)`), which their policy already limits to the person's own, instead of a second query. The card read stays: `parseReminder` checks the reminder against the card's date, time, repeat and occurrences, and returns the error keys the client shows. With `getClaims()` (decision 2) the save makes 2 calls in production: the card read and the write.

## Risks / Trade-offs

- [A rewritten rule or `todo_overview()` shows or hides a row the old one did not] → pgTAP access tests, with the missing paths added first, must pass unchanged on the noise data. Also compare the old and new `todo_overview()` output for every user of the noise data in a test.
- [A set-returning helper is slower for single-row callers] → the per-row helpers stay for single-row use. Only the list reads use the sets.

- [`getClaims()` still makes a network call because the project uses a symmetric JWT secret] → check the signing keys first. Switching to asymmetric keys in the Supabase dashboard is done before deploying decision 2.
- [A revoked session works until its access token expires] → PostgREST already accepts such a token for every query, so the exposure is the same as now. Token lifetime stays at the default.
- [`loadAccount()` selects more columns than one caller needs] → the tables are small. One wider query costs less than two narrow calls.
- [A reminder error key changes because the check moved to the database] → the reminder unit tests and `e2e/reminders.spec.ts` cover each error key.
- [The call counts drop, but production stays slow on bad days] → that remains Supabase's per-call cost. Report it with the final timings, and leave the compute decision to the user.

## Migration Plan

Deploy each group on its own. The access rewrites (decision 1b) are forward migrations that replace functions and policies. To roll one back, add a migration that restores the previous body, which is kept in the earlier migration. Decision 2 needs the asymmetric signing keys first. The comment-count view or RPC is an additive migration, rolled back by dropping it after reverting the code. Everything else is a code revert.
