-- Reminders: a person's own reminders on a card, fired by the notification sender as notifications in their own category.
--
-- When a reminder next fires is worked out by the sender in TypeScript (src/lib/todos/reminders.ts, nextMoment), the same
-- code the board uses for its tooltip. The database only says when that answer may have changed: `version` moves on, and
-- a row whose `computed` is behind it is recomputed on the sender's next tick.

-- ---------------------------------------------------------------- the table

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null references public.todos (id) on delete cascade,
  mode text not null check (mode in ('once', 'own_rule', 'each_time')),
  -- The zone the person was in when they set it.
  zone text not null,
  at timestamptz,
  first_date date,
  first_time time(0),
  repeat jsonb,
  offset_minutes integer check (offset_minutes between 0 and 43200),
  offset_days integer check (offset_days between 0 and 30),
  time_of_day time(0),
  -- The sender's answer: the next moment and, for each time, the occurrence it is for. Null while paused.
  next_at timestamptz,
  next_date date,
  -- The last moment fired, so a recompute never fires it again.
  fired_at timestamptz,
  version integer not null default 0,
  computed integer,
  created_at timestamptz not null default now(),
  constraint reminders_shape check (case mode
    when 'once' then at is not null and num_nulls(first_date, first_time, repeat, offset_minutes, offset_days, time_of_day) = 6
    when 'own_rule' then num_nonnulls(first_date, first_time, repeat) = 3 and private.valid_repeat(repeat, first_date)
      and num_nulls(at, offset_minutes, offset_days, time_of_day) = 4
    else num_nulls(at, first_date, first_time, repeat) = 4
      and ((offset_minutes is not null and offset_days is null and time_of_day is null)
        or (offset_minutes is null and offset_days is not null and time_of_day is not null))
  end)
);
create index reminders_card_idx on public.reminders (card_id);
create index reminders_user_card_idx on public.reminders (user_id, card_id);
create index reminders_due_idx on public.reminders (next_at) where next_at is not null;
create index reminders_stale_idx on public.reminders (id) where computed is distinct from version;

alter table public.reminders enable row level security;
revoke all on public.reminders from public, anon, authenticated;
grant select (id, user_id, card_id, mode, zone, at, first_date, first_time, repeat, offset_minutes, offset_days, time_of_day,
              next_at, next_date, created_at) on public.reminders to authenticated;
grant insert (card_id, mode, zone, at, first_date, first_time, repeat, offset_minutes, offset_days, time_of_day)
  on public.reminders to authenticated;
grant update (mode, zone, at, first_date, first_time, repeat, offset_minutes, offset_days, time_of_day)
  on public.reminders to authenticated;
grant delete on public.reminders to authenticated;
grant select, insert, update, delete on public.reminders to service_role;

-- A person's own reminders, on cards they can still see: the policy on todos decides that.
create policy "people read their reminders" on public.reminders for select to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.todos t where t.id = card_id));
create policy "people add reminders" on public.reminders for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from public.todos t where t.id = card_id));
create policy "people change their reminders" on public.reminders for update to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.todos t where t.id = card_id))
  with check (user_id = (select auth.uid()));
create policy "people remove their reminders" on public.reminders for delete to authenticated
  using (user_id = (select auth.uid()));

-- What the person chose is checked here; what the sender writes (next_at, computed, fired_at) is not.
create function private.guard_reminder() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c public.todos;
  chosen boolean := tg_op = 'INSERT' or (new.mode, new.zone, new.at, new.first_date, new.first_time, new.repeat,
    new.offset_minutes, new.offset_days, new.time_of_day) is distinct from (old.mode, old.zone, old.at, old.first_date,
    old.first_time, old.repeat, old.offset_minutes, old.offset_days, old.time_of_day);
