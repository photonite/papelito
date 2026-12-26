-- Dates on notes, an optional time in a named zone, and repeating cards (series).
-- A series is one card with a rule. Its occurrences are worked out from the rule (src/lib/todos/repeat.ts and
-- private.falls_on below, which share repeat.fixture.json in their tests) and nothing is stored for one until it is done,
-- skipped (public.card_occurrences) or written in (a card held by the series with occurrence_date set).

-- Columns ------------------------------------------------------------------------------------------

alter table public.todos
  add column due_time time(0),
  add column time_zone text,
  add column repeat jsonb,
  add column occurrence_date date;

-- A note may have a date now: it is never overdue, which the app decides, not the database.
alter table public.todos drop constraint todos_kind_due_check;
alter table public.todos add constraint todos_time_needs_date check (due_time is null or due_date is not null);
alter table public.todos add constraint todos_zone_with_time check ((due_time is null) = (time_zone is null));
-- An occurrence card has no status of its own: whether it is done is in card_occurrences.
alter table public.todos drop constraint todos_kind_status_check;
alter table public.todos add constraint todos_kind_status_check check ((kind = 'todo' and occurrence_date is null) = (status is not null));
alter table public.todos add constraint todos_occurrence_shape check (
  occurrence_date is null or (parent_id is not null and repeat is null and due_date is null)
);
create unique index todos_occurrence_idx on public.todos (parent_id, occurrence_date) where occurrence_date is not null;

grant select (due_time, time_zone, repeat, occurrence_date) on public.todos to authenticated;
grant insert (due_time, time_zone, repeat) on public.todos to authenticated;
grant update (due_time, time_zone, repeat) on public.todos to authenticated;

-- Rules ----------------------------------------------------------------------------------------------

-- The shapes repeat.ts parseRepeat accepts, and nothing else.
create function private.valid_repeat(r jsonb, start date) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  until_day date;
begin
  if start is null or jsonb_typeof(r) is distinct from 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(r) k where k not in ('freq', 'every', 'weekdays', 'until', 'count')) then return false; end if;
  if coalesce(r->>'freq', '') not in ('day', 'week', 'month', 'year') then return false; end if;
  if jsonb_typeof(r->'every') is distinct from 'number' or (r->>'every') !~ '^[0-9]{1,2}$' or (r->>'every')::int < 1 then return false; end if;
  if r->>'freq' = 'week' then
    if jsonb_typeof(r->'weekdays') is distinct from 'array' or jsonb_array_length(r->'weekdays') = 0 then return false; end if;
    if exists (select 1 from jsonb_array_elements(r->'weekdays') d where jsonb_typeof(d) <> 'number' or d::text !~ '^[1-7]$') then return false; end if;
  elsif r ? 'weekdays' then
    return false;
  end if;
  if r ? 'until' and r ? 'count' then return false; end if;
  if r ? 'until' then
    if jsonb_typeof(r->'until') is distinct from 'string' or (r->>'until') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
    begin
      until_day := (r->>'until')::date;
    exception when others then
      return false;
    end;
    if to_char(until_day, 'YYYY-MM-DD') <> r->>'until' or until_day < start then return false; end if;
  end if;
  if r ? 'count' and (jsonb_typeof(r->'count') is distinct from 'number' or (r->>'count') !~ '^[0-9]{1,3}$' or (r->>'count')::int < 1) then
    return false;
  end if;
  return true;
end;
$$;

alter table public.todos add constraint todos_repeat_check check (repeat is null or private.valid_repeat(repeat, due_date));

-- Whether a valid rule from `start` falls on `d`, its end included. Mirrors repeat.ts fallsOn.
create function private.falls_on(r jsonb, start date, d date) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  freq text := r->>'freq';
  every int := (r->>'every')::int;
  days int[];
  sw int;
  dw int;
  k int;
  md int;
  step int;
  idx int;
  target date;
