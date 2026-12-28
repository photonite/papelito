-- People now type their own names (email sign-in), not only Google: trim, cap at 60 characters, never blank.
create or replace function private.display_name_from(meta jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(left(nullif(btrim(meta ->> 'full_name'), ''), 60), left(nullif(btrim(meta ->> 'name'), ''), 60), 'Someone');
$$;

update public.profiles set display_name = left(display_name, 60) where length(display_name) > 60;
