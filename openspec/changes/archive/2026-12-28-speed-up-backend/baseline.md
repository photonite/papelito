# Production baseline

Taken 2026-12-28 from project `xcbaoxtomcnvioaqctdq` (us-east-1), using `supabase inspect db outliers` and `table-stats` (read-only).

## 1.1 Top queries by total time (since the stats were last reset)

From the dashboard's slow-query table (Observability), covering every role. **This is the baseline to use.**

| # | Query (who runs it) | Calls | Mean | Max | Total | Share |
|---|---|---|---|---|---|---|
| 1 | `realtime.list_changes` (Realtime polling, supabase_admin) | 1,023,114 | 4.7 ms | 9.6 s | 4,811 s | 51.8% |
| 2 | `todo_overview()` | 2,517 | 821 ms | 7.2 s | 2,066 s | 22.2% |
| 3 | `profiles` select | 3,139 | 126 ms | 3.8 s | 397 s | 4.3% |
| 4 | `todo_overview()` (second entry) | 3,470 | 113 ms | 0.9 s | 392 s | 4.2% |
| 5 | `todos` select, `BoardList` columns | 1,932 | 195 ms | 1.6 s | 377 s | 4.1% |
| 6 | `todos` select, `Flags` columns (with `owner_id`) | 970 | 329 ms | 2.0 s | 319 s | 3.4% |
| 7 | `net.http_post` (the `send-notifications` cron tick) | 31,925 | 6.0 ms | 2.0 s | 191 s | 2.1% |
| 8 | `todos` select, `Flags` columns (without `owner_id`) | 1,086 | 114 ms | 0.7 s | 124 s | 1.3% |
| 9 | `todos` select, card screen (with reminders) | 275 | 373 ms | 1.7 s | 103 s | 1.1% |
| 10 | `get_deletable_cards()` | 585 | 136 ms | 2.6 s | 79 s | 0.9% |
| 11 | `todo_entries` select (every comment row) | 3,012 | 26 ms | 2.1 s | 79 s | 0.9% |
| 12 | `todos` select, card screen | 182 | 387 ms | 1.6 s | 71 s | 0.8% |

The `supabase inspect db outliers` output below misses the app's queries, so don't use it as the baseline:

| # | Query | Total | Calls | Mean | Share |
|---|---|---|---|---|---|
| 1 | `net.http_post(...)` with a vault secret: the `send-notifications` cron tick | 3 min 11 s | 31,925 | ~6.0 ms | 74.4% |
| 2 | pg_net: delete old rows from `net._http_response` | 36.8 s | 64,277 | ~0.57 ms | 14.3% |
| 3 | pg_net: drain `net.http_request_queue` | 9.8 s | 64,277 | ~0.15 ms | 3.8% |
| 4 | pg_net: insert into `net._http_response` | 4.0 s | 31,964 | ~0.12 ms | 1.6% |
| 5 | Dashboard: function introspection | 2.9 s | 18 | ~158 ms | 1.1% |
| 6 | Dashboard: table introspection | 2.0 s | 5 | ~403 ms | 0.8% |
| 7 | `cron.job_run_details` read | 1.4 s | 2 | ~693 ms | 0.5% |
| 8 | `net.http_post(...)` with the URL from the vault (another cron job) | 1.1 s | 39 | ~29 ms | 0.4% |
| 9 | Dashboard: extensions list | 0.8 s | 4 | ~192 ms | 0.3% |
| 10 | Dashboard: columns list | 0.7 s | 18 | ~38 ms | 0.3% |

