-- Comment emails show each author's picture: their Google photo or their origami animal (see src/lib/email/layout.ts).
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
        select jsonb_agg(jsonb_build_object('author', c.author, 'avatar', c.avatar, 'body', c.body) order by c.id)
        from (
          select e.id, coalesce(pr.display_name, 'Someone') as author, pr.avatar_url as avatar, e.body
          from public.todo_entries e
          left join public.profiles pr on pr.id = e.author_id
          where e.todo_id = t.id and e.id >= n.first_entry_id and e.deleted_at is null and e.body is not null
            and e.author_id is distinct from n.user_id
          order by e.id desc limit 3
        ) c
      ), '[]'::jsonb)
      when n.kind = 'mentioned' and n.first_entry_id is not null then coalesce((
        select jsonb_agg(jsonb_build_object('author', coalesce(pr.display_name, 'Someone'), 'avatar', pr.avatar_url, 'body', e.body))
        from public.todo_entries e left join public.profiles pr on pr.id = e.author_id
        where e.id = n.first_entry_id and e.body is not null
      ), '[]'::jsonb)
      else '[]'::jsonb end,
    'mentions', private.resolve_mentions_for(n.user_id, array[t.id])
  )
  from public.notifications n join public.todos t on t.id = n.todo_id
  where n.id = p_id
$$;
