-- Mentions of people and cards in descriptions and comments, stored in the text as
-- @[u:<user id>], @[i:<invite id>] or #[c:<todo id>] (the pattern src/lib/mentions.ts parses).

create function private.mentions(p_text text) returns table (kind text, id uuid)
language sql immutable set search_path = '' as $$
  select coalesce(m[1], m[3]), coalesce(m[2], m[4])::uuid
  from regexp_matches(coalesce(p_text, ''),
    '@\[(u|i):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]|#\[(c):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\]', 'g') m;
$$;

-- The length people see: a mention counts as one character.
create function private.shown_length(p_text text) returns integer
language sql immutable set search_path = '' as $$
  select char_length(regexp_replace(coalesce(p_text, ''),
    '@\[(u|i):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\]|#\[c:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\]', 'x', 'g'));
$$;

create function private.fits_with_mentions(p_text text) returns boolean
language sql immutable set search_path = '' as $$
  select private.shown_length(p_text) <= 2000 and (select count(*) from private.mentions(p_text)) <= 50;
$$;

-- The checks below call into private, so every role that writes cards needs to reach it; the server's own key included.
grant usage on schema private to service_role;

-- Stored text is longer than what people see: 2000 shown, plus up to 50 tokens of 40 characters.
alter table public.todos drop constraint todos_description_check;
alter table public.todos add constraint todos_description_check
  check (description is null or (char_length(description) <= 4000 and private.fits_with_mentions(description)));

alter table public.todo_entries drop constraint todo_entries_check;
alter table public.todo_entries add constraint todo_entries_check check (
  case when deleted_at is null
    then coalesce(char_length(body) between 1 and 4000 and private.fits_with_mentions(body), false)
    else body is null
  end);

create or replace function private.clean_comment(p_body text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  body text := regexp_replace(replace(coalesce(p_body, ''), E'\r\n', E'\n'), '^\s+|\s+$', '', 'g');
begin
  if (select count(*) from private.mentions(body)) > 50 then
    raise exception 'too many mentions' using errcode = 'check_violation';
  end if;
  -- Zero-width characters would otherwise make a comment that looks empty. A mention is not empty.
  if char_length(body) = 0 or private.shown_length(body) > 2000
     or regexp_replace(body, '[\s­​-‏⁠-⁤️﻿]', '', 'g') = '' then
    raise exception 'a comment is 1 to 2000 characters' using errcode = 'check_violation';
  end if;
  return body;
end;
$$;

-- Mentions new in p_new, compared with p_old.
create function private.new_mentions(p_old text, p_new text) returns table (kind text, id uuid)
language sql immutable set search_path = '' as $$
  select kind, id from private.mentions(p_new)
  except
  select kind, id from private.mentions(p_old);
$$;

-- A writer can only mention people on the card, and only its owner can mention its invites.
-- Mentions kept from before are not checked again, so a person who left doesn't block a save.
create function private.check_mentions(p_todo_id uuid, p_old text, p_new text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then return; end if;
  if exists (
    select 1 from private.new_mentions(p_old, p_new) m
    where (m.kind = 'u' and m.id not in (select private.people_shown_on(p_todo_id)))
       or (m.kind = 'i' and not (private.manages_todo(p_todo_id) and exists (
             select 1 from public.todo_invites i
             where i.id = m.id and i.todo_id = p_todo_id
               and i.accepted_at is null and i.declined_at is null and i.revoked_at is null)))
  ) then
    raise exception 'mention not allowed' using errcode = '42501';
  end if;
end;
$$;

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'accepted', 'left', 'invite_declined', 'started', 'done_by_recipient', 'reopened_by_recipient',
  'done_by_owner', 'reopened_by_owner', 'revoked', 'deleted', 'commented',
  'subtask_added', 'assigned', 'attached', 'board_joined', 'board_left', 'board_invited', 'todo_invited',
  'mentioned'
));

