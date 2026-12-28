begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- The set versions of the read rules must agree with the per-row helpers for every person and every row in the
-- database: this file's people below, and whatever other data the database holds (CI loads noise first).

-- Olga owns the cards. Mia is on Plan, Eve left it, Sid is on its subtask, Dee is on the top of a line of 22 cards.
-- Bo owns the shared board Trip with Bea (member), Ada (admin) and Ned (left); Plan's sibling Pack is on it.
-- Quin owns the board Desk, which holds Olga's card Plan. Xan is on nothing.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('ac050000-0000-0000-0000-000000000001', 'as-olga@example.test', now(), '{"full_name":"Olga"}'),
  ('ac050000-0000-0000-0000-000000000002', 'as-mia@example.test', now(), '{"full_name":"Mia"}'),
  ('ac050000-0000-0000-0000-000000000003', 'as-eve@example.test', now(), '{"full_name":"Eve"}'),
  ('ac050000-0000-0000-0000-000000000004', 'as-sid@example.test', now(), '{"full_name":"Sid"}'),
  ('ac050000-0000-0000-0000-000000000005', 'as-dee@example.test', now(), '{"full_name":"Dee"}'),
  ('ac050000-0000-0000-0000-000000000006', 'as-bo@example.test', now(), '{"full_name":"Bo"}'),
  ('ac050000-0000-0000-0000-000000000007', 'as-bea@example.test', now(), '{"full_name":"Bea"}'),
  ('ac050000-0000-0000-0000-000000000008', 'as-ada@example.test', now(), '{"full_name":"Ada"}'),
  ('ac050000-0000-0000-0000-000000000009', 'as-ned@example.test', now(), '{"full_name":"Ned"}'),
  ('ac050000-0000-0000-0000-00000000000a', 'as-quin@example.test', now(), '{"full_name":"Quin"}'),
  ('ac050000-0000-0000-0000-00000000000b', 'as-xan@example.test', now(), '{"full_name":"Xan"}');
insert into public.boards (id, user_id, name, color, position, is_shared) values
  ('ac050000-0000-0000-0000-000000000101', 'ac050000-0000-0000-0000-000000000006', 'Trip', 'blue', 1, true),
  ('ac050000-0000-0000-0000-000000000102', 'ac050000-0000-0000-0000-00000000000a', 'Desk', 'green', 1, true);
insert into public.board_members (board_id, user_id, role, ended_at, end_reason) values
  ('ac050000-0000-0000-0000-000000000101', 'ac050000-0000-0000-0000-000000000007', 'member', null, null),
  ('ac050000-0000-0000-0000-000000000101', 'ac050000-0000-0000-0000-000000000008', 'admin', null, null),
  ('ac050000-0000-0000-0000-000000000101', 'ac050000-0000-0000-0000-000000000009', 'member', now(), 'left');

insert into public.todos (id, owner_id, title) values
  ('ac050000-0000-0000-0000-000000000201', 'ac050000-0000-0000-0000-000000000001', 'Plan'),
  ('ac050000-0000-0000-0000-000000000202', 'ac050000-0000-0000-0000-000000000001', 'Pack'),
  ('ac050000-0000-0000-0000-000000000203', 'ac050000-0000-0000-0000-00000000000b', 'Alone'),
  ('ac050000-0000-0000-0000-000000000300', 'ac050000-0000-0000-0000-000000000001', 'Deep 1');
insert into public.todos (id, owner_id, title, parent_id) values
  ('ac050000-0000-0000-0000-000000000211', 'ac050000-0000-0000-0000-000000000001', 'Plan, step', 'ac050000-0000-0000-0000-000000000201'),
  ('ac050000-0000-0000-0000-000000000212', 'ac050000-0000-0000-0000-000000000004', 'Plan, step, Sid''s', 'ac050000-0000-0000-0000-000000000211'),
  ('ac050000-0000-0000-0000-000000000221', 'ac050000-0000-0000-0000-000000000007', 'Pack, Bea''s step', 'ac050000-0000-0000-0000-000000000202');
-- A line of 22 cards, two more than lineage() and subtree() walk.
insert into public.todos (id, owner_id, title, parent_id)
select ('ac050000-0000-0000-0000-000000000' || (300 + n)::text)::uuid, 'ac050000-0000-0000-0000-000000000001', 'Deep ' || (n + 1),
       ('ac050000-0000-0000-0000-000000000' || (300 + n - 1)::text)::uuid
