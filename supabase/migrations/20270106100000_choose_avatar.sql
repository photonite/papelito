-- A person can choose their avatar: an origami animal in a color, kept in their metadata as papelito_avatar
-- ("<animal>:<color>", or "photo" for their Google photo). Nothing but the person writes it, so a sign-in,
-- an email change or a new Google photo never replaces it. No choice, or "photo", works as before.

alter table public.profiles drop constraint profiles_avatar_url_check;
alter table public.profiles add constraint profiles_avatar_url_check
  check (avatar_url ~ '^https://lh3\.googleusercontent\.com/'
    or avatar_url ~ '^origami:[0-9]{1,3}$'
    or avatar_url ~ '^origami:[a-z]+(-[a-z]+)*:(red|green|purple|orange|cyan|gray|yellow|blue|original)$');

create or replace function private.avatar_from(meta jsonb, id uuid) returns text
language sql immutable set search_path = '' as $$
  select coalesce(
    -- Only the form is checked here; the app checks the animal is one it draws before saving.
    (select 'origami:' || choice from (select meta ->> 'papelito_avatar' as choice) c
      where choice ~ '^[a-z]+(-[a-z]+)*:(red|green|purple|orange|cyan|gray|yellow|blue|original)$'),
    (select url from coalesce(meta ->> 'avatar_url', meta ->> 'picture') as url where url ~ '^https://lh3\.googleusercontent\.com/'),
    'origami:' || get_byte(uuid_send(id), 15)
  );
$$;
revoke all on function private.avatar_from(jsonb, uuid) from public;
