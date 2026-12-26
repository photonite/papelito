begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- f1 Lena owns the series, f2 Sam is a member of "1:1", f3 Jo is an outsider.
create function pg_temp.act_as(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || p, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end; $$;
create function pg_temp.uid(p text) returns uuid language sql as
  $$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $$;
create function pg_temp.h(p text) returns text language sql as
  $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
create function pg_temp.id(p text) returns uuid language sql security definer as
  $$ select id from public.todos where title = p and owner_id::text like '00000000-0000-0000-0000-0000000000f%' $$;
-- parent_id and other people's notifications are not readable by clients, so these look as the database does.
create function pg_temp.occ(p text, d date) returns uuid language sql security definer as
  $$ select id from public.todos where parent_id = pg_temp.id(p) and occurrence_date = d $$;
create function pg_temp.news(p_user text, p text, p_kind text) returns setof public.notifications language sql security definer as
  $$ select * from public.notifications where (p_user is null or user_id = pg_temp.uid(p_user)) and todo_id = pg_temp.id(p) and (p_kind is null or kind = p_kind) $$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- The days a rule falls on, the same cases as src/lib/todos/repeat.fixture.json (repeat.test.ts checks they match).
-- fixture:begin
create function pg_temp.fixture() returns jsonb language sql as $fixture$ select $json$
{
  "about": "Which days a repeat rule falls on. Read by repeat.test.ts and supabase/tests/card_series.test.sql, so the TypeScript and SQL versions agree.",
  "fallsOn": [
    { "rule": { "freq": "day", "every": 3 }, "start": "2027-03-01", "date": "2027-03-01", "expected": true },
    { "rule": { "freq": "day", "every": 3 }, "start": "2027-03-01", "date": "2027-03-04", "expected": true },
    { "rule": { "freq": "day", "every": 3 }, "start": "2027-03-01", "date": "2027-03-05", "expected": false },
    { "rule": { "freq": "day", "every": 3 }, "start": "2027-03-01", "date": "2027-02-26", "expected": false },
    { "rule": { "freq": "day", "every": 1, "count": 3 }, "start": "2027-03-01", "date": "2027-03-03", "expected": true },
    { "rule": { "freq": "day", "every": 1, "count": 3 }, "start": "2027-03-01", "date": "2027-03-04", "expected": false },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1] }, "start": "2027-01-04", "date": "2027-01-11", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1] }, "start": "2027-01-04", "date": "2027-01-12", "expected": false },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1], "until": "2027-01-20" }, "start": "2027-01-04", "date": "2027-01-18", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1], "until": "2027-01-20" }, "start": "2027-01-04", "date": "2027-01-25", "expected": false },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1] }, "start": "2027-01-06", "date": "2027-01-06", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1] }, "start": "2027-01-06", "date": "2027-01-11", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1] }, "start": "2027-01-06", "date": "2027-01-13", "expected": false },
    { "rule": { "freq": "week", "every": 2, "weekdays": [1, 4] }, "start": "2027-01-04", "date": "2027-01-07", "expected": true },
    { "rule": { "freq": "week", "every": 2, "weekdays": [1, 4] }, "start": "2027-01-04", "date": "2027-01-11", "expected": false },
    { "rule": { "freq": "week", "every": 2, "weekdays": [1, 4] }, "start": "2027-01-04", "date": "2027-01-18", "expected": true },
    { "rule": { "freq": "week", "every": 2, "weekdays": [1, 4] }, "start": "2027-01-04", "date": "2027-01-21", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1, 4], "count": 3 }, "start": "2027-01-06", "date": "2027-01-07", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1, 4], "count": 3 }, "start": "2027-01-06", "date": "2027-01-11", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1, 4], "count": 3 }, "start": "2027-01-06", "date": "2027-01-14", "expected": false },
    { "rule": { "freq": "week", "every": 1, "weekdays": [7] }, "start": "2027-01-03", "date": "2027-01-10", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1, 7], "count": 4 }, "start": "2027-01-04", "date": "2027-01-17", "expected": true },
    { "rule": { "freq": "week", "every": 1, "weekdays": [1, 7], "count": 4 }, "start": "2027-01-04", "date": "2027-01-18", "expected": false },
    { "rule": { "freq": "month", "every": 1 }, "start": "2027-01-31", "date": "2027-02-28", "expected": true },
    { "rule": { "freq": "month", "every": 1 }, "start": "2027-01-31", "date": "2027-02-27", "expected": false },
    { "rule": { "freq": "month", "every": 1 }, "start": "2027-01-31", "date": "2027-03-31", "expected": true },
    { "rule": { "freq": "month", "every": 1 }, "start": "2027-01-31", "date": "2027-03-30", "expected": false },
    { "rule": { "freq": "month", "every": 1 }, "start": "2027-01-31", "date": "2027-04-30", "expected": true },
    { "rule": { "freq": "month", "every": 1 }, "start": "2028-01-31", "date": "2028-02-29", "expected": true },
    { "rule": { "freq": "month", "every": 2 }, "start": "2027-01-15", "date": "2027-02-15", "expected": false },
    { "rule": { "freq": "month", "every": 2 }, "start": "2027-01-15", "date": "2027-03-15", "expected": true },
    { "rule": { "freq": "month", "every": 1, "count": 2 }, "start": "2027-01-15", "date": "2027-03-15", "expected": false },
    { "rule": { "freq": "year", "every": 1 }, "start": "2028-02-29", "date": "2029-02-28", "expected": true },
    { "rule": { "freq": "year", "every": 1 }, "start": "2028-02-29", "date": "2032-02-29", "expected": true },
    { "rule": { "freq": "year", "every": 1 }, "start": "2028-02-29", "date": "2032-02-28", "expected": false },
    { "rule": { "freq": "year", "every": 2 }, "start": "2027-06-01", "date": "2028-06-01", "expected": false },
    { "rule": { "freq": "year", "every": 2 }, "start": "2027-06-01", "date": "2029-06-01", "expected": true }
  ]
}
$json$::jsonb $fixture$;
-- fixture:end

