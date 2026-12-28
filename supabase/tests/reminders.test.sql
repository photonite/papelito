begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- d1 Lena (owner), d2 Sam (on "book flights"), d3 Mia (on nothing)
create function pg_temp.u(p text) returns uuid language sql as
  $$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $$;
create function pg_temp.act_as(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(p), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end; $$;
create function pg_temp.act_system() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'none', true);
end; $$;
create function pg_temp.card(i int) returns uuid language sql as
  $$ select ('52000000-0000-0000-0000-00000000000' || i)::uuid $$;
-- A once reminder of a person's on a card, an hour from now.
create function pg_temp.once(p text, c int) returns uuid language sql as $$
  insert into public.reminders (user_id, card_id, mode, zone, at) values (pg_temp.u(p), pg_temp.card(c), 'once', 'Europe/Madrid', now() + interval '1 hour')
  returning id
$$;
-- As the sender would leave it: computed, and due `ago` before now.
create function pg_temp.due(r uuid, ago interval) returns void language sql as $$
  update public.reminders set next_at = now() - ago, computed = version where id = r
$$;
grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  (pg_temp.u('d1'), 'lena@reminders.test', now(), '{"full_name":"Lena"}'),
  (pg_temp.u('d2'), 'sam@reminders.test',  now(), '{"full_name":"Sam"}'),
  (pg_temp.u('d3'), 'mia@reminders.test',  now(), '{"full_name":"Mia"}');
insert into public.todos (id, owner_id, kind, title, status, due_date, due_time, time_zone, repeat) values
  (pg_temp.card(1), pg_temp.u('d1'), 'todo', 'book flights', 'open', null, null, null, null),
  (pg_temp.card(2), pg_temp.u('d1'), 'note', 'standup', null, '2027-01-04', '10:00', 'Europe/Madrid', '{"freq":"week","every":1,"weekdays":[1,2,3,4,5]}'),
  (pg_temp.card(3), pg_temp.u('d1'), 'todo', 'water plants', 'open', '2027-03-01', null, null, '{"freq":"day","every":3}'),
  (pg_temp.card(4), pg_temp.u('d1'), 'todo', 'throwaway', 'open', null, null, null, null);
insert into public.todo_members (todo_id, user_id) values (pg_temp.card(1), pg_temp.u('d2'));
update public.todos set status = 'accepted' where id = pg_temp.card(1);

-- ---------------------------------------------------------------- belonging to a person

select pg_temp.act_as('d1');
select lives_ok($$insert into public.reminders (card_id, mode, zone, at)
  values ('52000000-0000-0000-0000-000000000001', 'once', 'Europe/Madrid', now() + interval '1 day')$$, 'Lena adds a reminder');
select lives_ok($$insert into public.reminders (card_id, mode, zone, at)
  values ('52000000-0000-0000-0000-000000000001', 'once', 'Europe/Madrid', now() + interval '2 days')$$, 'and a second on the same card');
select is((select count(*)::int from public.reminders), 2, 'Lena sees her two reminders');
select pg_temp.act_system();
select is((select count(*)::int from public.reminders where computed is null and next_at is null), 2, 'a new reminder waits for the sender');

select pg_temp.act_as('d2');
select is_empty($$select 1 from public.reminders$$, 'Sam, on the same card, sees none of Lena''s reminders');
update public.reminders set zone = 'Europe/Paris';
delete from public.reminders;
select pg_temp.act_system();
select is((select count(*)::int from public.reminders where zone = 'Europe/Madrid'), 2, 'Sam cannot change or delete them');

select pg_temp.act_as('d3');
select throws_ok($$insert into public.reminders (card_id, mode, zone, at)
  values ('52000000-0000-0000-0000-000000000001', 'once', 'Europe/Madrid', now() + interval '1 day')$$, '42501', null,
  'Mia cannot set a reminder on a card she cannot see');
select pg_temp.act_as('d2');
select throws_ok($$insert into public.reminders (user_id, card_id, mode, zone, at)
  values ('00000000-0000-0000-0000-0000000000d1', '52000000-0000-0000-0000-000000000001', 'once', 'Europe/Madrid', now())$$,
  '42501', null, 'nobody sets a reminder for someone else');
select throws_ok($$update public.reminders set next_at = now()$$, '42501', null, 'only the sender writes next_at');

-- ---------------------------------------------------------------- what is refused

select pg_temp.act_as('d1');
select throws_ok($$insert into public.reminders (card_id, mode, zone, offset_minutes)
  values ('52000000-0000-0000-0000-000000000001', 'each_time', 'Europe/Madrid', 15)$$, '23514', null,
  'each time needs a repeating card');
select throws_ok($$insert into public.reminders (card_id, mode, zone, offset_minutes)
  values ('52000000-0000-0000-0000-000000000003', 'each_time', 'Europe/Madrid', 60)$$, '23514', null,
  'minutes before need the series to have a time');
