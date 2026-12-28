begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- c1 Lena (owner), c2 Sam, c3 Mia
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
create function pg_temp.todo(i int) returns uuid language sql as
  $$ select ('51000000-0000-0000-0000-00000000000' || i)::uuid $$;
-- A notification for Lena, created `ago` before now, due by email `due` from now (null: never emailed).
create function pg_temp.note(p_kind text, p_todo int, p_ago interval, p_due interval) returns bigint language sql as $$
  insert into public.notifications (user_id, kind, todo_id, actor_name, todo_title, created_at, updated_at, email_due_at)
  values (pg_temp.u('c1'), p_kind, pg_temp.todo(p_todo), 'Sam', 'card ' || p_todo, now() - p_ago, now() - p_ago, now() + p_due)
  returning id
$$;
-- What one email claim returns, as "kind/todo" per row.
create function pg_temp.claim() returns text language sql as $$
  select coalesce(string_agg(kind || '/' || right(todo_id::text, 1), ', ' order by id), 'nothing') from public.claim_due_emails()
$$;
create function pg_temp.reset() returns void language plpgsql as $$
begin
  perform pg_temp.act_system();
  delete from public.notifications where user_id = pg_temp.u('c1');
  delete from public.push_subscriptions where user_id = pg_temp.u('c1');
  update public.user_settings set last_emailed_at = null, notify = '{}' where user_id = pg_temp.u('c1');
end $$;
grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  (pg_temp.u('c1'), 'lena@channels.test', now(), '{"full_name":"Lena"}'),
  (pg_temp.u('c2'), 'sam@channels.test',  now(), '{"full_name":"Sam"}'),
  (pg_temp.u('c3'), 'mia@channels.test',  now(), '{"full_name":"Mia"}');
insert into public.todos (id, owner_id, title, status)
  select pg_temp.todo(i), pg_temp.u('c1'), 'card ' || i, case when i = 5 then 'open' else 'done' end
  from generate_series(1, 5) i;
delete from public.notifications where user_id = pg_temp.u('c1');

-- ---------------------------------------------------------------- categories and defaults

select is(
  (select string_agg(k || ':' || private.notification_category(k), ' ' order by k) from unnest(array[
    'accepted', 'left', 'invite_declined', 'started', 'done_by_recipient', 'reopened_by_recipient', 'done_by_owner',
    'reopened_by_owner', 'revoked', 'deleted', 'commented', 'subtask_added', 'assigned', 'attached', 'board_joined',
    'board_left', 'board_invited', 'todo_invited', 'mentioned']) k),
  'accepted:people assigned:for_you attached:progress board_invited:invitations board_joined:people board_left:people '
  || 'commented:comments deleted:people done_by_owner:progress done_by_recipient:progress invite_declined:people '
  || 'left:people mentioned:for_you reopened_by_owner:progress reopened_by_recipient:progress revoked:people '
  || 'started:progress subtask_added:progress todo_invited:invitations',
  'every kind has its category');

select pg_temp.act_as('c3');
select is((select string_agg(category || ' ' || push || ' ' || email, ', ') from public.my_notification_channels()),
  'for_you true true, comments true true, progress false true, people false false, invitations true false, reminders true true',
  'defaults for someone who never chose');
select public.set_notification_channel('progress', 'push', true);
select public.set_notification_channel('progress', 'email', false);
select is((select push || ' ' || email from public.my_notification_channels() where category = 'progress'), 'true false',
  'a choice is kept');
select public.set_notification_channel('progress', 'email', true);
select is((select push || ' ' || email from public.my_notification_channels() where category = 'progress'), 'true true',
  'changing one cell keeps the other');
select throws_ok($$select public.set_notification_channel('invitations', 'email', false)$$, '22023', null,
  'invitation emails are not a choice');
select throws_ok($$select public.set_notification_channel('everything', 'push', false)$$, '22023', null, 'unknown category');
select throws_ok($$select public.set_notification_channel('people', 'sms', true)$$, '22023', null, 'unknown channel');

select pg_temp.act_as('c2');
select is_empty($$select 1 from public.user_settings where user_id = '00000000-0000-0000-0000-0000000000c3'$$,
  'Sam cannot read Mia''s choices');