select is(private.falls_on(c->'rule', (c->>'start')::date, (c->>'date')::date), (c->>'expected')::boolean,
  format('%s from %s on %s', c->'rule', c->>'start', c->>'date'))
from jsonb_array_elements(pg_temp.fixture()->'fallsOn') c;
select ok(bool_and(private.valid_repeat(c->'rule', (c->>'start')::date)), 'every fixture rule is a valid shape')
from jsonb_array_elements(pg_temp.fixture()->'fallsOn') c;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  (pg_temp.uid('f1'), 'lena@series.test', now(), '{"full_name":"Lena"}'),
  (pg_temp.uid('f2'), 'sam@series.test',  now(), '{"full_name":"Sam"}'),
  (pg_temp.uid('f3'), 'jo@series.test',   now(), '{"full_name":"Jo"}');

select pg_temp.act_as('f1');

-- Dates, times and zones
select lives_ok($$insert into public.todos (owner_id, title, kind, due_date) values (pg_temp.uid('f1'), 'standup', 'note', '2027-01-12')$$,
  'a note can have a date');
select throws_ok($$insert into public.todos (owner_id, title, due_time, time_zone) values (pg_temp.uid('f1'), 'no date', '10:00', 'Europe/Madrid')$$,
  '23514', null, 'a time needs a date');
select throws_ok($$insert into public.todos (owner_id, title, due_date, time_zone) values (pg_temp.uid('f1'), 'zone only', '2027-01-12', 'Europe/Madrid')$$,
  '23514', null, 'a zone needs a time');
select throws_ok($$insert into public.todos (owner_id, title, due_date, due_time) values (pg_temp.uid('f1'), 'time only', '2027-01-12', '10:00')$$,
  '23514', null, 'a time needs a zone');
select throws_ok($$insert into public.todos (owner_id, title, due_date, due_time, time_zone) values (pg_temp.uid('f1'), 'mars', '2027-01-12', '10:00', 'Mars/Olympus')$$,
  '23514', null, 'an unknown zone is refused');
select lives_ok($$insert into public.todos (owner_id, title, due_date, due_time, time_zone) values (pg_temp.uid('f1'), 'dentist', '2027-01-12', '10:00', 'Europe/Madrid')$$,
  'a time in a known zone is kept');

-- Rules
select throws_ok($$insert into public.todos (owner_id, title, repeat) values (pg_temp.uid('f1'), 'undated', '{"freq":"day","every":1}')$$,
  '23514', null, 'a card with no date cannot repeat');
select throws_ok($$insert into public.todos (owner_id, title, due_date, repeat) values (pg_temp.uid('f1'), 'zero', '2027-01-04', '{"freq":"day","every":0}')$$,
  '23514', null, 'every 0 is refused');
select throws_ok($$insert into public.todos (owner_id, title, due_date, repeat) values (pg_temp.uid('f1'), 'hundred', '2027-01-04', '{"freq":"day","every":100}')$$,
  '23514', null, 'every 100 is refused');