begin
  if not chosen then return new; end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.zone) then
    raise exception 'unknown time zone %', new.zone using errcode = '23514';
  end if;
  select * into c from public.todos where id = new.card_id;
  -- Each time follows a series: minutes before need its time, a time of day needs it to have none.
  if new.mode = 'each_time' and (c.repeat is null or (c.due_time is not null) <> (new.offset_minutes is not null)) then
    raise exception 'this reminder does not fit the card' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext('reminders:' || new.user_id::text || new.card_id::text));
    if (select count(*) from public.reminders r where r.user_id = new.user_id and r.card_id = new.card_id) >= 10 then
      raise exception 'a card can have 10 of your reminders' using errcode = '23514';
    end if;
    new.version := 0;
    new.computed := null;
    new.next_at := null;
    new.next_date := null;
    new.fired_at := null;
  else
    new.version := old.version + 1;
  end if;
  return new;
end;
$$;
create trigger reminders_guard before insert or update on public.reminders
  for each row execute function private.guard_reminder();

-- ---------------------------------------------------------------- what may move a reminder

create function private.touch_card_reminders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.reminders set version = version + 1 where card_id = new.id;
  return null;
end;
$$;
create trigger todos_touch_reminders
  after update of due_date, due_time, time_zone, repeat, status on public.todos
  for each row when ((old.due_date, old.due_time, old.time_zone, old.repeat, old.status)
    is distinct from (new.due_date, new.due_time, new.time_zone, new.repeat, new.status))
  execute function private.touch_card_reminders();

-- A date ticked, skipped or cleared moves the reminders that follow the series.
create function private.touch_occurrence_reminders() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.reminders set version = version + 1
  where card_id = coalesce(new.series_id, old.series_id) and mode = 'each_time';
  return null;
end;
$$;
create trigger card_occurrences_touch_reminders
  after insert or update or delete on public.card_occurrences
  for each row execute function private.touch_occurrence_reminders();

-- ---------------------------------------------------------------- the sender

-- Reminders whose next moment must be worked out again, with what that needs from their card.
create function public.claim_stale_reminders(p_limit integer default 200)
returns table (id uuid, version integer, mode text, zone text, at timestamptz, first_date date, first_time text, repeat jsonb,
               offset_minutes integer, offset_days integer, time_of_day text, fired_at timestamptz,
               due_date date, due_time text, time_zone text, card_repeat jsonb, status text, occurrences jsonb)
language sql stable security definer set search_path = '' as $$
  select r.id, r.version, r.mode, r.zone, r.at, r.first_date, to_char(r.first_time, 'HH24:MI'), r.repeat,
         r.offset_minutes, r.offset_days, to_char(r.time_of_day, 'HH24:MI'), r.fired_at,
         t.due_date, to_char(t.due_time, 'HH24:MI:SS'), t.time_zone, t.repeat, t.status,
         coalesce((select jsonb_agg(jsonb_build_object('date', o.on_date, 'state', o.state))
                   from public.card_occurrences o
                   -- Older marks can't decide a moment from now on.
                   where o.series_id = t.id and o.on_date >= current_date - 2), '[]')
  from public.reminders r join public.todos t on t.id = r.card_id
  where r.computed is distinct from r.version
  order by r.next_at nulls first, r.id
  limit p_limit
$$;

-- The sender's answers, as [{id, version, next_at, next_date, gone}]. One whose reminder moved on since is ignored: its
-- newer version is recomputed on the next tick. A reminder that will never fire again goes.
create function public.set_reminder_moments(p_rows jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.reminders r
  using jsonb_to_recordset(p_rows) as x(id uuid, version integer, next_at timestamptz, next_date date, gone boolean)
  where r.id = x.id and r.version = x.version and x.gone;
  update public.reminders r set next_at = x.next_at, next_date = x.next_date, computed = x.version
  from jsonb_to_recordset(p_rows) as x(id uuid, version integer, next_at timestamptz, next_date date, gone boolean)
  where r.id = x.id and r.version = x.version and not x.gone;
end;
$$;

alter table public.notifications
  add column reminder_id uuid references public.reminders (id) on delete set null,
  add column remind_at timestamptz,
  add column remind_date date;
-- One notification per moment of a reminder, however many senders run at once.
create unique index notifications_reminder_moment_idx on public.notifications (reminder_id, remind_at)
  where reminder_id is not null;
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'accepted', 'left', 'invite_declined', 'started', 'done_by_recipient', 'reopened_by_recipient', 'done_by_owner',
  'reopened_by_owner', 'revoked', 'deleted', 'commented', 'subtask_added', 'assigned', 'attached', 'board_joined',
  'board_left', 'board_invited', 'todo_invited', 'mentioned', 'reminder'));