select throws_ok($$update public.user_settings set notify = '{}' where user_id = '00000000-0000-0000-0000-0000000000c3'$$,
  '42501', null, 'choices are not written directly');
select throws_ok($$update public.user_settings set last_emailed_at = null$$, '42501', null, 'nor the email clock');
select lives_ok($$insert into public.user_settings (user_id, locale) values ('00000000-0000-0000-0000-0000000000c2', 'es')
  on conflict (user_id) do update set locale = excluded.locale$$, 'the language is still saved as before');
select throws_ok($$select * from public.claim_due_emails()$$, '42501', null, 'authenticated cannot claim emails');
select throws_ok($$select * from public.claim_due_pushes()$$, '42501', null, 'authenticated cannot claim pushes');
select throws_ok($$select public.unsubscribe_email('00000000-0000-0000-0000-0000000000c3', array['comments'])$$,
  '42501', null, 'unsubscribing needs the signed link, not a session');

-- ---------------------------------------------------------------- grouped email

select pg_temp.reset();
select pg_temp.note('done_by_recipient', i, '2 minutes', '-90 seconds') from generate_series(1, 3) i;
select is(pg_temp.claim(), 'done_by_recipient/1, done_by_recipient/2, done_by_recipient/3', 'several cards done: one email');

select pg_temp.reset();
select pg_temp.note('done_by_recipient', 1, '1 minute', '-30 seconds');
select pg_temp.note('done_by_recipient', 2, '5 seconds', '25 seconds');
select is(pg_temp.claim(), 'nothing', 'still arriving: wait');
update public.notifications set email_due_at = now() - interval '5 minutes' where todo_id = pg_temp.todo(1);
select is(pg_temp.claim(), 'done_by_recipient/1', 'busy minutes: sent 5 minutes after the first, with what is due');

select pg_temp.reset();
select pg_temp.note('done_by_recipient', 1, '1 minute', '-30 seconds');
select pg_temp.act_system();
insert into public.user_settings (user_id, last_emailed_at) values (pg_temp.u('c1'), now() - interval '10 minutes')
  on conflict (user_id) do update set last_emailed_at = excluded.last_emailed_at;
select is(pg_temp.claim(), 'nothing', 'within the 30 minutes between emails: wait');
update public.user_settings set last_emailed_at = now() - interval '31 minutes' where user_id = pg_temp.u('c1');
select is(pg_temp.claim(), 'done_by_recipient/1', 'the gap over: sent');

select pg_temp.reset();
update public.user_settings set last_emailed_at = now() - interval '5 minutes' where user_id = pg_temp.u('c1');
select pg_temp.note('done_by_recipient', 1, '1 minute', '-30 seconds');
select pg_temp.note('done_by_recipient', 2, '1 minute', '-30 seconds');
select pg_temp.note('mentioned', 3, '31 seconds', '-1 second');
select is(pg_temp.claim(), 'done_by_recipient/1, done_by_recipient/2, mentioned/3',
  'a mention during the gap is sent at once and carries what is waiting');

select pg_temp.reset();
select pg_temp.act_as('c1');
select public.set_notification_channel('progress', 'email', false);
select pg_temp.act_system();
select pg_temp.note('done_by_recipient', 1, '1 minute', '-30 seconds');
select is(pg_temp.claim(), 'nothing', 'category turned off: no email');
select is((select count(*)::int from public.notifications where user_id = pg_temp.u('c1') and email_dropped_at is not null), 1,
  'and it is dropped, not kept waiting');

select pg_temp.reset();
update public.user_settings set last_emailed_at = now() - interval '5 minutes' where user_id = pg_temp.u('c1');
select pg_temp.note('done_by_recipient', 1, '1 minute', '-30 seconds');
select is(pg_temp.claim(), 'nothing', 'waiting for the gap');
update public.notifications set read_at = now() where user_id = pg_temp.u('c1');
update public.user_settings set last_emailed_at = null where user_id = pg_temp.u('c1');
select is(pg_temp.claim(), 'nothing', 'read while waiting: left out');