begin
  if d < start then return false; end if;
  if r ? 'until' and d > (r->>'until')::date then return false; end if;
  if d = start then
    idx := 0;
  elsif freq = 'day' then
    if (d - start) % every <> 0 then return false; end if;
    idx := (d - start) / every;
  elsif freq = 'week' then
    days := array(select distinct x::int from jsonb_array_elements_text(r->'weekdays') x order by 1);
    sw := extract(isodow from start);
    dw := extract(isodow from d);
    k := ((d - dw) - (start - sw)) / 7;
    if k % every <> 0 or not (dw = any (days)) then return false; end if;
    k := k / every;
    if k = 0 then
      idx := 1 + (select count(*) from unnest(days) w where w > sw and w < dw);
    else
      idx := 1 + (select count(*) from unnest(days) w where w > sw) + (k - 1) * cardinality(days)
        + (select count(*) from unnest(days) w where w < dw);
    end if;
  else
    step := every * case when freq = 'year' then 12 else 1 end;
    md := (extract(year from d)::int - extract(year from start)::int) * 12 + extract(month from d)::int - extract(month from start)::int;
    if md % step <> 0 then return false; end if;
    target := (date_trunc('month', start) + make_interval(months => md))::date;
    -- The start's day of the month, or the month's last day when it is shorter.
    target := least(target + (extract(day from start)::int - 1), (target + interval '1 month' - interval '1 day')::date);
    if target <> d then return false; end if;
    idx := md / step;
  end if;
  if r ? 'count' and idx >= (r->>'count')::int then return false; end if;
  return true;
end;
$$;

-- A zone is a name Postgres knows, which is also what Intl in the browser gives. A check cannot read a table.
create function private.check_time_zone() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.time_zone is not null and not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone) then
    raise exception 'unknown time zone %', new.time_zone using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger todos_time_zone
  before insert or update of time_zone on public.todos
  for each row when (new.time_zone is not null)
  execute function private.check_time_zone();

-- Occurrences -----------------------------------------------------------------------------------------

-- A row only while an occurrence is done or skipped. Only the functions below write here. Not in the Realtime publication:
-- each change writes an activity entry on the series, which is how other screens hear of it.
create table public.card_occurrences (
  series_id uuid not null references public.todos (id) on delete cascade,
  on_date date not null,
  state text not null check (state in ('done', 'skipped')),
  actor_id uuid references auth.users (id) on delete set null,
  at timestamptz not null default now(),
  primary key (series_id, on_date)
);
alter table public.card_occurrences enable row level security;
revoke all on public.card_occurrences from public, anon, authenticated;
grant select (series_id, on_date, state) on public.card_occurrences to authenticated;
-- Whoever can read the series reads its occurrences: the policy on todos decides.
create policy "people who see a series see its occurrences" on public.card_occurrences
  for select to authenticated using (exists (select 1 from public.todos t where t.id = series_id));

