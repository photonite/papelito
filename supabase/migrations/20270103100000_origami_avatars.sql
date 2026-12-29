-- A profile without a Google photo holds its origami animal: 'origami:<n>', n in 0..255, from the last byte of the
-- user's id, so it is the same everywhere and never changes with the name or the email. coquena-avatars draws it, served as /avatars/<n>.svg (src/app/avatars).
alter table public.profiles drop constraint profiles_avatar_url_check;
alter table public.profiles add constraint profiles_avatar_url_check
  check (avatar_url ~ '^https://lh3\.googleusercontent\.com/' or avatar_url ~ '^origami:[0-9]{1,3}$');

drop function private.avatar_from(jsonb);
create function private.avatar_from(meta jsonb, id uuid) returns text
language sql immutable set search_path = '' as $$
  select coalesce(
    (select url from coalesce(meta ->> 'avatar_url', meta ->> 'picture') as url where url ~ '^https://lh3\.googleusercontent\.com/'),
    'origami:' || get_byte(uuid_send(id), 15)
  );
$$;
revoke all on function private.avatar_from(jsonb, uuid) from public;

create or replace function private.sync_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (new.id, private.display_name_from(new.raw_user_meta_data), private.avatar_from(new.raw_user_meta_data, new.id))
  on conflict (id) do update set display_name = excluded.display_name, avatar_url = excluded.avatar_url;
  return new;
end;
$$;

update public.profiles p set avatar_url = private.avatar_from(u.raw_user_meta_data, u.id)
from auth.users u where u.id = p.id;