select throws_ok($$insert into public.reminders (card_id, mode, zone, offset_days, time_of_day)
  values ('52000000-0000-0000-0000-000000000002', 'each_time', 'Europe/Madrid', 0, '09:00')$$, '23514', null,
  'a time of day needs the series to have none');
select lives_ok($$insert into public.reminders (card_id, mode, zone, offset_minutes)
  values ('52000000-0000-0000-0000-000000000002', 'each_time', 'Europe/Madrid', 15)$$, '15 minutes before each standup');
select lives_ok($$insert into public.reminders (card_id, mode, zone, offset_days, time_of_day)
  values ('52000000-0000-0000-0000-000000000003', 'each_time', 'Europe/Madrid', 0, '09:00')$$, 'on the day of each watering');
select throws_ok($$insert into public.reminders (card_id, mode, zone, at)
  values ('52000000-0000-0000-0000-000000000001', 'once', 'Mars/Olympus', now())$$, '23514', null, 'an unknown zone');
select throws_ok($$insert into public.reminders (card_id, mode, zone)
  values ('52000000-0000-0000-0000-000000000001', 'once', 'Europe/Madrid')$$, '23514', null, 'a once reminder needs its moment');
select throws_ok($$insert into public.reminders (card_id, mode, zone, first_date, first_time, repeat)
  values ('52000000-0000-0000-0000-000000000001', 'own_rule', 'Europe/Madrid', '2027-01-04', '09:00', '{"freq":"day","every":0}')$$,
  '23514', null, 'a bad rule');
select lives_ok($$insert into public.reminders (card_id, mode, zone, first_date, first_time, repeat)
  values ('52000000-0000-0000-0000-000000000001', 'own_rule', 'Europe/Madrid', '2027-01-04', '09:00', '{"freq":"week","every":1,"weekdays":[1]}')$$,
  'every Monday at 9:00 on an undated card');
select pg_temp.act_system();
select pg_temp.once('d1', 1) from generate_series(1, 7);
select pg_temp.act_as('d1');
select throws_ok($$insert into public.reminders (card_id, mode, zone, at)
  values ('52000000-0000-0000-0000-000000000001', 'once', 'Europe/Madrid', now() + interval '1 day')$$, '23514', null,
  'the eleventh on a card is refused');

-- ---------------------------------------------------------------- what moves a reminder

select pg_temp.act_system();
update public.reminders set computed = version;
update public.todos set due_time = '10:30' where id = pg_temp.card(2);
select is((select count(*)::int from public.reminders where card_id = pg_temp.card(2) and computed is distinct from version), 1,
  'moving the standup moves its reminder');
update public.reminders set computed = version;
update public.todos set title = 'standup (room 2)', color = 'pink' where id = pg_temp.card(2);
select is((select count(*)::int from public.reminders where computed is distinct from version), 0, 'a new title or color moves nothing');
update public.todos set status = 'done' where id = pg_temp.card(1);
select is((select count(*)::int from public.reminders where card_id = pg_temp.card(1) and computed is distinct from version), 10,
  'marking a todo done moves all its reminders (to paused)');
update public.reminders set computed = version;
select pg_temp.act_as('d1');
select public.set_occurrence(pg_temp.card(3), '2027-03-04', 'skipped');
select pg_temp.act_system();
select is((select count(*)::int from public.reminders where card_id = pg_temp.card(3) and computed is distinct from version), 1,
  'skipping a date moves the reminders that follow the series');
update public.reminders set computed = version;
update public.reminders set zone = 'Europe/Paris' where card_id = pg_temp.card(3);
select is((select count(*)::int from public.reminders where card_id = pg_temp.card(3) and computed is distinct from version), 1,
  'a person''s own change moves it');
update public.todos set status = 'accepted' where id = pg_temp.card(1);
update public.reminders set computed = version;

-- The sender's answers.
select is((select count(*)::int from public.claim_stale_reminders()), 0, 'nothing to work out');
select pg_temp.once('d1', 4);
select is((select mode || ' ' || status from public.claim_stale_reminders()), 'once open', 'a new reminder is claimed with its card');
select public.set_reminder_moments((select jsonb_agg(jsonb_build_object('id', id, 'version', version, 'next_at', now() + interval '1 hour',
  'next_date', null, 'gone', false)) from public.reminders where card_id = pg_temp.card(4)));
select is((select count(*)::int from public.reminders where card_id = pg_temp.card(4) and computed = version and next_at is not null), 1,
  'its moment is kept');
select public.set_reminder_moments((select jsonb_agg(jsonb_build_object('id', id, 'version', version - 1, 'gone', true))
  from public.reminders where card_id = pg_temp.card(4)));
select is((select count(*)::int from public.reminders where card_id = pg_temp.card(4)), 1, 'an answer about an older version is ignored');
select public.set_reminder_moments((select jsonb_agg(jsonb_build_object('id', id, 'version', version, 'gone', true))
  from public.reminders where card_id = pg_temp.card(4)));
