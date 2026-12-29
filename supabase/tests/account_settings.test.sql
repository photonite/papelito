begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

insert into auth.users (id, email, raw_user_meta_data) values
  ('ac500000-0000-0000-0000-000000000001', 'as-alice@example.test', '{"papelito_name":"Ali","full_name":"Alice Smith"}'),
  ('ac500000-0000-0000-0000-000000000002', 'as-mia@example.test', '{"full_name":"Mia Brown"}'),
  ('ac500000-0000-0000-0000-000000000003', 'as-gina@gmail.com', '{"full_name":"Gina"}');

-- Names
select is((select display_name from public.profiles where id = 'ac500000-0000-0000-0000-000000000001'), 'Ali', 'a chosen name wins over Google''s');
update auth.users set raw_user_meta_data = raw_user_meta_data || '{"full_name":"Alice B. Smith"}' where id = 'ac500000-0000-0000-0000-000000000001';
select is((select display_name from public.profiles where id = 'ac500000-0000-0000-0000-000000000001'), 'Ali', 'and survives Google rewriting full_name');
select is((select display_name from public.profiles where id = 'ac500000-0000-0000-0000-000000000002'), 'Mia Brown', 'without a chosen name, full_name is used');
update auth.users set raw_user_meta_data = jsonb_build_object('papelito_name', repeat('x', 61)) where id = 'ac500000-0000-0000-0000-000000000002';
select is((select display_name from public.profiles where id = 'ac500000-0000-0000-0000-000000000002'), repeat('x', 60), 'a chosen name keeps the 60-character cap');

-- Email identities
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
values ('g-gina', 'ac500000-0000-0000-0000-000000000003', '{"sub":"g-gina","email":"as-gina@gmail.com"}', 'google', now(), now());
select is((select identity_data ->> 'email' from auth.identities where user_id = 'ac500000-0000-0000-0000-000000000003' and provider = 'email'),
  'as-gina@gmail.com', 'an account created by Google gets an email identity at its account email');
insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
values ('g-gina-2', 'ac500000-0000-0000-0000-000000000003', '{"sub":"g-gina-2","email":"gina.b@gmail.com"}', 'google', now(), now());
select is((select count(*)::int from auth.identities where user_id = 'ac500000-0000-0000-0000-000000000003' and provider = 'email'), 1, 'a second Google account adds no second one');

-- Proof: Alice signed in by email 2 minutes ago
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ac500000-0000-0000-0000-000000000001', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now() - interval '2 minutes'))))::text, true);
select throws_ok($$select * from private.passkey_enrollment_grants$$, '42501', null, 'nobody reads the grants');
select is(public.allow_email_change('as-new@example.test'), false, 'an email sign-in is no proof for an email change');
select is(public.allow_passkey_enrollment(), true, 'a recent sign-in allows adding a passkey');

reset role;
insert into auth.webauthn_credentials (id, user_id, credential_id, public_key)
values ('ac5aaaaa-0000-0000-0000-000000000001', 'ac500000-0000-0000-0000-000000000001', '\x01', '\x01');
select is((select count(*)::int from auth.webauthn_credentials where user_id = 'ac500000-0000-0000-0000-000000000001'), 1, 'so the passkey is saved');
select is((select count(*)::int from private.security_notices where user_id = 'ac500000-0000-0000-0000-000000000001' and kind = 'passkey_added'), 1, 'and a notice is queued');
update auth.webauthn_credentials set friendly_name = 'Chrome on Mac' where id = 'ac5aaaaa-0000-0000-0000-000000000001';
insert into public.user_settings (user_id, locale) values ('ac500000-0000-0000-0000-000000000001', 'es');
set local role service_role;
select results_eq($$select kind, passkey_name, email, locale from public.claim_security_notices() where email = 'as-alice@example.test'$$,
  $$values ('passkey_added', 'Chrome on Mac', 'as-alice@example.test', 'es')$$, 'the sender claims it with the passkey''s name, the address and the language');
select is_empty($$select * from public.claim_security_notices() where email = 'as-alice@example.test'$$, 'once');
reset role;
select throws_ok($$insert into auth.webauthn_credentials (user_id, credential_id, public_key) values ('ac500000-0000-0000-0000-000000000001', '\x02', '\x02')$$,
  '42501', null, 'the grant is used up by one passkey');