from generate_series(1, 21) n order by n;
insert into public.todo_members (todo_id, user_id, ended_at, end_reason) values
  ('ac050000-0000-0000-0000-000000000201', 'ac050000-0000-0000-0000-000000000002', null, null),
  ('ac050000-0000-0000-0000-000000000201', 'ac050000-0000-0000-0000-000000000003', now(), 'left'),
  ('ac050000-0000-0000-0000-000000000211', 'ac050000-0000-0000-0000-000000000004', null, null),
  ('ac050000-0000-0000-0000-000000000300', 'ac050000-0000-0000-0000-000000000005', null, null);
insert into public.board_cards (board_id, todo_id) values
  ('ac050000-0000-0000-0000-000000000101', 'ac050000-0000-0000-0000-000000000202'),
  ('ac050000-0000-0000-0000-000000000102', 'ac050000-0000-0000-0000-000000000201');

-- Something in each table read with a card: comments on a board card and on a subtask, an assignee, an attachment.
insert into public.todo_entries (todo_id, kind, author_id, author_name, body) values
  ('ac050000-0000-0000-0000-000000000202', 'text', 'ac050000-0000-0000-0000-000000000007', 'Bea', 'Bring the tent'),
  ('ac050000-0000-0000-0000-000000000212', 'text', 'ac050000-0000-0000-0000-000000000004', 'Sid', 'Done my part');
insert into public.todo_assignees (todo_id, user_id) values
  ('ac050000-0000-0000-0000-000000000211', 'ac050000-0000-0000-0000-000000000004');
insert into public.todo_attachments (todo_id, added_by, name, url) values
  ('ac050000-0000-0000-0000-000000000212', 'ac050000-0000-0000-0000-000000000004', 'map.pdf', 'https://example.test/map.pdf');

create function pg_temp.act(p_user uuid) returns void language sql as
  $$ select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true) $$;
create function pg_temp.sorted(p uuid[]) returns uuid[] language sql immutable as
  $$ select coalesce(array(select x from unnest(p) x order by x), '{}') $$;

-- todo_overview() as it was before the set version, kept here as the reference.
create function pg_temp.old_overview()
returns table (todo_id uuid, parent_id uuid, people uuid[], manages boolean, board_people uuid[]) language sql as $$
  with mine as (
    select id from public.todos where owner_id = auth.uid()
    union
    select todo_id from public.todo_members where user_id = auth.uid() and ended_at is null
    union
    select todo_id from public.board_cards where private.board_role(board_id) is not null
  ), visible as (
    select distinct s.id from mine cross join lateral private.subtree(mine.id) s
  )
  select t.id,
    case when exists (select 1 from visible v where v.id = t.parent_id) then t.parent_id end,
    array(select p from private.people_shown_on(t.id) p),
    private.manages_todo(t.id),
    array(select p from private.board_people_on(t.id) p)
  from visible v join public.todos t on t.id = v.id;
$$;

-- Rows where the old and the new answer differ, for every person.
create function pg_temp.todo_differences() returns table (who uuid, todo uuid) language plpgsql as $$
declare u uuid;
begin
  for u in select id from auth.users loop
    perform pg_temp.act(u);
    return query
      ((select u, t.id from public.todos t where t.owner_id = u or private.is_recipient(t.id))
       except (select u, v.id from private.visible_todos() v(id)))
      union all
      ((select u, v.id from private.visible_todos() v(id))
       except (select u, t.id from public.todos t where t.owner_id = u or private.is_recipient(t.id)));
  end loop;
end $$;
create function pg_temp.profile_differences() returns table (who uuid, profile uuid) language plpgsql as $$
declare u uuid;
begin
  for u in select id from auth.users loop
    perform pg_temp.act(u);
    return query
      select u, p.id from public.profiles p
      where (p.id = u or private.is_connected(p.id)) is distinct from (p.id = u or p.id in (select private.connected_people()));
  end loop;
end $$;
create function pg_temp.overview_differences() returns table (who uuid, todo uuid) language plpgsql as $$
declare u uuid;
begin
  for u in select id from auth.users loop
    perform pg_temp.act(u);
    return query
      with o as (select o.todo_id, o.parent_id, pg_temp.sorted(o.people) people, o.manages, pg_temp.sorted(o.board_people) board_people from pg_temp.old_overview() o),
           n as (select n.todo_id, n.parent_id, pg_temp.sorted(n.people) people, n.manages, pg_temp.sorted(n.board_people) board_people from public.todo_overview() n)
      select u, d.todo_id from ((select * from o except select * from n) union all (select * from n except select * from o)) d;
  end loop;
end $$;