select is((select count(*)::int from public.reminders where card_id = pg_temp.card(4)), 0, 'a reminder that will never fire again goes');

select pg_temp.once('d1', 4);
delete from public.todos where id = pg_temp.card(4);
select is((select count(*)::int from public.reminders where card_id = pg_temp.card(4)), 0, 'deleting a card deletes its reminders');

-- ---------------------------------------------------------------- the Reminders category

select pg_temp.act_as('d3');
select is((select push || ' ' || email from public.my_notification_channels() where category = 'reminders'), 'true true',
  'Reminders are pushed and emailed by default');
select lives_ok($$select public.set_notification_channel('reminders', 'email', false)$$, 'and can be changed');
select pg_temp.act_system();
select is(private.notification_category('reminder'), 'reminders', 'a reminder is in Reminders');

-- ---------------------------------------------------------------- firing

delete from public.reminders;
delete from public.notifications where user_id in (pg_temp.u('d1'), pg_temp.u('d2'));
create temp table r as select pg_temp.once('d1', 1) as id;
select pg_temp.due((select id from r), interval '1 minute');
select is(public.fire_due_reminders(), 1, 'a due reminder fires');
select is((select kind || ' ' || todo_title || ' ' || (actor_name = '') from public.notifications where user_id = pg_temp.u('d1')),
  'reminder book flights true', 'as a notification about the card, with no actor');
select is((select count(*)::int from public.reminders where id = (select id from r) and computed is distinct from version and fired_at is not null), 1,
  'and is left for the sender to move on');
select is(public.fire_due_reminders(), 0, 'it does not fire again before that');
update public.reminders set computed = version where id = (select id from r);
select is(public.fire_due_reminders(), 0, 'nor for the same moment twice');
select is((select count(*)::int from public.notifications where user_id = pg_temp.u('d1')), 1, 'one notification for one moment');

insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (pg_temp.u('d1'), 'https://fcm.googleapis.com/x', 'k', 'a');
select is((select string_agg(kind, ',') from public.claim_due_pushes()), 'reminder', 'its push goes at once, not 30 seconds later');
delete from public.push_subscriptions where user_id = pg_temp.u('d1');

select pg_temp.due((select id from r), interval '2 hours');
select is(public.fire_due_reminders(), 0, 'a reminder more than an hour late does not fire');
select is((select count(*)::int from public.reminders where id = (select id from r) and computed is distinct from version), 1, 'it moves on instead');

-- Sam's reminder on a card he then leaves.
create temp table s as select pg_temp.once('d2', 1) as id;
select pg_temp.due((select id from s), interval '1 minute');
update public.todo_members set ended_at = now(), end_reason = 'left' where todo_id = pg_temp.card(1) and user_id = pg_temp.u('d2');
select is(public.fire_due_reminders(), 0, 'a reminder on a card its person left does not fire');
select is((select count(*)::int from public.reminders where id = (select id from s)), 0, 'it is removed');

-- ---------------------------------------------------------------- push and email rules

delete from public.notifications where user_id = pg_temp.u('d1');
update public.reminders set fired_at = null where id = (select id from r);
select pg_temp.due((select id from r), interval '1 minute');
select public.fire_due_reminders();
insert into public.user_settings (user_id, last_emailed_at) values (pg_temp.u('d1'), now() - interval '5 minutes')
  on conflict (user_id) do update set last_emailed_at = excluded.last_emailed_at;
update public.notifications set push_attempted_at = now() where user_id = pg_temp.u('d1');
select is((select string_agg(kind, ',') from public.claim_due_emails()), 'reminder', 'a reminder is emailed during the gap between emails');

delete from public.notifications where user_id = pg_temp.u('d1');
update public.reminders set fired_at = null where id = (select id from r);
select pg_temp.due((select id from r), interval '1 minute');
select public.fire_due_reminders();
update public.todos set status = 'done' where id = pg_temp.card(1);
select ok(not private.notification_holds((select n from public.notifications n where user_id = pg_temp.u('d1'))),
  'a reminder about a todo done since does not hold');
-- Sam has left, so reopening it makes it open again.
update public.todos set status = 'open' where id = pg_temp.card(1);
update public.notifications set push_attempted_at = now(), email_due_at = now() where user_id = pg_temp.u('d1');
select ok(private.notification_holds((select n from public.notifications n where user_id = pg_temp.u('d1'))), 'reopened, it holds again');

-- A reminder for a date of the series that is then ticked.
insert into public.notifications (user_id, kind, todo_id, actor_name, todo_title, remind_date)
  values (pg_temp.u('d1'), 'reminder', pg_temp.card(3), '', 'water plants · 2027-03-07', '2027-03-07');
select pg_temp.act_as('d1');
select public.set_occurrence(pg_temp.card(3), '2027-03-07', 'done');
select pg_temp.act_system();
select ok(not private.notification_holds((select n from public.notifications n where remind_date = '2027-03-07')),
  'a reminder for a date ticked since does not hold');

select * from finish();
rollback;