select throws_ok($$insert into auth.webauthn_credentials (user_id, credential_id, public_key) values ('ac500000-0000-0000-0000-000000000002', '\x03', '\x03')$$,
  '42501', null, 'a passkey added without a grant is refused');

-- Old session: 3 days
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ac500000-0000-0000-0000-000000000002', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'otp', 'timestamp', extract(epoch from now() - interval '3 days'))))::text, true);
select is(public.allow_passkey_enrollment(), false, 'an old session cannot add a passkey');

-- Alice, signed in with a passkey 1 minute ago
select set_config('request.jwt.claims', json_build_object('sub', 'ac500000-0000-0000-0000-000000000001', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'passkey', 'timestamp', extract(epoch from now() - interval '1 minute'))))::text, true);
select is(public.allow_email_change(' AS-New@example.test '), true, 'a recent passkey sign-in allows an email change');
reset role;
set local role service_role;
select is(public.email_change_granted('ac500000-0000-0000-0000-000000000001', 'as-new@example.test'), true, 'the hook sees the grant');
select is(public.email_change_granted('ac500000-0000-0000-0000-000000000001', 'as-other@example.test'), false, 'only for that address');
reset role;
set local role authenticated;
select throws_ok($$select public.email_change_granted('ac500000-0000-0000-0000-000000000001', 'as-new@example.test')$$, '42501', null, 'a signed-in person cannot ask');
select throws_ok($$select * from public.claim_security_notices()$$, '42501', null, 'or claim notices');
reset role;
select throws_ok($$update auth.users set email_change = 'as-other@example.test' where id = 'ac500000-0000-0000-0000-000000000001'$$,
  '42501', null, 'only to the address the grant names');
update auth.users set email_change = 'as-new@example.test' where id = 'ac500000-0000-0000-0000-000000000001';
select is((select email_change from auth.users where id = 'ac500000-0000-0000-0000-000000000001'), 'as-new@example.test', 'the change to that address is stored');
update auth.users set email_change = '' where id = 'ac500000-0000-0000-0000-000000000001';
select throws_ok($$update auth.users set email_change = 'as-new@example.test' where id = 'ac500000-0000-0000-0000-000000000001'$$,
  '42501', null, 'and the grant is used up');
select throws_ok($$update auth.users set email_change = 'x@example.test' where id = 'ac500000-0000-0000-0000-000000000002'$$,
  '42501', null, 'a change without a grant is refused');

-- Passkey removal
select throws_ok($$delete from auth.webauthn_credentials where id = 'ac5aaaaa-0000-0000-0000-000000000001'$$,
  '42501', null, 'a passkey cannot be removed directly');
set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', 'ac500000-0000-0000-0000-000000000001', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'passkey', 'timestamp', extract(epoch from now() - interval '11 minutes'))))::text, true);
select is(public.remove_passkey('ac5aaaaa-0000-0000-0000-000000000001'), false, 'an 11-minute-old passkey sign-in is too old');
select set_config('request.jwt.claims', json_build_object('sub', 'ac500000-0000-0000-0000-000000000001', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'oauth', 'timestamp', extract(epoch from now() - interval '1 minute'))))::text, true);
select is(public.remove_passkey('ac5aaaaa-0000-0000-0000-000000000001'), true, 'an only passkey can be removed after a recent Google sign-in');
select set_config('request.jwt.claims', json_build_object('sub', 'ac500000-0000-0000-0000-000000000002', 'role', 'authenticated',
  'amr', json_build_array(json_build_object('method', 'passkey', 'timestamp', extract(epoch from now()))))::text, true);
select is(public.remove_passkey('ac5aaaaa-0000-0000-0000-000000000001'), false, 'nobody removes someone else''s passkey');
reset role;
select is((select count(*)::int from auth.webauthn_credentials where user_id = 'ac500000-0000-0000-0000-000000000001'), 0, 'the passkey is gone');

insert into private.passkey_enrollment_grants values ('ac500000-0000-0000-0000-000000000003', now() + interval '1 minute');
insert into auth.webauthn_credentials (user_id, credential_id, public_key) values ('ac500000-0000-0000-0000-000000000003', '\x04', '\x04');
select lives_ok($$delete from auth.users where id = 'ac500000-0000-0000-0000-000000000003'$$, 'deleting an account takes its passkeys with it');

select * from finish();
rollback;