-- Turns the reminders whose moment has come into notifications. A reminder on a card its person can no longer see goes
-- instead; one more than an hour late is let go of. Either way it moves on, and its next moment is worked out again.
create function public.fire_due_reminders(p_limit integer default 200) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r public.reminders;
  t public.todos;
  fired integer := 0;
begin
  for r in
    select * from public.reminders
    where next_at <= now() and computed = version
    order by next_at limit p_limit
    for update skip locked
  loop
    if r.user_id not in (select private.people_shown_on(r.card_id)) then
      delete from public.reminders where id = r.id;
      continue;
    end if;
    if r.next_at >= now() - interval '1 hour' then
      select * into t from public.todos where id = r.card_id;
      insert into public.notifications (user_id, kind, todo_id, actor_name, todo_title, email_due_at, reminder_id, remind_at, remind_date)
      values (r.user_id, 'reminder',
              -- the occurrence's own card, when one is kept for that date
              coalesce((select o.id from public.todos o where o.parent_id = t.id and o.occurrence_date = r.next_date), t.id),
              '', case when r.next_date is null then t.title else left(t.title, 187) || ' · ' || to_char(r.next_date, 'YYYY-MM-DD') end,
              now(), r.id, r.next_at, r.next_date)
      on conflict do nothing;
      if found then fired := fired + 1; end if;
    end if;
    update public.reminders set fired_at = r.next_at, version = version + 1 where id = r.id;
  end loop;
  return fired;
end;
$$;

revoke all on function public.claim_stale_reminders(integer), public.set_reminder_moments(jsonb),
  public.fire_due_reminders(integer) from public, anon, authenticated;
grant execute on function public.claim_stale_reminders(integer), public.set_reminder_moments(jsonb),
  public.fire_due_reminders(integer) to service_role;

-- ---------------------------------------------------------------- the Reminders category