-- Notifies the people newly mentioned in a text, and takes back unread notifications for
-- mentions that were removed. p_entry_id is the comment, null for the description.
create function private.notify_mentions(p_todo_id uuid, p_entry_id bigint, p_old text, p_new text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  who text := coalesce((select display_name from public.profiles where id = auth.uid()), 'Someone');
begin
  delete from public.notifications n
  where n.kind = 'mentioned' and n.todo_id = p_todo_id and n.read_at is null
    and n.first_entry_id is not distinct from p_entry_id
    and n.user_id not in (select m.id from private.mentions(p_new) m where m.kind = 'u');

  insert into public.notifications (user_id, kind, todo_id, actor_name, todo_title, email_due_at, first_entry_id)
  select m.id, 'mentioned', p_todo_id, who, t.title, now() + interval '30 seconds', p_entry_id
  from private.new_mentions(p_old, p_new) m
  join public.todos t on t.id = p_todo_id
  where m.kind = 'u' and m.id is distinct from auth.uid()
    and m.id in (select private.people_shown_on(p_todo_id))
  order by m.id;
end;
$$;

create function private.description_mentions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_when = 'BEFORE' then
    perform private.check_mentions(new.id, case when tg_op = 'UPDATE' then old.description end, new.description);
    return new;
  end if;
  perform private.notify_mentions(new.id, null, case when tg_op = 'UPDATE' then old.description end, new.description);
  return null;
end;
$$;
create trigger todos_check_mentions before insert or update of description on public.todos
  for each row execute function private.description_mentions();
create trigger todos_notify_mentions after insert or update of description on public.todos
  for each row execute function private.description_mentions();

create function private.comment_mentions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_when = 'BEFORE' then
    perform private.check_mentions(new.todo_id, case when tg_op = 'UPDATE' then old.body end, new.body);
    return new;
  end if;
  perform private.notify_mentions(new.todo_id, new.id, case when tg_op = 'UPDATE' then old.body end, new.body);
  return null;
end;
$$;
create trigger todo_entries_check_mentions before insert or update of body on public.todo_entries
  for each row execute function private.comment_mentions();
create trigger todo_entries_notify_mentions after insert or update of body on public.todo_entries
  for each row execute function private.comment_mentions();

-- People a comment mentions get the mention notification instead of the comment one.
create or replace function public.add_comment(p_todo_id uuid, p_body text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  t public.todos;
  who text;
  new_id bigint;
  body text := private.clean_comment(p_body);
begin
  if auth.uid() is null or not (private.owns_todo(p_todo_id) or private.is_recipient(p_todo_id)) then
    raise exception 'not on this todo' using errcode = 'insufficient_privilege';
  end if;
  select * into t from public.todos where id = p_todo_id;
  who := coalesce((select display_name from public.profiles where id = auth.uid()), 'Someone');

  insert into public.todo_entries (todo_id, author_id, author_name, body)
  values (p_todo_id, auth.uid(), who, body)
  returning id into new_id;

  -- On conflict the email columns are left alone: one email until the person has read this.
  insert into public.notifications as n
    (user_id, kind, todo_id, actor_name, todo_title, email_due_at, comment_count, actor_names, first_entry_id)
  select person, 'commented', p_todo_id, who, t.title, now() + interval '30 seconds', 1, array[who], new_id
  from private.people_on(p_todo_id) person
  where person <> auth.uid()
    and person not in (select m.id from private.mentions(body) m where m.kind = 'u')
  order by person
  on conflict (user_id, todo_id) where kind = 'commented' and read_at is null do update set
    comment_count = n.comment_count + 1,
    actor_name = excluded.actor_name,
    actor_names = case when excluded.actor_name = any (n.actor_names) then n.actor_names else n.actor_names || excluded.actor_name end,
    todo_title = excluded.todo_title,
    updated_at = clock_timestamp();

  return new_id;
end;
$$;

-- What each mention in the given cards' texts shows p_user. Only mentions that are in those texts
-- are resolved, so nobody can look up an arbitrary person or card through this.
create function private.resolve_mentions_for(p_user uuid, p_todo_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  with readable as (
    select t.id, t.owner_id from public.todos t
    where t.id = any (p_todo_ids) and p_user in (select private.people_shown_on(t.id))
  ), texts as (
    select r.id as todo_id, t.description as body from readable r join public.todos t on t.id = r.id
    union all
    select e.todo_id, e.body from public.todo_entries e join readable r on r.id = e.todo_id where e.body is not null
    union all
    select a.todo_id, a.previous from public.todo_activity a join readable r on r.id = a.todo_id where a.kind in ('description', 'comment_edited')
    union all
    select a.todo_id, a.next from public.todo_activity a join readable r on r.id = a.todo_id where a.kind in ('description', 'comment_edited')
  ), found as (
    select distinct x.todo_id, m.kind, m.id from texts x cross join lateral private.mentions(x.body) m
  )
  select coalesce(jsonb_object_agg(f.kind || ':' || f.id, shown), '{}'::jsonb)
  from found f
  cross join lateral (
    select case f.kind
      when 'u' then (
        select jsonb_build_object('state', 'person', 'name', p.display_name, 'avatar', p.avatar_url, 'userId', p.id)
        from public.profiles p where p.id = f.id)
      when 'i' then (
        select case
          when i.accepted_by is not null then (
            select jsonb_build_object('state', 'person', 'name', p.display_name, 'avatar', p.avatar_url, 'userId', p.id)
            from public.profiles p where p.id = i.accepted_by)
          when i.declined_at is null and i.revoked_at is null then jsonb_build_object('state', 'invited',
            -- Only the owner may see whom they invited.
            'email', case when t.owner_id = p_user then i.invited_email end)
          end
        from public.todo_invites i join public.todos t on t.id = i.todo_id
        where i.id = f.id and i.todo_id = f.todo_id)
      else (
        select case
          when c.id is null then jsonb_build_object('state', 'deleted')
          when p_user in (select private.people_shown_on(c.id)) then jsonb_build_object('state', 'card', 'title', c.title, 'color', c.color)
          else jsonb_build_object('state', 'private')
          end
        from (select 1) one left join public.todos c on c.id = f.id)
      end as shown
  ) s
  where s.shown is not null;
$$;

create function public.resolve_mentions(p_todo_ids uuid[]) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when auth.uid() is null then '{}'::jsonb else private.resolve_mentions_for(auth.uid(), p_todo_ids) end;
$$;
revoke all on function public.resolve_mentions(uuid[]) from public, anon;
grant execute on function public.resolve_mentions(uuid[]) to authenticated;

-- Mentioning an address from the owner's own list: invites it, or finds who it already is on the card.
create function public.mention_invite(p_todo_id uuid, p_email text, p_token_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  result jsonb := public.invite_to_todo(p_todo_id, p_email, p_token_hash);
begin
  if result->>'status' = 'member' then
    return jsonb_build_object('status', 'member', 'id', (
      select u.id from auth.users u
      where u.email_confirmed_at is not null
        and private.canonical_email(u.email) = private.canonical_email(p_email)
        and u.id in (select private.people_on(p_todo_id))
      limit 1));
  elsif result->>'status' = 'exists' then
    return jsonb_build_object('status', 'exists', 'id', (
      select i.id from public.todo_invites i
      where i.todo_id = p_todo_id and i.accepted_at is null and i.declined_at is null and i.revoked_at is null
        and private.canonical_email(i.invited_email) = private.canonical_email(p_email)
      limit 1));
  end if;
  return result;
end;
$$;
revoke all on function public.mention_invite(uuid, text, text) from public, anon;
grant execute on function public.mention_invite(uuid, text, text) to authenticated;

-- Email details: the whole description (cut after its mentions are written out), the mentioning
-- comment for a mention, and what the mentions show the recipient.
create or replace function private.email_details(p_id bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'color', t.color,
    'status', t.status,
    'description', t.description,
    'due_date', t.due_date,
    -- Someone invited to a subtask alone can't see what it is a part of.
    'parent', (
      select jsonb_build_object('id', p.id, 'title', p.title) from public.todos p
      where p.id = t.parent_id and n.user_id in (select private.people_on(p.id))
    ),
    'subtasks', coalesce((
      select jsonb_agg(jsonb_build_object('title', s.title, 'done', s.status = 'done') order by s.created_at, s.id)
      from (select * from public.todos where parent_id = t.id order by created_at, id limit 5) s
    ), '[]'::jsonb),
    'subtask_count', (select count(*) from public.todos where parent_id = t.id),
    'comments', case
      when n.kind = 'commented' then coalesce((
        select jsonb_agg(jsonb_build_object('author', c.author, 'body', c.body) order by c.id)
        from (
          select e.id, coalesce(pr.display_name, 'Someone') as author, e.body
          from public.todo_entries e
          left join public.profiles pr on pr.id = e.author_id
          where e.todo_id = t.id and e.id >= n.first_entry_id and e.deleted_at is null and e.body is not null
            and e.author_id is distinct from n.user_id
          order by e.id desc limit 3
        ) c
      ), '[]'::jsonb)
      when n.kind = 'mentioned' and n.first_entry_id is not null then coalesce((
        select jsonb_agg(jsonb_build_object('author', coalesce(pr.display_name, 'Someone'), 'body', e.body))
        from public.todo_entries e left join public.profiles pr on pr.id = e.author_id
        where e.id = n.first_entry_id and e.body is not null
      ), '[]'::jsonb)
      else '[]'::jsonb end,
    'mentions', private.resolve_mentions_for(n.user_id, array[t.id])
  )
  from public.notifications n join public.todos t on t.id = n.todo_id
  where n.id = p_id
$$;

-- A mention reaches people on the card through a board too.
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
          -- only an assignment or a mention reaches a board member, who is not on the todo for anything else
          or (n.kind in ('assigned', 'mentioned') and n.user_id in (select private.people_shown_on(t.id))))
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

-- Opening the card reads what mentioned you in it, as it reads its comments.
create or replace function public.mark_comments_read(p_todo_id uuid) returns integer
language sql security invoker set search_path = '' as $$
  with seen as (
    update public.notifications set read_at = now()
    where todo_id = p_todo_id and kind in ('commented', 'mentioned') and read_at is null and user_id = auth.uid()
    returning 1
  )
  select count(*)::integer from seen;
$$;
