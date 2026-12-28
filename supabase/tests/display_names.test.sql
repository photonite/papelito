begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('d1500000-0000-0000-0000-000000000001', 'dn-long@example.test', now(), jsonb_build_object('full_name', repeat('a', 200))),
  ('d1500000-0000-0000-0000-000000000002', 'dn-blank@example.test', now(), '{"full_name":"   "}'),
  ('d1500000-0000-0000-0000-000000000003', 'dn-mia@example.test', now(), '{"full_name":"  Mia  "}');

select is((select display_name from public.profiles where id = 'd1500000-0000-0000-0000-000000000001'), repeat('a', 60), 'a long name is cut to 60 characters');
select is((select display_name from public.profiles where id = 'd1500000-0000-0000-0000-000000000002'), 'Someone', 'a blank name falls back');
select is((select display_name from public.profiles where id = 'd1500000-0000-0000-0000-000000000003'), 'Mia', 'a name is trimmed');

update auth.users set raw_user_meta_data = jsonb_build_object('full_name', repeat('b', 61)) where id = 'd1500000-0000-0000-0000-000000000003';
select is((select display_name from public.profiles where id = 'd1500000-0000-0000-0000-000000000003'), repeat('b', 60), 'changing the name keeps the cap');

select * from finish();
rollback;