create function pg_temp.deletable_differences() returns table (who uuid, todo uuid) language plpgsql as $$
declare u uuid;
begin
  for u in select id from auth.users loop
    perform pg_temp.act(u);
    return query
      with o as (select t.id from public.todos t
                 where (private.owns_todo(t.id) or private.is_recipient(t.id)) and private.can_delete_todo(t.id)),
           n as (select d.id from public.get_deletable_cards() d(id))
      select u, d.id from ((select * from o except select * from n) union all (select * from n except select * from o)) d;
  end loop;
end $$;

-- The rows each person reads, under the policies, from the tables read with a card, against the per-row rule.
create function pg_temp.detail_differences() returns table (who uuid, tbl text) language plpgsql as $$
declare u uuid; t text; expected text; actual text;
begin
  for u in select id from auth.users loop
    foreach t in array array['todo_members', 'todo_assignees', 'todo_attachments', 'todo_entries', 'todo_activity'] loop
      perform pg_temp.act(u);
      execute format('select coalesce(string_agg(x.ctid::text, '','' order by x.ctid), '''') from public.%I x where %s', t,
        case when t = 'todo_members' then 'x.user_id = $1 or private.owns_todo(x.todo_id) or private.is_recipient(x.todo_id)'
             else 'private.owns_todo(x.todo_id) or private.is_recipient(x.todo_id)' end)
        into expected using u;
      execute 'set local role authenticated';
      execute format('select coalesce(string_agg(x.ctid::text, '','' order by x.ctid), '''') from public.%I x', t) into actual;
      execute 'reset role';
      if expected is distinct from actual then who := u; tbl := t; return next; end if;
    end loop;
  end loop;
end $$;

select is_empty('select * from pg_temp.detail_differences()',
  'members, assignees, attachments, comments and activity: everyone reads the rows the per-row rule gave');
select is_empty('select * from pg_temp.deletable_differences()', 'get_deletable_cards() gives the same cards as before, for everyone');
select is_empty('select * from pg_temp.todo_differences()', 'visible_todos() reads the same cards as the per-row rules, for everyone');
select is_empty('select * from pg_temp.profile_differences()', 'connected_people() reads the same profiles as is_connected(), for everyone');
select is_empty('select * from pg_temp.overview_differences()', 'todo_overview() gives the same rows as before, for everyone');

-- The fixture reaches each path, so the comparisons above are not vacuous.
select pg_temp.act('ac050000-0000-0000-0000-000000000005');
select ok('ac050000-0000-0000-0000-000000000319'::uuid in (select private.visible_todos()), 'Dee sees the 20th card under her own');
select ok('ac050000-0000-0000-0000-000000000320'::uuid not in (select private.visible_todos()), 'but not the 21st: the walk stops at 20');
select pg_temp.act('ac050000-0000-0000-0000-000000000003');
select ok('ac050000-0000-0000-0000-000000000201'::uuid not in (select private.visible_todos()), 'Eve, who left Plan, no longer sees it');
select pg_temp.act('ac050000-0000-0000-0000-000000000009');
select ok('ac050000-0000-0000-0000-000000000202'::uuid not in (select private.visible_todos()), 'Ned, who left Trip, no longer sees Pack');
select pg_temp.act('ac050000-0000-0000-0000-000000000007');
select ok('ac050000-0000-0000-0000-000000000202'::uuid in (select private.visible_todos()), 'Bea sees Pack through the board');
select ok('ac050000-0000-0000-0000-000000000001'::uuid in (select private.connected_people()), 'Bea is connected to Olga through a card on her board');
select pg_temp.act('ac050000-0000-0000-0000-00000000000a');
select ok('ac050000-0000-0000-0000-000000000212'::uuid in (select private.visible_todos()), 'Quin sees the subtasks of the card on Desk');
select ok('ac050000-0000-0000-0000-000000000002'::uuid in (select private.connected_people()), 'Quin is connected to Mia, who is on the card on Desk');
select ok('ac050000-0000-0000-0000-000000000004'::uuid not in (select private.connected_people()),
  'but not to Sid, who is only on a subtask under it, as is_connected() has it');
select pg_temp.act('ac050000-0000-0000-0000-000000000002');
select ok('ac050000-0000-0000-0000-00000000000a'::uuid in (select private.connected_people()),
  'Mia is connected to Quin, whose board holds a card she is on');
select pg_temp.act('ac050000-0000-0000-0000-00000000000b');
select is((select count(*) from private.connected_people() p where p <> 'ac050000-0000-0000-0000-00000000000b'), 0::bigint,
  'Xan is connected to no one');

select * from finish();
rollback;