(That output has none of the app's PostgREST queries.)

## Data size

| Table | Rows (estimated) | Sequential scans |
|---|---|---|
| todos | 88 | 2,729,853 |
| board_cards | 74 | 733,507 |
| todo_positions | 65 | 1,310 |
| notifications | 39 | 2,456 |
| todo_boards | 28 | 1,051 |
| boards | 3 | 2,002 |

The access helpers cause the large sequential-scan counts on `todos` and `board_cards`. Each scan is small, but they run many times per row.

## What this means

Even with this little data, the reads behind a board load are slow in Postgres, because the access helpers run once per row. `todo_overview()` averages 0.8 s, and the `todos` selects take 0.1–0.4 s. A reload runs each of them twice (once in `BoardList`, once in `Flags`). `pg_timezone_names` does not appear in the list. Realtime polling has the largest share, but it costs about 0.5% of one CPU, so it is not what slows the app.

## Request timings (2026-12-28)

From the browser, in production (Chrome DevTools, Timing tab):

| Request | Waiting for server | Total |
|---|---|---|
| `POST .../reminders` (save) | 4.70 s | 4.71 s |
| `?_rsc=` reload after the save | 0.97 s | 29.61 s |

Supabase measured directly from a dev machine, with the publishable key:

| Request | Connect | Time to first byte |
|---|---|---|
| `auth/v1/health` x3 | ~10 ms | 1.51 s, 1.07 s, 0.25 s |
| `rest/v1/boards` (refused, 401) x3 | ~10 ms | 3.90 s, 1.72 s, 1.05 s |
| 10 REST requests at once | | 1.3–2.2 s each, 2.27 s wall |

Postgres itself is healthy: 30 MB in total, cache hit rate 1.00, no blocking locks, about 20 connections out of 60, and the only long-running query is the Realtime replication slot, which is normal.

A second check later the same day: `auth/v1/health` took 0.22–0.43 s from Buenos Aires (edge `EZE`), so the API's slowness comes and goes.

**Finding:** two costs add up. Per call, the API sometimes takes 1–4 s even for a health check. On top of that, Postgres spends 0.1–0.8 s on each of the heavy reads above. The save makes 4 calls (about 4.7 s). The reload makes about 37: 16 in `BoardList`, 15 in `Flags`, 3–4 `getUser()`, then notices and mentions, with `todo_overview` and `todos` each run twice. On the small Free machine, those calls compete for the same CPU.

## 1.2 Supabase calls per action (local stack)

Counted from the local gateway log (`docker logs --since <start> supabase_kong_todo-max`), leaving out the local notification sender's polling and Realtime. The count script lives in the session scratchpad (`count.mjs`). It mints a local session for a test user, runs the action against the dev server on :3100, and tallies the gateway lines.

| Action | Calls | Breakdown |
|---|---|---|
| Reload of `/` (RSC request) | **27** | 3 × `GET /auth/v1/user`; 2 × `todos`, 2 × `rpc/todo_overview`, 2 × `rpc/get_shared_boards`, 2 × `board_cards`, 2 × `board_preferences` (BoardList and Flags each, with different columns); 1 each of `boards`, `profiles`, `todo_positions`, `todo_boards`, `board_member_sorts`, `board_members`, `todo_focus`, `todo_entries`, `notifications` (GET and HEAD), `user_settings`, `board_links`, `board_invites`, `invite_contacts` |
| Reminder save | **4** | `GET /auth/v1/user`, `GET todos`, `GET reminders`, `POST reminders` |

Next already merges identical GET requests within one render, so the tables `BoardList` and `Flags` read with the same columns are fetched once. The duplicates that remain are the ones with different columns, and the POST RPCs, which Next does not merge.

## 1.3 Signing keys

Production's `auth/v1/.well-known/jwks.json` publishes one `EC` / `ES256` signing key, so the project uses asymmetric keys, and `getClaims()` verifies sessions locally against the cached JWKS, with no Auth call per request. (The local stack signs with the HS256 secret, so locally `getClaims()` still asks Auth. Count Auth calls in production, or read them as "would be local".) To confirm, check that a production access token's header says `"alg":"ES256"`.

## 1.4 Heavy reads, local (`explain analyze`, as the local user with the most cards, second run)

Local data: 26 users, 93 todos, 9 boards, about the same size as production.

| Read | Local | Production mean (slow-query table) |
|---|---|---|
| `todo_overview()` | 42.6 ms | 821 ms / 113 ms |
| `todos` select | 17.7 ms | 114–387 ms |
| `profiles` select | 194.9 ms | 126 ms |
| `get_deletable_cards()` | 6.5 ms | 136 ms |

With the same amount of data, production runs these reads 3–20 times slower than a laptop. That is the small, shared Free machine. So the work per call has to shrink: `profiles` (`is_connected` per row) is the most expensive read locally, and `todo_overview()` takes the most production time in total.

## After group 1b (local, same user and method as 1.4)

| Read | Before | After |
|---|---|---|
| `todo_overview()` | 42.6 ms | 1.95 ms |
| `todos` select | 17.7 ms | 0.61 ms |
| `profiles` select | 194.9 ms | 2.28 ms |
| `get_deletable_cards()` | 6.5 ms | 3.3 ms |

`supabase/tests/access_sets.test.sql` checks that, for every person in the database, the new sets give the same cards, profiles, overview rows and deletable cards as the per-row rules.

## Correction to 1.2, and counts after group 2 (production build, `next start`)

The 1.2 reload count included a measuring artifact. An `rsc` request without its `_rsc` query is redirected (307), so it went through the proxy twice. Counting a plain page load of `/` instead:

| Reload of `/` | Calls | Auth calls |
|---|---|---|
| Before group 2 (corrected) | 26 | 2: proxy, plus one shared by `BoardList` and `Flags` (Next merges the two identical `GET /auth/v1/user` requests) |
| After group 2, local stack | 26 | 2: the local stack signs with HS256, so `getClaims()` still asks Auth there |
| After group 2, production (ES256) | 24 expected | 0: verified against the cached JWKS, except when the session needs refreshing |

The reminder save goes from 1 Auth call to 0 in production, for the same reason.

`requireUser()` runs twice per page (once in `BoardList`, once in `Flags`), and wrapping it in React `cache()` did not merge the two in this setup (`cacheComponents` on). With local verification each run costs microseconds and no network call, so `cache()` was left out.

## After group 3 (production build, plain page load)

| Page | Before | After | Auth calls (local, HS256) |
|---|---|---|---|
| `/` | 26 | **21** | 2 (0 in production) |
| `/t/<card>` | not counted | 26, with `todos`, `todo_overview`, `get_shared_boards`, `board_cards` and `board_preferences` each read once | 2 |

Each table the board, the flags and the card screen share is now read once per page.

## After group 4 (local, old rules swapped in inside a rolled-back transaction for "before")

| Read | Before | After |
|---|---|---|
| `todo_entries` (BoardList's comments query, 13 rows in the database) | 3.4 ms | 0.9 ms |
| `todo_activity`, unfiltered (172 rows) | 17.5 ms | 0.5 ms |
| `todos` with members, assignees and attachments embedded | 0.92 ms | 0.95 ms (only visible cards' rows are reached, so no change) |

The old cost grows with every row in the database; the new one with the viewer's own cards. The board now runs the notices and its mention lookup at the same time.

## After group 5

| Reminder save | Calls |
|---|---|
| Before | 4: `GET /auth/v1/user`, `GET todos`, `GET reminders`, `POST reminders` |
| After, local (HS256) | 3: `GET /auth/v1/user`, `GET todos` (with the person's reminders), `POST reminders` |
| After, production (ES256) | 2: `GET todos`, `POST reminders` |

## Browser suite note

With the faster loads, some tests found a card or control twice. Next keeps recently visited pages in the document, hidden, and the instant card placeholder briefly overlaps the real screen. Neither copy is visible. `card-series`, `reminders` and `shared-board-presentation` now match within the visible card screen, only visible cards, or only cards with a height.