select pg_temp.reset();
select pg_temp.note('done_by_recipient', 1, '1 minute', '-30 seconds');
select pg_temp.note('done_by_recipient', 2, '1 minute', '-30 seconds');
select is(pg_temp.claim(), 'done_by_recipient/1, done_by_recipient/2', 'claimed together');
select is(pg_temp.claim(), 'nothing', 'a claimed email is not claimed again by an overlapping run');
select public.mark_email_failed(id) from public.notifications where user_id = pg_temp.u('c1');
update public.notifications set email_due_at = now() - interval '1 second' where user_id = pg_temp.u('c1');
select is(pg_temp.claim(), 'done_by_recipient/1, done_by_recipient/2', 'a failed grouped email is retried together');
update public.notifications set email_attempts = 5, email_due_at = now() - interval '1 second' where user_id = pg_temp.u('c1');
select is(pg_temp.claim(), 'nothing', 'not after five attempts');

select pg_temp.reset();
select pg_temp.note('done_by_recipient', 1, '1 minute', '-30 seconds');
select public.mark_email_sent(id) from public.notifications where user_id = pg_temp.u('c1');
select is((select last_emailed_at from public.user_settings where user_id = pg_temp.u('c1')), now(),
  'sending starts the 30 minutes');

-- ---------------------------------------------------------------- push devices

select pg_temp.reset();
select pg_temp.act_as('c1');
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/lena-phone', 'key', 'secret');
select is((select count(*)::int from public.push_subscriptions), 1, 'Lena turns her phone on');
select throws_ok($$select public.save_push_subscription('http://push.example/x', 'key', 'secret')$$, '22023', null,
  'only https push services');
select throws_ok($$select public.save_push_subscription('https://10.0.0.5:8443/admin', 'key', 'secret')$$, '22023', null,
  'nor an address that is not a browser''s push service');
select pg_temp.act_as('c2');
select is_empty($$select 1 from public.push_subscriptions$$, 'Sam cannot see Lena''s devices');
select is_empty($$delete from public.push_subscriptions returning 1$$, 'nor remove them');
select public.save_push_subscription('https://fcm.googleapis.com/fcm/send/lena-phone', 'key2', 'secret2');
select pg_temp.act_system();
select is((select user_id from public.push_subscriptions where endpoint = 'https://fcm.googleapis.com/fcm/send/lena-phone'), pg_temp.u('c2'),
  'a device handed on moves to the person who turned it on');
delete from public.push_subscriptions where user_id = pg_temp.u('c2');

-- ---------------------------------------------------------------- push delivery

