-- Notification channels: categories with per-person push/email choices, grouped emails, and web push.

-- ---------------------------------------------------------------- preferences

alter table public.user_settings
  -- Only the cells a person changed, as {"<category>": {"push": bool, "email": bool}}. Missing means the default.
  add column notify jsonb not null default '{}',
  add column last_emailed_at timestamptz;

-- notify and last_emailed_at are written only through the functions below.
revoke insert, update on public.user_settings from authenticated;
grant insert (user_id, locale), update (user_id, locale) on public.user_settings to authenticated;

create function private.notification_category(p_kind text) returns text
language sql immutable set search_path = '' as $$
  select case
    when p_kind in ('mentioned', 'assigned') then 'for_you'
    when p_kind = 'commented' then 'comments'
    when p_kind in ('started', 'done_by_recipient', 'reopened_by_recipient', 'done_by_owner', 'reopened_by_owner',
                    'subtask_added', 'attached') then 'progress'
    when p_kind in ('board_invited', 'todo_invited') then 'invitations'
    else 'people'
  end
$$;

create function private.channel_default(p_category text, p_channel text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_channel
    when 'push' then p_category in ('for_you', 'comments', 'invitations')
    when 'email' then p_category in ('for_you', 'comments', 'progress')
    else false
  end
$$;

create function private.channel_on(p_user uuid, p_category text, p_channel text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    -- Invitation emails are sent by the owner when inviting, so they are never a choice here.
    case when p_category = 'invitations' and p_channel = 'email' then false end,
    (select (s.notify -> p_category ->> p_channel)::boolean from public.user_settings s where s.user_id = p_user),
    private.channel_default(p_category, p_channel))
$$;

create function public.my_notification_channels()
returns table (category text, push boolean, email boolean)
language sql stable security definer set search_path = '' as $$
  select c, private.channel_on(auth.uid(), c, 'push'), private.channel_on(auth.uid(), c, 'email')
  from unnest(array['for_you', 'comments', 'progress', 'people', 'invitations']) with ordinality as x(c, i)
  where auth.uid() is not null
  order by i
$$;

create function public.set_notification_channel(p_category text, p_channel text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_category not in ('for_you', 'comments', 'progress', 'people', 'invitations')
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

-- Used by the unsubscribe link, which carries no session: the route checks the signed token first.
create function public.unsubscribe_email(p_user uuid, p_categories text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  foreach c in array p_categories loop
    if c not in ('for_you', 'comments', 'progress', 'people') then continue; end if;
    insert into public.user_settings (user_id, notify) values (p_user, jsonb_build_object(c, jsonb_build_object('email', false)))
    on conflict (user_id) do update
      set notify = public.user_settings.notify
        || jsonb_build_object(c, coalesce(public.user_settings.notify -> c, '{}') || '{"email": false}');
  end loop;
end;
$$;

revoke all on function public.my_notification_channels(), public.set_notification_channel(text, text, boolean) from public, anon;
grant execute on function public.my_notification_channels(), public.set_notification_channel(text, text, boolean) to authenticated;
revoke all on function public.unsubscribe_email(uuid, text[]) from public, anon, authenticated;
grant execute on function public.unsubscribe_email(uuid, text[]) to service_role;

-- ---------------------------------------------------------------- push devices

create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "read own devices" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "remove own devices" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));
grant select, delete on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;

-- The sender posts to a device's endpoint from the server, so only the browsers' own push services are accepted.
create function private.is_push_service(p_endpoint text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p_endpoint, '') ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'
$$;

-- A device handed on to someone else moves to them, instead of failing on the unique endpoint.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not private.is_push_service(p_endpoint) or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
    raise exception 'bad push subscription' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- Null means the push has not been tried yet. Older notifications count as tried, so nothing old is pushed.
alter table public.notifications add column push_attempted_at timestamptz;
update public.notifications set push_attempted_at = now();
create index notifications_push_due_idx on public.notifications (updated_at) where push_attempted_at is null;

-- A comment notification is one row per todo, updated as comments arrive: each new comment can push again.
create function private.rearm_comment_push() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.comment_count > old.comment_count then new.push_attempted_at := null; end if;
  return new;
end;
$$;
create trigger notifications_rearm_comment_push before update of comment_count on public.notifications
  for each row execute function private.rearm_comment_push();

-- ---------------------------------------------------------------- still holds

-- Whether the news in a notification is still true for its addressee. Shared by the email and the push sender.
create function private.notification_holds(n public.notifications) returns boolean
language sql stable security definer set search_path = '' as $$
  select n.read_at is null and case
    -- An invitation holds while it can still be answered: its invite is let go of once it can't.
    when n.kind = 'board_invited' then n.invite_id is not null
    when n.kind = 'todo_invited' then n.todo_invite_id is not null
    -- News that someone lost a todo is about not being on it any more.
    when n.kind in ('revoked', 'deleted') then true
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

-- Whether a notification still waits for its push, which goes first.
create function private.awaits_push(n public.notifications) returns boolean
language sql stable security definer set search_path = '' as $$
  select n.push_attempted_at is null
    and private.channel_on(n.user_id, private.notification_category(n.kind), 'push')
    and exists (select 1 from public.push_subscriptions p where p.user_id = n.user_id)
$$;

-- ---------------------------------------------------------------- grouped email

drop function public.claim_due_emails(integer);

-- Claims whole emails: every due notification of each person whose email is ready, at most p_limit people.
create function public.claim_due_emails(p_limit integer default 20)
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

    select array_agg(n.id), bool_or(private.notification_category(n.kind) = 'for_you'), min(n.email_due_at)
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

create or replace function public.mark_email_sent(p_id bigint) returns void
language sql security definer set search_path = '' as $$
  with sent as (update public.notifications set email_sent_at = now() where id = p_id returning user_id)
  insert into public.user_settings (user_id, last_emailed_at) select user_id, now() from sent
  on conflict (user_id) do update set last_emailed_at = excluded.last_emailed_at;
$$;

revoke all on function public.claim_due_emails(integer) from public, anon, authenticated;
grant execute on function public.claim_due_emails(integer) to service_role;

-- ---------------------------------------------------------------- push

-- Claims the pushes that are due: each notification is tried once, here, whatever happens next.
create function public.claim_due_pushes(p_limit integer default 200)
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
    where n.push_attempted_at is null and n.updated_at <= now() - interval '30 seconds'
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

-- A notification some device received is emailed only if still unread an hour later.
create function public.mark_push_delivered(p_ids bigint[]) returns void
language sql security definer set search_path = '' as $$
  update public.notifications set email_due_at = now() + interval '1 hour'
  where id = any (p_ids) and email_due_at is not null and email_sent_at is null and email_dropped_at is null;
$$;

create function public.forget_push_subscription(p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

revoke all on function public.claim_due_pushes(integer), public.mark_push_delivered(bigint[]),
  public.forget_push_subscription(text) from public, anon, authenticated;
grant execute on function public.claim_due_pushes(integer), public.mark_push_delivered(bigint[]),
  public.forget_push_subscription(text) to service_role;
