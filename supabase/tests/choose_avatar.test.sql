begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Alice has a Google photo; Mia signed in by email.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('ca000000-0000-0000-0000-000000000001', 'ca-alice@example.test', now(), '{"full_name":"Alice","avatar_url":"https://lh3.googleusercontent.com/a/alice"}'),
  ('ca000000-0000-0000-0000-000000000002', 'ca-mia@example.test', now(), '{"papelito_name":"Mia"}');

create function pg_temp.avatar(n int) returns text language sql as
  $$ select avatar_url from public.profiles where id = ('ca000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.meta(n int, patch jsonb) returns void language sql as
  $$ update auth.users set raw_user_meta_data = raw_user_meta_data || patch where id = ('ca000000-0000-0000-0000-00000000000' || n)::uuid $$;

select is(pg_temp.avatar(1), 'https://lh3.googleusercontent.com/a/alice', 'no choice: the Google photo, as before');
select is(pg_temp.avatar(2), 'origami:' || get_byte(uuid_send('ca000000-0000-0000-0000-000000000002'), 15), 'no choice and no photo: the account''s own animal');

select pg_temp.meta(1, '{"papelito_avatar":"puma:red"}');
select is(pg_temp.avatar(1), 'origami:puma:red', 'an animal chosen over a photo');

select pg_temp.meta(1, '{"avatar_url":"https://lh3.googleusercontent.com/a/alice-new"}');
select is(pg_temp.avatar(1), 'origami:puma:red', 'a new Google photo keeps the choice');

update auth.users set email = 'ca-alice2@example.test' where id = 'ca000000-0000-0000-0000-000000000001';
select is(pg_temp.avatar(1), 'origami:puma:red', 'an email change keeps the choice');

select pg_temp.meta(1, '{"papelito_avatar":"photo"}');
select is(pg_temp.avatar(1), 'https://lh3.googleusercontent.com/a/alice-new', 'the photo chosen again');

select pg_temp.meta(2, '{"papelito_avatar":"photo"}');
select is(pg_temp.avatar(2), 'origami:' || get_byte(uuid_send('ca000000-0000-0000-0000-000000000002'), 15), 'the photo chosen without a photo: the account''s own animal');

select pg_temp.meta(2, '{"papelito_avatar":"<script>:red"}');
select is(pg_temp.avatar(2), 'origami:' || get_byte(uuid_send('ca000000-0000-0000-0000-000000000002'), 15), 'a malformed choice is ignored');

select * from finish();
rollback;