select throws_ok($$insert into public.todos (owner_id, title, due_date, repeat) values (pg_temp.uid('f1'), 'early end', '2027-01-04', '{"freq":"day","every":1,"until":"2027-01-01"}')$$,
  '23514', null, 'a series cannot end before it starts');
select throws_ok($$insert into public.todos (owner_id, title, due_date, repeat) values (pg_temp.uid('f1'), 'both ends', '2027-01-04', '{"freq":"day","every":1,"until":"2027-02-01","count":3}')$$,
  '23514', null, 'until and count together are refused');
select throws_ok($$insert into public.todos (owner_id, title, due_date, repeat) values (pg_temp.uid('f1'), 'bad day', '2027-01-04', '{"freq":"day","every":1,"until":"2027-02-30"}')$$,
  '23514', null, 'an end that is not a date is refused');
select throws_ok($$insert into public.todos (owner_id, title, due_date, repeat) values (pg_temp.uid('f1'), 'no days', '2027-01-04', '{"freq":"week","every":1}')$$,
  '23514', null, 'a weekly rule needs weekdays');
select throws_ok($$insert into public.todos (owner_id, title, due_date, repeat) values (pg_temp.uid('f1'), 'extra', '2027-01-04', '{"freq":"day","every":1,"hour":3}')$$,
  '23514', null, 'an unknown field is refused');

insert into public.todos (owner_id, title, kind, due_date, repeat)
values (pg_temp.uid('f1'), '1:1', 'note', '2027-01-04', '{"freq":"week","every":1,"weekdays":[1]}');
insert into public.todos (owner_id, title, due_date, repeat)
values (pg_temp.uid('f1'), 'water plants', '2027-03-01', '{"freq":"day","every":3}');
select public.replace_todo_link(pg_temp.id('1:1'), pg_temp.h('1:1'));
select public.replace_todo_link(pg_temp.id('water plants'), pg_temp.h('water plants'));
select pg_temp.act_as('f2'); select public.accept_share('1:1'); select public.accept_share('water plants');
select pg_temp.act_as('f1');

select throws_ok($$update public.todos set due_date = null where title = '1:1'$$, '23514', null, 'a series keeps a date');

-- Marking occurrences
select throws_ok($$select public.set_occurrence(pg_temp.id('1:1'), '2027-01-06', 'skipped')$$, '23514', null,
  'a Wednesday of a Monday series is refused');
select throws_ok($$select public.set_occurrence(pg_temp.id('1:1'), '2027-01-11', 'done')$$, '23514', null,
  'an occurrence of a note is not done');
select throws_ok($$select public.set_occurrence(pg_temp.id('1:1'), '2027-01-11', 'gone')$$, '22023', null, 'an unknown state is refused');
select lives_ok($$select public.set_occurrence(pg_temp.id('1:1'), '2027-01-11', 'skipped')$$, 'an occurrence of a note can be skipped');
select is((select state from public.card_occurrences where series_id = pg_temp.id('1:1') and on_date = '2027-01-11'), 'skipped', '...and is kept as skipped');
select throws_ok($$insert into public.card_occurrences (series_id, on_date, state) values (pg_temp.id('1:1'), '2027-01-18', 'skipped')$$,
  '42501', null, 'occurrences are only written through set_occurrence');

select pg_temp.act_as('f3');
select is((select count(*)::int from public.card_occurrences where series_id = pg_temp.id('1:1')), 0, 'someone who cannot see the series sees none of its occurrences');
select throws_ok($$select public.set_occurrence(pg_temp.id('1:1'), '2027-01-18', 'skipped')$$, '42501', null, '...nor marks them');
select pg_temp.act_as('f2');
select is((select count(*)::int from public.card_occurrences where series_id = pg_temp.id('1:1')), 1, 'a member sees them');

-- Done is news as a completion is; undoing it takes the news back; skipping is not news.
select lives_ok($$select public.set_occurrence(pg_temp.id('water plants'), '2027-03-04', 'done')$$, 'a member ticks an occurrence');
select is((select count(*)::int from pg_temp.news('f1', 'water plants', 'done_by_recipient') where todo_title = 'water plants · 2027-03-04' and email_due_at is not null), 1,
  'the owner is told, by email too, naming the date');
select is((select count(*)::int from public.todo_activity where todo_id = pg_temp.id('water plants') and kind = 'occurrence_done' and next = '2027-03-04'), 1,
  '...and it is in the activity');
select lives_ok($$select public.set_occurrence(pg_temp.id('water plants'), '2027-03-04', null)$$, 'the member undoes it');
select is((select count(*)::int from pg_temp.news(null, 'water plants', 'done_by_recipient')), 0,
  '...and the notification is gone with its email');