create or replace function private.notification_category(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_kind in ('mentioned', 'assigned') then 'for_you'
    when p_kind = 'commented' then 'comments'
    when p_kind in ('started', 'done_by_recipient', 'reopened_by_recipient', 'done_by_owner', 'reopened_by_owner',
                    'subtask_added', 'attached') then 'progress'
    when p_kind in ('board_invited', 'todo_invited') then 'invitations'
    when p_kind = 'reminder' then 'reminders'
    else 'people'
  end
$$;

create or replace function private.channel_default(p_category text, p_channel text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_channel
    when 'push' then p_category in ('for_you', 'comments', 'invitations', 'reminders')
    when 'email' then p_category in ('for_you', 'comments', 'progress', 'reminders')
    else false
  end
$$;

create or replace function public.my_notification_channels()
returns table (category text, push boolean, email boolean)
language sql stable security definer set search_path = '' as $$
  select c, private.channel_on(auth.uid(), c, 'push'), private.channel_on(auth.uid(), c, 'email')
  from unnest(array['for_you', 'comments', 'progress', 'people', 'invitations', 'reminders']) with ordinality as x(c, i)
  where auth.uid() is not null
  order by i
$$;

create or replace function public.set_notification_channel(p_category text, p_channel text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_category not in ('for_you', 'comments', 'progress', 'people', 'invitations', 'reminders')
     or p_channel not in ('push', 'email') or p_on is null
     or (p_category = 'invitations' and p_channel = 'email') then
    raise exception 'unknown notification channel' using errcode = '22023';
  end if;
  insert into public.user_settings (user_id, notify)
  values (auth.uid(), jsonb_build_object(p_category, jsonb_build_object(p_channel, p_on)))
  on conflict (user_id) do update
    set notify = public.user_settings.notify
      || jsonb_build_object(p_category, coalesce(public.user_settings.notify -> p_category, '{}') || jsonb_build_object(p_channel, p_on));
end;
$$;

create or replace function public.unsubscribe_email(p_user uuid, p_categories text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  foreach c in array p_categories loop
    if c not in ('for_you', 'comments', 'progress', 'people', 'reminders') then continue; end if;
    insert into public.user_settings (user_id, notify) values (p_user, jsonb_build_object(c, jsonb_build_object('email', false)))
    on conflict (user_id) do update
      set notify = public.user_settings.notify
        || jsonb_build_object(c, coalesce(public.user_settings.notify -> c, '{}') || '{"email": false}');
  end loop;
end;
$$;

-- ---------------------------------------------------------------- still holds, pushed on time, urgent by email

create or replace function private.notification_holds(n public.notifications) returns boolean
language sql stable security definer set search_path = '' as $$
  select n.read_at is null and case
    -- An invitation holds while it can still be answered: its invite is let go of once it can't.
    when n.kind = 'board_invited' then n.invite_id is not null
    when n.kind = 'todo_invited' then n.todo_invite_id is not null
    -- News that someone lost a todo is about not being on it any more.
    when n.kind in ('revoked', 'deleted') then true
    -- A reminder holds while its person can see the card and it, or its date of the series, is not done or skipped.
    when n.kind = 'reminder' then exists (
      select 1 from public.todos t
      where t.id = n.todo_id
        and n.user_id in (select private.people_shown_on(t.id))
        and t.status is distinct from 'done'
        and not exists (
          select 1 from public.card_occurrences o
          where n.remind_date is not null and o.on_date = n.remind_date
            and o.series_id = case when t.occurrence_date is not null then t.parent_id else t.id end))
    -- Board news has no todo: it holds while the board does.
    when n.todo_id is null then n.board_id is not null and exists (select 1 from public.boards b where b.id = n.board_id)
    else
      -- Only a later status event replaces a status notification. Joins, leaves and starts don't.
      not (n.kind in ('done_by_recipient', 'done_by_owner', 'reopened_by_owner') and exists (
        select 1 from public.notifications newer
        where newer.todo_id = n.todo_id and newer.user_id = n.user_id and newer.id > n.id
          and newer.kind in ('done_by_recipient', 'done_by_owner', 'reopened_by_recipient', 'reopened_by_owner')
      ))
      and exists (
        select 1 from public.todos t
        where t.id = n.todo_id
          and (n.user_id in (select private.people_on(t.id))
            -- only an assignment or a mention reaches a board member, who is not on the todo for anything else
            or (n.kind in ('assigned', 'mentioned') and n.user_id in (select private.people_shown_on(t.id))))
          -- a series stays open while its dates are ticked; undoing a date takes its done news away instead
          and not (n.kind in ('done_by_recipient', 'done_by_owner') and t.status <> 'done' and t.repeat is null)
          and not (n.kind = 'reopened_by_owner' and t.status = 'done')
          and not (n.kind = 'assigned' and not exists (
            select 1 from public.todo_assignees a where a.todo_id = t.id and a.user_id = n.user_id))
      )
  end
$$;

-- As before, except that a reminder is pushed at its moment instead of 30 seconds after.
create or replace function public.claim_due_pushes(p_limit integer default 200)
returns table (id bigint, user_id uuid, kind text, actor_name text, todo_id uuid, board_id uuid, todo_title text,
               locale text, unread integer, devices jsonb, details jsonb)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  tried bigint[];
begin
  with picked as (
    select n.id from public.notifications n
    -- 30 seconds after the latest news it carries: for comments, the latest comment
    where n.push_attempted_at is null and (n.updated_at <= now() - interval '30 seconds' or n.kind = 'reminder')
    order by n.id limit p_limit
    for update skip locked
  ), marked as (
    update public.notifications n set push_attempted_at = now() from picked where n.id = picked.id returning n.id
  )
  select array_agg(marked.id) into tried from marked;
  if tried is null then return; end if;

  return query
    select n.id, n.user_id, n.kind, n.actor_name, n.todo_id, n.board_id, n.todo_title,
           (select s.locale from public.user_settings s where s.user_id = n.user_id),
           (select count(*)::int from public.notifications r where r.user_id = n.user_id and r.read_at is null),
           (select jsonb_agg(jsonb_build_object('endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth))
              from public.push_subscriptions p where p.user_id = n.user_id),
           private.email_details(n.id)
    from public.notifications n
    where n.id = any (tried)
      and private.notification_holds(n)
      and private.channel_on(n.user_id, private.notification_category(n.kind), 'push')
      and exists (select 1 from public.push_subscriptions p where p.user_id = n.user_id)
    order by n.user_id, n.id;
end;
$$;

-- As before, except that Reminders are urgent like For you.
create or replace function public.claim_due_emails(p_limit integer default 20)
returns table (id bigint, user_id uuid, category text, kind text, actor_name text, todo_id uuid, todo_title text, email text,
               comment_count integer, actor_names text[], details jsonb)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  person uuid;
  taken uuid[] := '{}';
  claimed bigint[] := '{}';
  due bigint[];
  urgent boolean;
  oldest timestamptz;
begin
  for person in
    select n.user_id from public.notifications n
    where n.email_due_at <= now() and n.email_sent_at is null and n.email_dropped_at is null and n.email_attempts < 5
    group by n.user_id order by min(n.email_due_at)
  loop
    exit when cardinality(taken) >= p_limit;
    -- Another run is sending this person's email.
    continue when not pg_try_advisory_xact_lock(hashtext('notification-email:' || person::text));

    update public.notifications n set email_dropped_at = now()
    where n.user_id = person and n.email_due_at <= now()
      and n.email_sent_at is null and n.email_dropped_at is null and n.email_attempts < 5
      and (not private.notification_holds(n)
        or n.todo_id is null
        or not private.channel_on(n.user_id, private.notification_category(n.kind), 'email')
        or not exists (select 1 from auth.users u
                       where u.id = n.user_id and u.email is not null and u.email_confirmed_at is not null));

    select array_agg(n.id), bool_or(private.notification_category(n.kind) in ('for_you', 'reminders')), min(n.email_due_at)
    into due, urgent, oldest
    from public.notifications n
    where n.user_id = person and n.email_due_at <= now()
      and n.email_sent_at is null and n.email_dropped_at is null and n.email_attempts < 5
      and not private.awaits_push(n);
    continue when due is null;

    if not urgent then
      -- Thirty minutes between emails.
      continue when exists (select 1 from public.user_settings s
                            where s.user_id = person and s.last_emailed_at > now() - interval '30 minutes');
      -- Let a burst settle: hold while news keeps arriving, but no longer than 5 minutes after the first was due.
      continue when oldest > now() - interval '4 minutes 30 seconds' and exists (
        select 1 from public.notifications f
        where f.user_id = person and f.email_due_at > now() and f.created_at > now() - interval '30 seconds'
          and f.email_sent_at is null and f.email_dropped_at is null);
    end if;

    update public.notifications n
    set email_attempts = n.email_attempts + 1, email_due_at = now() + interval '5 minutes'
    where n.id = any (due);
    taken := taken || person;
    claimed := claimed || due;
  end loop;

  return query
    select n.id, n.user_id, private.notification_category(n.kind), n.kind, n.actor_name, n.todo_id, n.todo_title,
           u.email::text, n.comment_count, n.actor_names, private.email_details(n.id)
    from public.notifications n join auth.users u on u.id = n.user_id
    where n.id = any (claimed)
    order by n.user_id, n.id;
end;
$$;
