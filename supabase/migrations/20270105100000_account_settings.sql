-- Account settings: a chosen name Google cannot overwrite, an email identity on every account, and
-- passkeys as the proof for sensitive changes. Supabase Auth writes auth.* on its own connection, where
-- there is no signed-in user, so proof is checked when a grant is made (from the person's session, via
-- auth.jwt()) and the triggers on auth.* only accept a change that holds an unexpired grant.

-- Names ---------------------------------------------------------------------------------------------

-- Google rewrites full_name and name on every sign-in; papelito_name is only ever written by Papelito.
create or replace function private.display_name_from(meta jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(
    left(nullif(btrim(meta ->> 'papelito_name'), ''), 60),
    left(nullif(btrim(meta ->> 'full_name'), ''), 60),
    left(nullif(btrim(meta ->> 'name'), ''), 60),
    'Someone');
$$;

-- Accounts with no Google identity typed their full_name, so it is their chosen name.
update auth.users u set raw_user_meta_data = u.raw_user_meta_data || jsonb_build_object('papelito_name', btrim(u.raw_user_meta_data ->> 'full_name'))
where nullif(btrim(u.raw_user_meta_data ->> 'full_name'), '') is not null
  and u.raw_user_meta_data ->> 'papelito_name' is null
  and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'google');

-- Email identities ----------------------------------------------------------------------------------

-- Supabase moves auth.users.email to the remaining identity when one is unlinked, and refuses to unlink
-- the last one. An email identity at the account email keeps the account email fixed through any Google
-- change, and Supabase keeps its address in step with email changes.
create function private.add_email_identity(p_user uuid) returns void
language sql security definer set search_path = '' as $$
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select u.id::text, u.id,
         jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
         'email', null, now(), now()
  from auth.users u
  where u.id = p_user and u.email is not null and u.email <> ''
    and not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email')
  on conflict do nothing;
$$;
revoke all on function private.add_email_identity(uuid) from public;

create function private.email_identity_for_google() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.add_email_identity(new.user_id);
  return new;
end;
$$;

create trigger email_identity_for_google
  after insert on auth.identities
  for each row when (new.provider = 'google')
  execute function private.email_identity_for_google();

do $$
declare v_id uuid;
begin
  for v_id in select u.id from auth.users u
              where not exists (select 1 from auth.identities i where i.user_id = u.id and i.provider = 'email') loop
    perform private.add_email_identity(v_id);
  end loop;
end;
$$;

-- Proof from the session ----------------------------------------------------------------------------

-- The newest sign-in in this session by the given method (any method when null), from the verified JWT.
create function private.signed_in_since(p_method text, p_since interval) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where (p_method is null or a ->> 'method' = p_method)
      and to_timestamp((a ->> 'timestamp')::double precision) > now() - p_since);
$$;
revoke all on function private.signed_in_since(text, interval) from public;

-- Grants --------------------------------------------------------------------------------------------

create table private.passkey_enrollment_grants (
  user_id uuid primary key references auth.users on delete cascade,
  expires_at timestamptz not null
);
create table private.email_change_grants (
  user_id uuid primary key references auth.users on delete cascade,
  new_email text not null,
  expires_at timestamptz not null
);
revoke all on private.passkey_enrollment_grants, private.email_change_grants from public, anon, authenticated;

-- Adding a passkey needs a sign-in, by any method, in the last 10 minutes.
create function public.allow_passkey_enrollment() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.signed_in_since(null, interval '10 minutes') then return false; end if;
  insert into private.passkey_enrollment_grants (user_id, expires_at) values (auth.uid(), now() + interval '10 minutes')
  on conflict (user_id) do update set expires_at = excluded.expires_at;
  return true;
end;
$$;

