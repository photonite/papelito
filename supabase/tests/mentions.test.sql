begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- e1 owner Lena, e2 Sam and e3 Mia members, e4 Ravi on the card only through a board, e5 Jo outsider
create function pg_temp.act_as(p text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || p, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end; $$;
create function pg_temp.act_system() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'none', true);
end; $$;
create function pg_temp.uid(p text) returns uuid language sql as
  $$ select ('00000000-0000-0000-0000-0000000000' || p)::uuid $$;
create function pg_temp.t() returns uuid language sql as $$ select '73000000-0000-0000-0000-000000000001'::uuid $$;
create function pg_temp.secret() returns uuid language sql as $$ select '73000000-0000-0000-0000-000000000002'::uuid $$;
create function pg_temp.at(p text) returns text language sql as $$ select '@[u:' || pg_temp.uid(p) || ']' $$;
create function pg_temp.h(p text) returns text language sql as
  $$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;
-- Someone's unread notifications on the card, as "kind,kind" or "none".
create function pg_temp.unread(p text) returns text language sql security definer as $$
  select coalesce(string_agg(kind, ',' order by kind), 'none') from public.notifications
  where read_at is null and todo_id = pg_temp.t() and user_id = pg_temp.uid(p);
$$;
create function pg_temp.invite_of(p text) returns uuid language sql security definer as
  $$ select id from public.todo_invites where invited_email = p $$;
create function pg_temp.mentions_of(p text) returns integer language sql security definer as
  $$ select count(*)::int from public.notifications where user_id = pg_temp.uid(p) and kind = 'mentioned' $$;
create function pg_temp.read_all() returns void language sql security definer as
  $$ update public.notifications set read_at = now() where todo_id = pg_temp.t() and read_at is null $$;
create function pg_temp.describe(p text) returns boolean language sql as $$
  select public.set_todo_description(pg_temp.t(), p, (select description_version from public.todos where id = pg_temp.t()));
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  (pg_temp.uid('e1'), 'lena@mentions.test', now(), '{"full_name":"Lena"}'),
  (pg_temp.uid('e2'), 'sam@mentions.test',  now(), '{"full_name":"Sam"}'),
  (pg_temp.uid('e3'), 'mia@mentions.test',  now(), '{"full_name":"Mia"}'),
  (pg_temp.uid('e4'), 'ravi@mentions.test', now(), '{"full_name":"Ravi"}'),
  (pg_temp.uid('e5'), 'jo@mentions.test',   now(), '{"full_name":"Jo"}');

insert into public.todos (id, owner_id, title) values
  (pg_temp.t(), pg_temp.uid('e1'), 'trip'),
  (pg_temp.secret(), pg_temp.uid('e1'), 'surprise party');
insert into public.boards (id, user_id, name, color, position, is_shared) values
  ('73000000-0000-0000-0000-000000000011', pg_temp.uid('e1'), 'Travel', 'blue', 1, true);
insert into public.board_members (board_id, user_id) values ('73000000-0000-0000-0000-000000000011', pg_temp.uid('e4'));
insert into public.board_cards (board_id, todo_id) values ('73000000-0000-0000-0000-000000000011', pg_temp.t());

select pg_temp.act_as('e1');
select public.replace_todo_link(pg_temp.t(), pg_temp.h('link'));
select pg_temp.act_as('e2'); select public.accept_share('link');
select pg_temp.act_as('e3'); select public.accept_share('link');

-- Length
select pg_temp.act_as('e2');
select ok(pg_temp.describe(repeat('a', 1990) || repeat(pg_temp.at('e3'), 5)), '1990 shown characters with 5 mentions fit');
select throws_ok(format($$ select pg_temp.describe(%L) $$, repeat('#[c:' || pg_temp.t() || '] ', 51)), '23514', null, '51 mentions are refused');
select lives_ok(format($$ select public.add_comment(pg_temp.t(), %L) $$, pg_temp.at('e1')), 'a comment of only a mention is not empty');
select pg_temp.act_as('e2');
select pg_temp.describe('');

-- Who can be mentioned
select throws_ok(format($$ select pg_temp.describe(%L) $$, 'hi ' || pg_temp.at('e5')), '42501', null, 'a member cannot mention someone not on the card');
select throws_ok(format($$ select public.add_comment(pg_temp.t(), %L) $$, 'hi ' || pg_temp.at('e5')), '42501', null, 'nor in a comment');
select pg_temp.act_as('e1');
select public.invite_to_todo(pg_temp.t(), 'jo@mentions.test', pg_temp.h('jo'));
select pg_temp.act_as('e2');
select throws_ok(format($$ select pg_temp.describe(%L) $$, '@[i:' || pg_temp.invite_of('jo@mentions.test') || ']'), '42501', null, 'a member cannot mention an invite');
select pg_temp.act_as('e1');
select throws_ok(format($$ select pg_temp.describe(%L) $$, '@[i:' || gen_random_uuid() || ']'), '42501', null, 'nor the owner an invite of another card');