-- Mark one occurrence done or skipped, or clear it (null). A new mark must fall on the rule; clearing an old one need not,
-- so a mark made before the rule changed can still be taken back. Clearing a done mark of one's own within 30 seconds is
-- an undo: the notifications it made go, as for an undone completion.
create function public.set_occurrence(p_series_id uuid, p_on date, p_state text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.todos;
  prev public.card_occurrences;
  news text;
  parent_owner uuid;
  person uuid;
begin
  if p_state is not null and p_state not in ('done', 'skipped') then
    raise exception 'unknown state' using errcode = '22023';
  end if;
  select * into s from public.todos where id = p_series_id for no key update;
  if not found or not (private.owns_todo(p_series_id) or private.is_recipient(p_series_id)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_state = 'done' and s.kind <> 'todo' then
    raise exception 'only a todo is done' using errcode = '23514';
  end if;
  select * into prev from public.card_occurrences where series_id = p_series_id and on_date = p_on;

  if p_state is null then
    if prev.series_id is null then return; end if;
    delete from public.card_occurrences where series_id = p_series_id and on_date = p_on;
    if prev.state = 'done' and prev.actor_id = auth.uid() and prev.at > now() - interval '30 seconds' then
      delete from public.notifications
      where todo_id = p_series_id and kind in ('done_by_owner', 'done_by_recipient') and created_at >= prev.at;
    end if;
    perform private.log_activity(p_series_id, 'occurrence_cleared', prev.state, p_on::text);
    return;
  end if;

  if prev.state = p_state then return; end if;
  if prev.series_id is null and (s.repeat is null or not private.falls_on(s.repeat, s.due_date, p_on)) then
    raise exception 'the series does not fall on %', p_on using errcode = '23514';
  end if;
  insert into public.card_occurrences (series_id, on_date, state, actor_id)
  values (p_series_id, p_on, p_state, auth.uid())
  on conflict (series_id, on_date) do update set state = excluded.state, actor_id = excluded.actor_id, at = now();
  perform private.log_activity(p_series_id, 'occurrence_' || p_state, null, p_on::text);

  -- Done is news as a completion is (private.notify_status_change); skipping is not.
  if p_state <> 'done' then return; end if;
  if s.parent_id is null and not exists (select 1 from public.todo_members where todo_id = s.id and ended_at is null) then
    return;
  end if;
  news := case when auth.uid() is not distinct from s.owner_id then 'done_by_owner' else 'done_by_recipient' end;
  select owner_id into parent_owner from public.todos where id = s.parent_id;
  for person in select p from private.people_on(s.id) p loop
    perform private.notify(person, news, s.id, s.title || ' · ' || to_char(p_on, 'YYYY-MM-DD'),
      case when s.parent_id is null then news = 'done_by_recipient' and person = s.owner_id
      else person in (s.owner_id, parent_owner) end);
  end loop;
end;
$$;
revoke all on function public.set_occurrence(uuid, date, text) from public, anon;
grant execute on function public.set_occurrence(uuid, date, text) to authenticated;

-- The card that holds what is written in one occurrence, made the first time it is needed.
create function public.occurrence_card(p_series_id uuid, p_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.todos;
  tid uuid;
begin
  select * into s from public.todos where id = p_series_id for no key update;
  if not found or not (private.owns_todo(p_series_id) or private.is_recipient(p_series_id)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select id into tid from public.todos where parent_id = p_series_id and occurrence_date = p_on;
  if found then return tid; end if;
  if s.repeat is null or not private.falls_on(s.repeat, s.due_date, p_on) then
    raise exception 'the series does not fall on %', p_on using errcode = '23514';
  end if;
  if (select count(*) from private.lineage(p_series_id)) >= 10 then
    raise exception 'subtasks can be nested 10 levels deep' using errcode = '23514';
  end if;
  insert into public.todos (owner_id, parent_id, kind, title, color, paper, occurrence_date)
  values (auth.uid(), p_series_id, s.kind, left(s.title, 187) || ' · ' || to_char(p_on, 'YYYY-MM-DD'), s.color, s.paper, p_on)
  returning id into tid;
  return tid;
end;
$$;
revoke all on function public.occurrence_card(uuid, date) from public, anon;
grant execute on function public.occurrence_card(uuid, date) to authenticated;

-- Guard: an occurrence card is born without a status and stays an occurrence of its date ------------------------------

create or replace function private.guard_todo() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  allowed boolean;
begin
  if tg_op = 'INSERT' then
    new.status := case when new.kind = 'note' or new.occurrence_date is not null then null else coalesce(new.status, 'open') end;
    if new.status is not null and new.status not in ('open', 'done') then
      raise exception 'invalid initial status %', new.status using errcode = '23514';
    end if;
    new.description_version := 0;
    return new;
  end if;

  if new.owner_id is distinct from old.owner_id and coalesce(current_setting('todo_max.handover', true), '') <> 'on' then
    raise exception 'the owner of a todo cannot be changed' using errcode = '42501';
  end if;
  if new.parent_id is distinct from old.parent_id then
    raise exception 'a todo cannot be moved' using errcode = '42501';
  end if;
  if new.occurrence_date is distinct from old.occurrence_date then
    raise exception 'an occurrence keeps its date' using errcode = '42501';
  end if;
  if new.kind is distinct from old.kind and coalesce(current_setting('todo_max.kind_change', true), '') <> 'on' then
    raise exception 'the kind of a card changes through set_card_kind' using errcode = '42501';
  end if;
  if new.parent_id is not null and pg_trigger_depth() = 1
     and (new.color, new.paper) is distinct from (old.color, old.paper) then
    raise exception 'a subtask has the color and paper of its todo' using errcode = '42501';
  end if;
  new.description_version := old.description_version
    + case when new.description is distinct from old.description then 1 else 0 end;

  if new.kind = old.kind and new.status is distinct from old.status and not private.is_undo(new.id) then
    if new.parent_id is not null then
      allowed := new.status in ('open', 'in_progress', 'done');
    elsif not exists (select 1 from public.todo_members where todo_id = new.id and ended_at is null) then
      allowed := new.status = 'done' or (new.status = 'open' and old.status <> 'open')
        or (old.status = 'open' and new.status = 'in_progress' and private.has_board_access(new.id));
    else
      allowed := case
        when old.status = 'open' and new.status = 'accepted' then true
        when old.status = 'accepted' and new.status = 'in_progress' then
          exists (select 1 from public.todo_members where todo_id = new.id and user_id = auth.uid() and ended_at is null)
          or exists (select 1 from public.todo_assignees where todo_id = new.id and user_id = auth.uid())
          or private.has_board_access(new.id)
        when old.status in ('accepted', 'in_progress') and new.status = 'done' then true
        when old.status = 'done' and new.status = 'accepted' then true
        else false
      end;
    end if;
    if not allowed then
      raise exception 'invalid status change from % to %', old.status, new.status using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

-- Activity -------------------------------------------------------------------------------------------------

alter table public.todo_activity drop constraint todo_activity_kind_check;
alter table public.todo_activity add constraint todo_activity_kind_check check (kind in (
  'created', 'renamed', 'due_date', 'description',
  'started', 'done', 'reopened', 'undone',
  'accepted', 'joined', 'left', 'removed',
  'invited', 'withdrew', 'declined',
  'link_on', 'link_replaced', 'link_off',
  'comment_edited', 'comment_deleted',
  'subtask_added', 'subtask_done', 'subtask_reopened', 'subtask_deleted',
  'assigned', 'unassigned', 'attached', 'detached',
  'kind_changed', 'pinned', 'unpinned',
  'due_time', 'repeat', 'occurrence_done', 'occurrence_skipped', 'occurrence_cleared', 'occurrence_written'
));

create function private.time_text(t time, zone text) returns text
language sql immutable set search_path = '' as $$
  select case when t is null then null else to_char(t, 'HH24:MI') || ' ' || zone end;
$$;

-- As before, plus the time (with its zone) and the rule. An occurrence card is not a sub-card of the series: what the
-- series is told is that a date was written in, when its card is made and when what is written there changes.
create or replace function private.log_todo_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_activity(new.id, 'created');
    if new.parent_id is not null and new.occurrence_date is null then
      perform private.log_activity(new.parent_id, 'subtask_added', p_next => new.title);
    elsif new.occurrence_date is not null then
      perform private.log_activity(new.parent_id, 'occurrence_written', p_next => new.occurrence_date::text);
    end if;
    return null;
  end if;

  if new.title is distinct from old.title then
    perform private.log_activity(new.id, 'renamed', old.title, new.title);
  end if;
  if new.due_date is distinct from old.due_date and new.kind = old.kind then
    perform private.log_activity(new.id, 'due_date', old.due_date::text, new.due_date::text);
  end if;
  if (new.due_time, new.time_zone) is distinct from (old.due_time, old.time_zone) then
    perform private.log_activity(new.id, 'due_time', private.time_text(old.due_time, old.time_zone), private.time_text(new.due_time, new.time_zone));
  end if;
  if new.repeat is distinct from old.repeat then
    perform private.log_activity(new.id, 'repeat', old.repeat::text, new.repeat::text);
  end if;
  if new.description is distinct from old.description then
    perform private.log_activity(new.id, 'description', old.description, new.description);
    -- Writing that follows close on the last time the same person wrote in that date is the same news.
    if new.occurrence_date is not null and not exists (
      select 1 from public.todo_activity a where a.todo_id = new.parent_id and a.kind = 'occurrence_written'
        and a.next = new.occurrence_date::text and a.actor_id = auth.uid() and a.created_at > now() - interval '10 minutes'
    ) then
      perform private.log_activity(new.parent_id, 'occurrence_written', p_next => new.occurrence_date::text);
    end if;
  end if;

  if new.kind = old.kind and new.status is distinct from old.status then
    if private.is_undo(new.id) then
      perform private.log_activity(new.id, 'undone');
    elsif new.status = 'done' then
      perform private.log_activity(new.id, 'done');
    elsif old.status = 'done' then
      perform private.log_activity(new.id, 'reopened');
    elsif new.status = 'in_progress' then
      perform private.log_activity(new.id, 'started');
    end if;
    if new.parent_id is not null and new.status = 'done' then
      perform private.log_activity(new.parent_id, 'subtask_done', p_next => new.title);
    elsif new.parent_id is not null and old.status = 'done' then
      perform private.log_activity(new.parent_id, 'subtask_reopened', p_next => new.title);
    end if;
  end if;
  return null;
end;
$$;

-- Writing in an occurrence is not a new subtask for anyone to be told about.
drop trigger todos_notify_subtask on public.todos;
create trigger todos_notify_subtask
  after insert on public.todos
  for each row when (new.parent_id is not null and new.occurrence_date is null)
  execute function private.notify_subtask_added();

-- Changing the kind keeps the date, time and rule; a note has no done occurrences ---------------------------------

create or replace function public.set_card_kind(p_todo_id uuid, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  card public.todos;
begin
  if p_kind not in ('todo', 'note') then
    raise exception 'unknown kind' using errcode = '22023';
  end if;
  select * into card from public.todos where id = p_todo_id for no key update;
  if not found or not private.manages_todo(p_todo_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if card.kind = p_kind then return; end if;
  if card.occurrence_date is not null then
    raise exception 'an occurrence has the kind of its series' using errcode = '23514';
  end if;

  perform set_config('todo_max.kind_change', 'on', true);
  if p_kind = 'todo' then
    update public.todos set kind = 'todo', status = 'open' where id = p_todo_id;
  else
    delete from public.todo_assignees where todo_id = p_todo_id;
    delete from public.todo_invite_assignees where todo_id = p_todo_id;
    delete from public.card_occurrences where series_id = p_todo_id and state = 'done';
    update public.todos set kind = 'note', status = null where id = p_todo_id;
  end if;
  update public.todos set kind = p_kind where parent_id = p_todo_id and occurrence_date is not null;
  perform set_config('todo_max.kind_change', '', true);
  perform private.log_activity(p_todo_id, 'kind_changed', card.kind, p_kind);
end;
$$;

-- Making a card with a time and a rule in one go --------------------------------------------------------------

drop function public.create_personal_card(text, text, date, text, text, text, text, text, uuid, uuid);
create function public.create_personal_card(
  p_title text, p_description text, p_due_date date,
  p_color text, p_paper text, p_kind text,
  p_frame text, p_size text, p_board_id uuid, p_id uuid default null,
  p_due_time time default null, p_time_zone text default null, p_repeat jsonb default null
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  tid uuid;
begin
  insert into public.todos (id, owner_id, title, description, due_date, due_time, time_zone, repeat, color, paper, kind)
  values (coalesce(p_id, gen_random_uuid()), auth.uid(), p_title, p_description, p_due_date, p_due_time, p_time_zone, p_repeat, p_color, p_paper, p_kind)
  returning id into tid;

  if p_frame is not null then
    insert into public.todo_frames (user_id, todo_id, frame) values (auth.uid(), tid, p_frame);
  end if;
  if p_size is not null then
    insert into public.todo_sizes (user_id, todo_id, size) values (auth.uid(), tid, p_size);
  end if;
  if p_board_id is null then
    insert into public.todo_focus (user_id, todo_id) values (auth.uid(), tid);
  else
    insert into public.todo_boards (user_id, todo_id, board_id) values (auth.uid(), tid, p_board_id);
  end if;
  return tid;
end;
$$;
revoke all on function public.create_personal_card(text, text, date, text, text, text, text, text, uuid, uuid, time, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_personal_card(text, text, date, text, text, text, text, text, uuid, uuid, time, text, jsonb) to authenticated;

drop function public.create_board_card(uuid, text, text, date, text, text, text, text, text, uuid);
create function public.create_board_card(
  p_board_id uuid, p_title text, p_description text, p_due_date date,
  p_color text, p_paper text, p_kind text, p_frame text, p_size text default null, p_id uuid default null,
  p_due_time time default null, p_time_zone text default null, p_repeat jsonb default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  tid uuid;
  together boolean;
begin
  select share_styling into together from public.boards where id = p_board_id and is_shared for no key update;
  if not found or private.board_role(p_board_id) is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.todos (id, owner_id, title, description, due_date, due_time, time_zone, repeat, color, paper, kind)
  values (coalesce(p_id, gen_random_uuid()), auth.uid(), p_title, p_description, p_due_date, p_due_time, p_time_zone, p_repeat, p_color, p_paper, p_kind)
  returning id into tid;
  if p_frame is not null then
    insert into public.todo_frames (user_id, todo_id, frame) values (auth.uid(), tid, p_frame);
  end if;
  if p_size is not null then
    insert into public.todo_sizes (user_id, todo_id, size) values (auth.uid(), tid, p_size);
  end if;
  insert into public.board_cards (board_id, todo_id, shared_frame, shared_size)
  values (p_board_id, tid, case when together then p_frame end, case when together then p_size end);
  return tid;
end;
$$;
revoke all on function public.create_board_card(uuid, text, text, date, text, text, text, text, text, uuid, time, text, jsonb) from public, anon, authenticated;
grant execute on function public.create_board_card(uuid, text, text, date, text, text, text, text, text, uuid, time, text, jsonb) to authenticated;

-- Import: the time, the rule and the occurrences come back --------------------------------------------------------

-- As before, plus `due_time`, `time_zone`, `repeat`, `occurrences` ([{date, state}]) and, on a card held by a series,
-- `occurrence_date`. The server only sends occurrences the rule falls on (src/lib/import), so the usual checks pass.
create or replace function public.import_card(p_card jsonb, p_place jsonb, p_parent uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  tid uuid;
  item jsonb;
  due date := nullif(p_card->>'due_date', '')::date;
  at_time time := nullif(p_card->>'due_time', '')::time;
  zone text := nullif(p_card->>'time_zone', '');
  rule jsonb := case when jsonb_typeof(p_card->'repeat') = 'object' then p_card->'repeat' end;
begin
  if p_parent is not null and nullif(p_card->>'occurrence_date', '') is not null then
    tid := public.occurrence_card(p_parent, (p_card->>'occurrence_date')::date);
    if p_card->>'description' is not null then
      update public.todos set description = p_card->>'description' where id = tid;
    end if;
  elsif p_parent is not null then
    tid := public.add_subtask(p_parent, p_card->>'title', p_card->>'kind');
    if p_card->>'description' is not null or due is not null then
      update public.todos set description = p_card->>'description', due_date = due, due_time = at_time, time_zone = zone, repeat = rule
      where id = tid;
      if not found then
        raise exception 'card not found' using errcode = '42501';
      end if;
    end if;
  elsif p_place->>'kind' = 'board' and (p_place->>'shared')::boolean then
    tid := public.create_board_card(
      (p_place->>'board')::uuid, p_card->>'title', p_card->>'description', due, p_card->>'color', p_card->>'paper',
      p_card->>'kind', p_card->>'frame', p_card->>'size', null, at_time, zone, rule
    );
  else
    tid := public.create_personal_card(
      p_card->>'title', p_card->>'description', due, p_card->>'color', p_card->>'paper', p_card->>'kind',
      p_card->>'frame', p_card->>'size', case when p_place->>'kind' = 'board' then (p_place->>'board')::uuid end,
      null, at_time, zone, rule
    );
    if p_place->>'kind' = 'unsorted' then
      perform public.place_todo(tid, 'focus', null);
    end if;
  end if;

  for item in select value from jsonb_array_elements(coalesce(p_card->'attachments', '[]'::jsonb)) loop
    perform public.add_attachment(tid, item->>'name', item->>'url');
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_card->'cards', '[]'::jsonb)) loop
    perform public.import_card(item, p_place, tid);
  end loop;
  for item in select value from jsonb_array_elements(coalesce(p_card->'occurrences', '[]'::jsonb)) loop
    perform public.set_occurrence(tid, (item->>'date')::date, item->>'state');
  end loop;
  if p_card->>'status' in ('in_progress', 'done') then
    perform public.set_todo_status(tid, p_card->>'status');
  end if;
end;
$$;

-- A date of a series ticked done is news while the series itself stays open, so its email is not dropped for that.
create or replace function public.claim_due_emails(p_limit integer default 20)
returns table (id bigint, kind text, actor_name text, todo_id uuid, todo_title text, email text, comment_count integer, actor_names text[], details jsonb)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  due bigint[];
begin
  select array_agg(d.id) into due from (
    select n.id from public.notifications n
    where n.email_due_at <= now()
      and n.email_sent_at is null and n.email_dropped_at is null and n.email_attempts < 5
    order by n.id
    limit p_limit
    for update skip locked
  ) d;
  if due is null then return; end if;

  -- Drop whatever stopped being true while it waited.
  update public.notifications n set email_dropped_at = now()
  where n.id = any (due) and (
    n.read_at is not null
    or n.todo_id is null
    -- Only a later status event replaces a status email. Joins, leaves and starts don't.
    or (n.kind in ('done_by_recipient', 'done_by_owner', 'reopened_by_owner') and exists (
      select 1 from public.notifications newer
      where newer.todo_id = n.todo_id and newer.user_id = n.user_id and newer.id > n.id
        and newer.kind in ('done_by_recipient', 'done_by_owner', 'reopened_by_recipient', 'reopened_by_owner')
    ))
    or not exists (
      select 1 from public.todos t
      where t.id = n.todo_id
        and (n.user_id in (select private.people_on(t.id))
          -- only an assignment reaches a board member, who is not on the todo for anything else
          or (n.kind = 'assigned' and n.user_id in (select private.people_shown_on(t.id))))
        -- a series stays open while its dates are ticked; undoing a date takes its done news away instead
        and not (n.kind in ('done_by_recipient', 'done_by_owner') and t.status <> 'done' and t.repeat is null)
        and not (n.kind = 'reopened_by_owner' and t.status = 'done')
        and not (n.kind = 'assigned' and not exists (
          select 1 from public.todo_assignees a where a.todo_id = t.id and a.user_id = n.user_id))
    )
    or not exists (
      select 1 from auth.users u
      where u.id = n.user_id and u.email is not null and u.email_confirmed_at is not null
    )
  );

  return query
    update public.notifications n
    set email_attempts = n.email_attempts + 1, email_due_at = now() + interval '5 minutes'
    from auth.users u
    where n.id = any (due) and n.email_dropped_at is null and u.id = n.user_id
    returning n.id, n.kind, n.actor_name, n.todo_id, n.todo_title, u.email::text, n.comment_count, n.actor_names, private.email_details(n.id);
end;
$$;