-- Changing the email needs a passkey sign-in in the last 10 minutes, for exactly that address.
create function public.allow_email_change(p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not private.signed_in_since('passkey', interval '10 minutes') then return false; end if;
  insert into private.email_change_grants (user_id, new_email, expires_at)
  values (auth.uid(), lower(btrim(p_email)), now() + interval '10 minutes')
  on conflict (user_id) do update set new_email = excluded.new_email, expires_at = excluded.expires_at;
  return true;
end;
$$;

-- Removing a passkey needs a passkey sign-in in the last 10 minutes, or, for someone whose only passkey
-- is lost, a sign-in by any method in the last 10 minutes.
create function public.remove_passkey(p_passkey uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_count int;
begin
  if auth.uid() is null then return false; end if;
  select count(*) into v_count from auth.webauthn_credentials where user_id = auth.uid();
  if not (private.signed_in_since('passkey', interval '10 minutes')
          or (v_count = 1 and private.signed_in_since(null, interval '10 minutes'))) then
    return false;
  end if;
  perform set_config('papelito.passkey_removal', p_passkey::text, true);
  delete from auth.webauthn_credentials where id = p_passkey and user_id = auth.uid();
  return found;
end;
$$;

revoke all on function public.allow_passkey_enrollment(), public.allow_email_change(text), public.remove_passkey(uuid) from public, anon;
grant execute on function public.allow_passkey_enrollment(), public.allow_email_change(text), public.remove_passkey(uuid) to authenticated;

-- The Send Email hook runs before Supabase stores the pending address, so it asks first and sends
-- nothing without a grant. The trigger below is what actually refuses the change.
create function public.email_change_granted(p_user uuid, p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.email_change_grants
                 where user_id = p_user and new_email = lower(btrim(p_email)) and expires_at > now());
$$;
revoke all on function public.email_change_granted(uuid, text) from public, anon, authenticated;
grant execute on function public.email_change_granted(uuid, text) to service_role;

-- Security notices ----------------------------------------------------------------------------------

-- Supabase sends no notice when a passkey is added, so the gate queues one in the same transaction.
create table private.security_notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('passkey_added')),
  detail jsonb not null default '{}',
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index security_notices_unsent_idx on private.security_notices (id) where sent_at is null;
revoke all on private.security_notices from public, anon, authenticated;

-- Claims unsent notices once each: a notice that fails to send is not retried.
create function public.claim_security_notices(p_limit integer default 50)
returns table (id bigint, kind text, passkey_name text, created_at timestamptz, email text, locale text)
language sql security definer set search_path = '' as $$
  with picked as (
    select n.id from private.security_notices n where n.sent_at is null order by n.id limit p_limit for update skip locked
  ), claimed as (
    update private.security_notices n set sent_at = now() from picked where n.id = picked.id
    returning n.id, n.user_id, n.kind, n.detail, n.created_at
  )
  select c.id, c.kind,
         (select nullif(w.friendly_name, '') from auth.webauthn_credentials w where w.id = (c.detail ->> 'passkey_id')::uuid),
         c.created_at, u.email, s.locale
  from claimed c join auth.users u on u.id = c.user_id left join public.user_settings s on s.user_id = c.user_id
  where u.email is not null and u.email <> '';
$$;
revoke all on function public.claim_security_notices(integer) from public, anon, authenticated;
grant execute on function public.claim_security_notices(integer) to service_role;

-- Gates on auth.* -----------------------------------------------------------------------------------

create function private.gate_passkey_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.passkey_enrollment_grants where user_id = new.user_id and expires_at > now();
  if not found then
    raise exception 'Adding a passkey needs a recent sign-in' using errcode = '42501';
  end if;
  insert into private.security_notices (user_id, kind, detail)
  values (new.user_id, 'passkey_added', jsonb_build_object('passkey_id', new.id));
  return new;
end;
$$;

create trigger gate_passkey_insert
  before insert on auth.webauthn_credentials
  for each row execute function private.gate_passkey_insert();

create function private.gate_passkey_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Allowed: through remove_passkey, or because the account itself is being deleted.
  if current_setting('papelito.passkey_removal', true) = old.id::text
     or not exists (select 1 from auth.users where id = old.user_id) then
    return old;
  end if;
  raise exception 'Removing a passkey needs a recent passkey sign-in' using errcode = '42501';
end;
$$;

create trigger gate_passkey_delete
  before delete on auth.webauthn_credentials
  for each row execute function private.gate_passkey_delete();

-- Supabase stores the pending address in email_change before sending the confirmation.
create function private.gate_email_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.email_change, '') = '' or new.email_change is not distinct from old.email_change then
    return new;
  end if;
  delete from private.email_change_grants
  where user_id = new.id and new_email = lower(btrim(new.email_change)) and expires_at > now();
  if not found then
    raise exception 'Changing the email needs a recent passkey sign-in' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger gate_email_change
  before update of email_change on auth.users
  for each row execute function private.gate_email_change();