-- Notifications for a description mention
select pg_temp.read_all();
select pg_temp.act_as('e2');
select pg_temp.describe('ask ' || pg_temp.at('e3') || ' and ' || pg_temp.at('e2'));
select is(pg_temp.unread('e3'), 'mentioned', 'the person mentioned in the description is notified');
select is(pg_temp.unread('e2'), 'none', 'mentioning yourself notifies nobody');
select is(pg_temp.unread('e1'), 'none', 'nobody else is notified of the description edit');
select pg_temp.describe('ask ' || pg_temp.at('e3') || ' and ' || pg_temp.at('e2') || ' soon');
select is(pg_temp.mentions_of('e3'), 1, 'saving again leaves the mention alone');
select pg_temp.describe('ask ' || pg_temp.at('e4'));
select is(pg_temp.unread('e4'), 'mentioned', 'a person on the card only through a board is notified');
select is(pg_temp.unread('e3'), 'none', 'a removed mention takes back its unread notification');

-- Comment mentions
select pg_temp.read_all();
select pg_temp.act_as('e2');
select public.add_comment(pg_temp.t(), pg_temp.at('e3') || ' can you check?');
select is(pg_temp.unread('e3'), 'mentioned', 'the mentioned person gets only the mention notification');
select is(pg_temp.unread('e1'), 'commented', 'the others get the comment notification');
select public.edit_comment((select max(id) from public.todo_entries where todo_id = pg_temp.t()), 'never mind');
select is(pg_temp.unread('e3'), 'none', 'editing the mention away takes the notification back');
select public.edit_comment((select max(id) from public.todo_entries where todo_id = pg_temp.t()), 'ok ' || pg_temp.at('e3'));
select is(pg_temp.unread('e3'), 'mentioned', 'a mention added by an edit notifies');
select public.delete_comment((select max(id) from public.todo_entries where todo_id = pg_temp.t()));
select is(pg_temp.unread('e3'), 'none', 'deleting the comment takes the notification back');

-- Reading the card reads the mention
select public.add_comment(pg_temp.t(), 'hey ' || pg_temp.at('e3'));
select pg_temp.act_as('e3');
select public.mark_comments_read(pg_temp.t());
select is(pg_temp.unread('e3'), 'none', 'opening the card reads the mention');

-- The email for a mention through a board is kept; the details show the comment
select pg_temp.act_as('e2');
select pg_temp.describe('for ' || pg_temp.at('e4'));
select pg_temp.act_system();
update public.notifications set read_at = null where user_id = pg_temp.uid('e4');
update public.notifications set email_due_at = now() - interval '1 second' where kind = 'mentioned' and user_id = pg_temp.uid('e4') and read_at is null;
update public.notifications set email_dropped_at = now() where not (kind = 'mentioned' and user_id = pg_temp.uid('e4')) and email_sent_at is null;
select is((select string_agg(email, ',') from public.claim_due_emails() where kind = 'mentioned'), 'ravi@mentions.test', 'a board person mentioned gets the email');

-- Resolving
select pg_temp.act_as('e1');
select public.invite_to_todo(pg_temp.t(), 'dana@mentions.test', pg_temp.h('dana'));
select pg_temp.describe('with @[i:' || pg_temp.invite_of('dana@mentions.test') || '] and #[c:' || pg_temp.secret() || '] and #[c:' || gen_random_uuid() || ']');
select is((select count(*)::int from jsonb_each(public.resolve_mentions(array[pg_temp.t()])) e where e.value->>'email' = 'dana@mentions.test'), 1, 'the owner sees the invited address');
select is((select count(*)::int from jsonb_each(public.resolve_mentions(array[pg_temp.t()])) e where e.value->>'state' = 'card'), 1, 'the owner sees the title of their own card');
select pg_temp.act_as('e2');
select is((select string_agg(e.value->>'state', ',' order by e.value->>'state') from jsonb_each(public.resolve_mentions(array[pg_temp.t()])) e where e.key like 'i:%' or e.key like 'c:%'), 'deleted,invited,private', 'a member gets states, not the address or the private title');
select is((select count(*)::int from jsonb_each(public.resolve_mentions(array[pg_temp.t()])) e where e.value::text like '%dana@%' or e.value::text like '%surprise%'), 0, 'nothing in it names the invitee or the private card');
select pg_temp.act_as('e5');
select is(public.resolve_mentions(array[pg_temp.t()]), '{}'::jsonb, 'someone not on the card resolves nothing');
select pg_temp.act_as('e2');
select is(public.resolve_mentions(array[pg_temp.secret()]), '{}'::jsonb, 'nor does a member for a card that is not theirs');

-- Mentioning an address
select pg_temp.act_as('e1');
select is(public.mention_invite(pg_temp.t(), 'mia@mentions.test', pg_temp.h('x'))->>'id', pg_temp.uid('e3')::text, 'an address of someone on the card finds them');
select is(public.mention_invite(pg_temp.t(), 'dana@mentions.test', pg_temp.h('y'))->>'status', 'exists', 'an address already invited finds the invite');
select pg_temp.act_as('e2');
select throws_ok($$ select public.mention_invite(pg_temp.t(), 'new@mentions.test', pg_temp.h('z')) $$, '42501', null, 'a member cannot invite by mention');

select * from finish();
rollback;