select is((select count(*)::int from public.todo_activity where todo_id = pg_temp.id('water plants') and kind = 'occurrence_cleared'), 1, '...which is in the activity');
select public.set_occurrence(pg_temp.id('water plants'), '2027-03-07', 'skipped');
select is((select count(*)::int from pg_temp.news(null, 'water plants', null) where kind <> 'accepted'), 0, 'skipping is not news');

-- A rule change keeps what was kept, and an old mark can still be cleared.
select pg_temp.act_as('f1');
select public.set_occurrence(pg_temp.id('water plants'), '2027-03-10', 'done');
update public.todos set repeat = '{"freq":"day","every":2}' where title = 'water plants';
select is((select count(*)::int from public.card_occurrences where series_id = pg_temp.id('water plants')), 2, 'a rule change keeps the marks');
select lives_ok($$select public.set_occurrence(pg_temp.id('water plants'), '2027-03-07', null)$$, 'a mark the new rule no longer falls on can be cleared');
select is((select count(*)::int from public.todo_activity where todo_id = pg_temp.id('water plants') and kind = 'repeat'
  and previous::jsonb = '{"freq":"day","every":3}' and next::jsonb = '{"freq":"day","every":2}'), 1, 'the rule change is in the activity with both rules');

-- Writing in an occurrence
select is(public.occurrence_card(pg_temp.id('1:1'), '2027-01-11'), public.occurrence_card(pg_temp.id('1:1'), '2027-01-11'),
  'an occurrence has one card');
select is((select kind || ' ' || coalesce(status, 'none') || ' ' || title from public.todos where id = pg_temp.occ('1:1', '2027-01-11')),
  'note none 1:1 · 2027-01-11', 'of the series'' kind, with no status, titled by its date');
select throws_ok($$select public.occurrence_card(pg_temp.id('1:1'), '2027-01-12')$$, '23514', null, 'only on a date the series falls on');
select is((select count(*)::int from public.todo_activity where todo_id = pg_temp.id('1:1') and kind = 'subtask_added'), 0,
  'it is not a new subtask in the activity');
select is((select count(*)::int from public.todo_activity where todo_id = pg_temp.id('1:1') and kind = 'occurrence_written' and next = '2027-01-11'), 1,
  'the series is told the date was written in, once for the one card');
update public.todos set description = 'agenda' where id = pg_temp.occ('1:1', '2027-01-11');
select is((select count(*)::int from public.todo_activity where todo_id = pg_temp.id('1:1') and kind = 'occurrence_written'), 1,
  'writing in the same date again soon after is the same news');
select pg_temp.act_as('f2');
select lives_ok($$select public.add_subtask(public.occurrence_card(pg_temp.id('1:1'), '2027-01-11'), 'send deck')$$,
  'a member adds a sub-task to one occurrence');
select is((select count(*)::int from public.notifications n where n.kind = 'subtask_added' and n.todo_id = pg_temp.occ('1:1', '2027-01-11')), 0,
  'nobody is told an occurrence was added');
select throws_ok($$update public.todos set status = 'open' where id = pg_temp.occ('1:1', '2027-01-11')$$, '23514', null, 'an occurrence card has no status of its own');
select pg_temp.act_as('f1');

-- Depth: an occurrence of a series at the tenth level would be the eleventh.
insert into public.todos (owner_id, title) values (pg_temp.uid('f1'), 'deep 1');
do $$ declare p uuid := pg_temp.id('deep 1'); begin
  for i in 2..9 loop p := public.add_subtask(p, 'deep ' || i); end loop;
  p := public.add_subtask(p, 'deep 10');
  update public.todos set due_date = '2027-01-04', repeat = '{"freq":"day","every":1}' where id = p;
end $$;
select throws_ok($$select public.occurrence_card(pg_temp.id('deep 10'), '2027-01-05')$$, '23514', null, 'an occurrence below the tenth level is refused');

-- Time in the activity
update public.todos set due_time = '11:00' where title = 'dentist';
select is((select previous || ' > ' || next from public.todo_activity where todo_id = pg_temp.id('dentist') and kind = 'due_time'),
  '10:00 Europe/Madrid > 11:00 Europe/Madrid', 'a time change keeps both times and their zones');

-- Changing the kind
select public.set_occurrence(pg_temp.id('water plants'), '2027-03-03', 'skipped');
select public.occurrence_card(pg_temp.id('water plants'), '2027-03-05');
select public.set_card_kind(pg_temp.id('water plants'), 'note');
select is((select kind || ' ' || due_date || ' ' || (repeat->>'every') from public.todos where id = pg_temp.id('water plants')), 'note 2027-03-01 2',
  'a repeating todo becomes a repeating note with its date and rule');
