-- Who sees what, worked out once per query instead of once per row. The per-row helpers (is_recipient, is_connected,
-- people_shown_on, ...) stay as they are for single-row callers; tests/access_sets.test.sql checks these sets give the
-- same answers they do.

-- Every card the viewer can read: the ones they own or are on, the ones on a board they own or are on, and everything
-- under those, as far down as lineage() and subtree() go (20 levels).
create function private.visible_todos() returns setof uuid
language sql stable security definer set search_path = '' as $$
  with recursive roots as (
    select id from public.todos where owner_id = auth.uid()
    union
    select todo_id from public.todo_members where user_id = auth.uid() and ended_at is null
    union
    select c.todo_id from public.board_cards c join public.boards b on b.id = c.board_id where b.user_id = auth.uid()
    union
    select c.todo_id from public.board_cards c
    join public.board_members m on m.board_id = c.board_id and m.user_id = auth.uid() and m.ended_at is null
  ), down as (
    select id, 1 as depth from roots
    union all
    select t.id, down.depth + 1 from public.todos t join down on t.parent_id = down.id where down.depth < 20
  )
  select distinct id from down;
$$;
revoke all on function private.visible_todos() from public, anon;
grant execute on function private.visible_todos() to authenticated;

-- Everyone whose profile the viewer may read, the same people as is_connected() says yes to.
create function private.connected_people() returns setof uuid
language sql stable security definer set search_path = '' as $$
  with recursive mine as (
    select id from public.todos where owner_id = auth.uid()
    union
    select todo_id from public.todo_members where user_id = auth.uid() and ended_at is null
  ), up as (
    select t.id, t.parent_id, 1 as depth from public.todos t join mine on mine.id = t.id
    union all
    select t.id, t.parent_id, up.depth + 1 from public.todos t join up on t.id = up.parent_id where up.depth < 20
  ), down as (
    select id, 1 as depth from mine
    union all
    select t.id, down.depth + 1 from public.todos t join down on t.parent_id = down.id where down.depth < 20
  ), chain as (
    select id from up union select id from down
  ), my_boards as (
    select id from public.boards where user_id = auth.uid()
    union
    select board_id from public.board_members where user_id = auth.uid() and ended_at is null
  ), card_up as (
    select t.id, t.parent_id, 1 as depth
    from public.board_cards c join my_boards mb on mb.id = c.board_id join public.todos t on t.id = c.todo_id
    union all
    select t.id, t.parent_id, card_up.depth + 1 from public.todos t join card_up on t.id = card_up.parent_id
    where card_up.depth < 20
  ), shown_up as (
    select t.id, t.parent_id, 1 as depth from private.visible_todos() v(id) join public.todos t on t.id = v.id
    union all
    select t.id, t.parent_id, shown_up.depth + 1 from public.todos t join shown_up on t.id = shown_up.parent_id
    where shown_up.depth < 20
  ), their_boards as (
    select distinct c.board_id from public.board_cards c join shown_up s on s.id = c.todo_id
  )
  -- On the same line of cards, above or below one of the viewer's.
  select t.owner_id from public.todos t join chain on chain.id = t.id
  union
  select m.user_id from public.todo_members m join chain on chain.id = m.todo_id where m.ended_at is null
  -- On a board the viewer is on, or on a card placed there.
  union
  select b.user_id from public.boards b join my_boards mb on mb.id = b.id
  union
  select m.user_id from public.board_members m join my_boards mb on mb.id = m.board_id where m.ended_at is null
  union
  select t.owner_id from public.todos t join card_up on card_up.id = t.id
  union
  select m.user_id from public.todo_members m join card_up on card_up.id = m.todo_id where m.ended_at is null
  -- On a board holding a card the viewer is shown on.
  union
  select b.user_id from public.boards b join their_boards tb on tb.board_id = b.id
  union
  select m.user_id from public.board_members m join their_boards tb on tb.board_id = m.board_id where m.ended_at is null;
$$;
revoke all on function private.connected_people() from public, anon;
grant execute on function private.connected_people() to authenticated;

-- The policies read each set once per statement.
drop policy "recipients read shared todos" on public.todos;
create policy "recipients read shared todos" on public.todos for select to authenticated
  using (id in (select private.visible_todos()));

drop policy "read own and connected profiles" on public.profiles;
create policy "read own and connected profiles" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or id in (select private.connected_people()));

-- Only the viewer's own cards are checked, not every card in the database.
create or replace function public.get_deletable_cards() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select v.id from private.visible_todos() v(id) where private.can_delete_todo(v.id);
$$;

-- The same rows as before, with each card's line walked once for all cards instead of three times per card.
create or replace function public.todo_overview()
returns table (todo_id uuid, parent_id uuid, people uuid[], manages boolean, board_people uuid[])
language sql stable security definer set search_path = '' as $$
  with recursive visible as (
    select id from private.visible_todos() v(id)
  ), up as (
    select v.id as todo_id, t.id as anc, t.parent_id, t.owner_id, 1 as depth
    from visible v join public.todos t on t.id = v.id
    union all
    select up.todo_id, t.id, t.parent_id, t.owner_id, up.depth + 1
    from up join public.todos t on t.id = up.parent_id
    where up.depth < 20
  ), on_card as (
    select up.todo_id, up.owner_id as person from up
    union
    select up.todo_id, m.user_id from up join public.todo_members m on m.todo_id = up.anc and m.ended_at is null
  ), on_board as (
    select up.todo_id, b.user_id as person
    from up join public.board_cards c on c.todo_id = up.anc join public.boards b on b.id = c.board_id
    union
    select up.todo_id, m.user_id
    from up join public.board_cards c on c.todo_id = up.anc
    join public.board_members m on m.board_id = c.board_id and m.ended_at is null
  ), people as (
    select todo_id, array_agg(distinct person) as people
    from (select todo_id, person from on_card union select todo_id, person from on_board) p group by todo_id
  ), board_people as (
    select todo_id, array_agg(distinct person) as people from on_board group by todo_id
  ), manages as (
    select distinct todo_id from up where owner_id = auth.uid()
  )
  select t.id,
    case when exists (select 1 from visible v2 where v2.id = t.parent_id) then t.parent_id end,
    coalesce(p.people, '{}'),
    m.todo_id is not null,
    coalesce(bp.people, '{}')
  from visible v
  join public.todos t on t.id = v.id
  left join people p on p.todo_id = t.id
  left join board_people bp on bp.todo_id = t.id
  left join manages m on m.todo_id = t.id;
$$;
