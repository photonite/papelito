-- The tables read with a card (members, assignees, attachments, comments, activity) check the card the same way the
-- todos policy does: against the viewer's visible cards, worked out once per query instead of once per row.
-- tests/access_sets.test.sql checks they give the rows the per-row rule gave.

drop policy "involved people read members" on public.todo_members;
create policy "involved people read members" on public.todo_members for select to authenticated
  using (user_id = (select auth.uid()) or todo_id in (select private.visible_todos()));

drop policy "people on a todo read its assignees" on public.todo_assignees;
create policy "people on a todo read its assignees" on public.todo_assignees for select to authenticated
  using (todo_id in (select private.visible_todos()));

drop policy "people on the todo read its attachments" on public.todo_attachments;
create policy "people on the todo read its attachments" on public.todo_attachments for select to authenticated
  using (todo_id in (select private.visible_todos()));

drop policy "owners and members read comments" on public.todo_entries;
create policy "owners and members read comments" on public.todo_entries for select to authenticated
  using (todo_id in (select private.visible_todos()));

drop policy "owners and members read activity" on public.todo_activity;
create policy "owners and members read activity" on public.todo_activity for select to authenticated
  using (todo_id in (select private.visible_todos()));