select pg_temp.reset();
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (pg_temp.u('c1'), 'https://fcm.googleapis.com/fcm/send/l', 'k', 'a');
select pg_temp.note('mentioned', 1, '10 seconds', '20 seconds');
select is((select count(*)::int from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 0, 'not 30 seconds old yet');
update public.notifications set created_at = now() - interval '31 seconds', updated_at = now() - interval '31 seconds'
  where user_id = pg_temp.u('c1');
select is(pg_temp.claim(), 'nothing', 'the email waits for its push');
select is((select kind || ' ' || jsonb_array_length(devices) from public.claim_due_pushes() where user_id = pg_temp.u('c1')),
  'mentioned 1', 'pushed to the device');
select is((select count(*)::int from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 0, 'each push is tried once');
select public.mark_push_delivered(array_agg(id)) from public.notifications where user_id = pg_temp.u('c1');
select is((select email_due_at from public.notifications where user_id = pg_temp.u('c1')), now() + interval '1 hour',
  'a delivered push moves its email an hour later');

select pg_temp.reset();
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (pg_temp.u('c1'), 'https://fcm.googleapis.com/fcm/send/l', 'k', 'a');
select pg_temp.note('mentioned', 1, '1 minute', '-30 seconds');
select count(*) from public.claim_due_pushes();
select is(pg_temp.claim(), 'mentioned/1', 'push failed everywhere: emailed as without a device');

select pg_temp.reset();
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (pg_temp.u('c1'), 'https://fcm.googleapis.com/fcm/send/l', 'k', 'a');
select pg_temp.act_as('c1');
select public.set_notification_channel('progress', 'push', true);
select pg_temp.act_system();
-- card 5 was reopened before its done news was due
select pg_temp.note('done_by_recipient', 5, '1 minute', null);
select pg_temp.note('mentioned', 1, '1 minute', null);
update public.notifications set read_at = now() where todo_id = pg_temp.todo(1) and user_id = pg_temp.u('c1');
select is((select count(*)::int from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 0,
  'undone in time and read in time: no push');

select pg_temp.reset();
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (pg_temp.u('c1'), 'https://fcm.googleapis.com/fcm/send/l', 'k', 'a');
select pg_temp.note('done_by_recipient', 1, '1 minute', null);
select is((select count(*)::int from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 0,
  'Progress push is off by default');

select pg_temp.reset();
select pg_temp.note('mentioned', 1, '1 minute', null);
select is((select count(*)::int from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 0, 'no device: no push');

select pg_temp.reset();
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (pg_temp.u('c1'), 'https://fcm.googleapis.com/fcm/send/l', 'k', 'a');
insert into public.boards (id, user_id, name, color, position)
  values ('52000000-0000-0000-0000-000000000001', pg_temp.u('c1'), 'Trip', 'blue', 1);
select pg_temp.act_as('c1');
select public.set_notification_channel('people', 'push', true);
select pg_temp.act_system();
insert into public.notifications (user_id, kind, board_id, actor_name, todo_title, created_at)
  values (pg_temp.u('c1'), 'board_joined', '52000000-0000-0000-0000-000000000001', 'Mia', 'Trip', now() - interval '1 minute');
update public.notifications set updated_at = created_at where kind = 'board_joined' and user_id = pg_temp.u('c1');
select is((select board_id from public.claim_due_pushes() where user_id = pg_temp.u('c1')),
  '52000000-0000-0000-0000-000000000001'::uuid, 'board news is pushed with its board');

select pg_temp.reset();
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (pg_temp.u('c1'), 'https://fcm.googleapis.com/fcm/send/l', 'k', 'a');
select pg_temp.note('commented', 1, '1 minute', '-30 seconds');
select is((select count(*)::int from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 1, 'a comment is pushed');
update public.notifications set comment_count = comment_count + 1, updated_at = now() where user_id = pg_temp.u('c1');
select is((select count(*)::int from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 0, 'another comment waits its 30 seconds');
update public.notifications set updated_at = now() - interval '31 seconds' where user_id = pg_temp.u('c1');
select is((select count(*)::int from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 1,
  'and then pushes again, replacing the first on the device');

select pg_temp.reset();
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (pg_temp.u('c1'), 'https://fcm.googleapis.com/fcm/send/l', 'k', 'a');
select pg_temp.act_as('c1');
select public.set_notification_channel('people', 'push', true);
select pg_temp.act_system();
-- Sam's card, which Lena is no longer on
insert into public.todos (id, owner_id, title) values (pg_temp.todo(6), pg_temp.u('c2'), 'Sam''s card');
insert into public.notifications (user_id, kind, todo_id, board_id, actor_name, todo_title, created_at, updated_at) values
  (pg_temp.u('c1'), 'revoked', pg_temp.todo(6), null, 'Sam', 'Sam''s card', now() - interval '1 minute', now() - interval '1 minute'),
  -- an invitation whose invite was already answered: its invite is let go of
  (pg_temp.u('c1'), 'board_invited', null, '52000000-0000-0000-0000-000000000001', 'Sam', 'Trip', now() - interval '1 minute', now() - interval '1 minute');
select is((select string_agg(kind, ', ') from public.claim_due_pushes() where user_id = pg_temp.u('c1')), 'revoked',
  'losing a todo is pushed; an invitation that can no longer be answered is not');

select public.forget_push_subscription('https://fcm.googleapis.com/fcm/send/l');
select is((select count(*)::int from public.push_subscriptions where user_id = pg_temp.u('c1')), 0, 'an expired device is forgotten');

-- ---------------------------------------------------------------- unsubscribe

select pg_temp.reset();
select public.unsubscribe_email(pg_temp.u('c1'), array['comments', 'progress', 'invitations', 'nonsense']);
select pg_temp.act_as('c1');
select is((select string_agg(category || ' ' || email, ', ') from public.my_notification_channels()),
  'for_you true, comments false, progress false, people false, invitations false, reminders true',
  'unsubscribing turns off email for the categories in that email, and nothing else');

select * from finish();
rollback;