select is((select string_agg(state, ',' order by on_date) from public.card_occurrences where series_id = pg_temp.id('water plants')), 'skipped',
  '...its done marks go and its skips stay');
select is((select kind from public.todos where id = pg_temp.occ('water plants', '2027-03-05')), 'note',
  '...and its occurrence cards become notes');
select public.set_card_kind(pg_temp.id('water plants'), 'todo');
select is((select kind || ' ' || status || ' ' || due_date from public.todos where id = pg_temp.id('water plants')), 'todo open 2027-03-01',
  'and back to an open todo with its date');
select throws_ok($$select public.set_card_kind((select id from public.todos where id = pg_temp.occ('water plants', '2027-03-05')), 'note')$$,
  '23514', null, 'an occurrence card has the kind of its series');

-- Making a card with a time and a rule in one call
select lives_ok($$select public.create_personal_card('gym', null, '2027-01-05', 'blue', 'plain', 'todo', null, null, null, null,
  '07:30', 'America/Argentina/Buenos_Aires', '{"freq":"week","every":1,"weekdays":[2,4]}')$$, 'a card is made with a time and a rule');
select is((select to_char(due_time, 'HH24:MI') || ' ' || time_zone || ' ' || (repeat->>'freq') from public.todos where id = pg_temp.id('gym')),
  '07:30 America/Argentina/Buenos_Aires week', '...and keeps them');

-- Import brings back the time, the rule, the marks and the written occurrences
select lives_ok($$select public.import_plan(jsonb_build_object('groups', jsonb_build_array(jsonb_build_object('board', null, 'place', '{"kind":"focus"}'::jsonb,
  'cards', jsonb_build_array(jsonb_build_object(
    'title', 'imported 1:1', 'kind', 'todo', 'description', null, 'due_date', '2027-01-04', 'due_time', '10:00', 'time_zone', 'Europe/Madrid',
    'repeat', '{"freq":"week","every":1,"weekdays":[1]}'::jsonb, 'occurrences', '[{"date":"2027-01-11","state":"done"},{"date":"2027-01-18","state":"skipped"}]'::jsonb,
    'occurrence_date', null, 'status', 'open', 'color', 'blue', 'paper', 'plain', 'frame', null, 'size', null, 'attachments', '[]'::jsonb,
    'cards', jsonb_build_array(jsonb_build_object('title', 'imported 1:1 · 2027-01-25', 'kind', 'todo', 'description', 'agenda', 'due_date', null,
      'occurrence_date', '2027-01-25', 'status', 'open', 'attachments', '[]'::jsonb, 'cards', '[]'::jsonb))
  ))))))$$, 'a series is imported in one call');
select is((select to_char(due_time, 'HH24:MI') || ' ' || time_zone || ' ' || (repeat->>'freq') from public.todos where id = pg_temp.id('imported 1:1')),
  '10:00 Europe/Madrid week', 'with its time and rule');
select is((select string_agg(on_date || ' ' || state, ', ' order by on_date) from public.card_occurrences where series_id = pg_temp.id('imported 1:1')),
  '2027-01-11 done, 2027-01-18 skipped', 'with its marks');
select is((select description from public.todos where id = pg_temp.occ('imported 1:1', '2027-01-25')), 'agenda', 'and what was written in an occurrence');

-- A long title still fits once an occurrence's date is added to it.
select pg_temp.act_as('f1');
insert into public.todos (owner_id, title, kind, due_date, repeat) values (pg_temp.uid('f1'), repeat('a', 195), 'note', '2027-01-04', '{"freq":"day","every":1}');
select public.occurrence_card(pg_temp.id(repeat('a', 195)), '2027-01-05');
select is((select char_length(title) from public.todos where id = pg_temp.occ(repeat('a', 195), '2027-01-05')), 200,
  'a series with a long title can be written in, its title cut to make room for the date');

-- A done date of a series is emailed, though the series itself stays open.
reset role;
insert into public.notifications (user_id, kind, todo_id, actor_name, todo_title, email_due_at)
values (pg_temp.uid('f1'), 'done_by_recipient', pg_temp.id('water plants'), 'Sam', 'water plants · 2027-03-10', now() - interval '1 minute');
create temp table claimed as select * from public.claim_due_emails();
select is((select count(*)::int from claimed where kind = 'done_by_recipient' and todo_id = pg_temp.id('water plants')), 1,
  'a done date of an open series is emailed');

select * from finish();
rollback;
