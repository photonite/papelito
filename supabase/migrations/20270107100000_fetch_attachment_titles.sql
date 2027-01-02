-- Background page title fetching for web attachments.
-- Reuses todo_attachments.name; Google Drive links keep their Drive file names and are not fetched.

create or replace function private.is_google_drive_url(p_url text) returns boolean
language sql immutable set search_path = '' as $$
  select p_url ~* '^https://drive\.google\.com(/|\?|#|$)'
      or p_url ~* '^https://docs\.google\.com/(document|spreadsheets|presentation)(/|\?|#|$)';
$$;
revoke all on function private.is_google_drive_url(text) from public;

alter table public.todo_attachments
  add column icon text check (icon is null or (char_length(icon) <= 45000 and icon ~ '^data:image/(png|x-icon|webp|gif|jpeg);base64,[A-Za-z0-9+/]+=*$')),
  add column title_status text not null default 'done' check (title_status in ('pending', 'done', 'failed')),
  add column title_attempts smallint not null default 0 check (title_attempts >= 0),
  add column title_locked_at timestamptz;

create index todo_attachments_pending_titles_idx
  on public.todo_attachments (created_at, id)
  where title_status = 'pending';

-- Queue existing non-Drive attachments so the background worker backfills their page titles.
update public.todo_attachments
set title_status = 'pending'
where not private.is_google_drive_url(url);

drop function public.add_attachment(uuid, text, text);

create function public.add_attachment(
  p_todo_id uuid,
  p_name text,
  p_url text,
  p_fetch_title boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  t public.todos;
  v_name text;
  v_status text;
  new_id uuid;
begin
  select * into t from public.todos where id = p_todo_id for no key update;
  if not found or not (private.owns_todo(p_todo_id) or private.is_recipient(p_todo_id)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (select count(*) from public.todo_attachments where todo_id = p_todo_id) >= 20 then
    raise exception 'a todo can have 20 attachments' using errcode = '54000';
  end if;
  v_name := btrim(p_name, E' \t\n\r');
  v_status := case
    when coalesce(p_fetch_title, false) and not private.is_google_drive_url(p_url) then 'pending'
    else 'done'
  end;
  insert into public.todo_attachments (todo_id, added_by, name, url, title_status)
  values (p_todo_id, auth.uid(), v_name, p_url, v_status)
  returning id into new_id;
  -- The id goes with the name, so removing or updating the attachment can find this row.
  perform private.log_activity(p_todo_id, 'attached', new_id::text, v_name);
  -- Without the name: a notification outlives the attachment.
  perform private.notify(person, 'attached', t.id, t.title, false)
  from private.people_on(p_todo_id) person where person <> auth.uid();
  return new_id;
end;
$$;

revoke all on function public.add_attachment(uuid, text, text, boolean) from public, anon;
grant execute on function public.add_attachment(uuid, text, text, boolean) to authenticated;

-- Claims pending attachments whose web page titles should be fetched by the backend worker.
create function public.claim_pending_attachment_titles(p_limit integer default 5, p_id uuid default null)
returns table (id uuid, url text, name text, attempts smallint)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  claimed uuid[];
begin
  select array_agg(c.id) into claimed from (
    select a.id
    from public.todo_attachments a
    where a.title_status = 'pending'
      and a.title_attempts < 3
      and (a.title_locked_at is null or a.title_locked_at < now() - interval '2 minutes')
      and (p_id is null or a.id = p_id)
    order by a.created_at asc, a.id asc
    limit greatest(1, least(coalesce(p_limit, 5), 20))
    for update skip locked
  ) c;
  if claimed is null then return; end if;

  return query
    update public.todo_attachments a
    set title_locked_at = now(),
        title_attempts = a.title_attempts + 1
    where a.id = any(claimed)
    returning a.id, a.url, a.name, a.title_attempts;
end;
$$;

-- Stores a fetched title and optional site icon into todo_attachments and refreshes open clients via todo_activity Realtime.
-- No-ops if the attachment was deleted mid-fetch so scrubbed activity names are never restored.
create function public.complete_attachment_title(
  p_id uuid,
  p_title text,
  p_status text,
  p_icon text default null
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  a public.todo_attachments;
  v_title text;
  v_icon text;
  v_title_changed boolean := false;
  v_icon_changed boolean := false;
begin
  if p_status not in ('pending', 'done', 'failed') then
    raise exception 'invalid title status' using errcode = '22023';
  end if;

  select * into a from public.todo_attachments where id = p_id for update;
  if not found then
    return false;
  end if;

  if p_status = 'pending' then
    update public.todo_attachments
    set title_locked_at = null,
        title_status = case when title_attempts >= 3 then 'failed' else 'pending' end
    where id = p_id;
    return false;
  end if;

  v_title := left(nullif(btrim(coalesce(p_title, ''), E' \t\n\r'), ''), 200);
  if p_icon is not null
     and char_length(p_icon) <= 45000
     and p_icon ~ '^data:image/(png|x-icon|webp|gif|jpeg);base64,[A-Za-z0-9+/]+=*$' then
    v_icon := p_icon;
  else
    v_icon := null;
  end if;

  v_title_changed := (p_status = 'done' and v_title is not null and v_title <> a.name);
  v_icon_changed := (p_status = 'done' and v_icon is not null and v_icon is distinct from a.icon);

  update public.todo_attachments
  set name = case when v_title_changed then v_title else name end,
      icon = case when v_icon_changed then v_icon else icon end,
      title_status = p_status,
      title_locked_at = null
  where id = p_id;

  if v_title_changed or v_icon_changed then
    update public.todo_activity
    set next = case when v_title_changed then v_title else next end
    where todo_id = a.todo_id
      and kind = 'attached'
      and previous = p_id::text
      and next is not null;
  end if;

  return v_title_changed or v_icon_changed;
end;
$$;

revoke all on function
  public.claim_pending_attachment_titles(integer, uuid),
  public.complete_attachment_title(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function
  public.claim_pending_attachment_titles(integer, uuid),
  public.complete_attachment_title(uuid, text, text, text)
  to service_role;
