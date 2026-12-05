-- Maezel: seed data for the LOCAL Supabase stack only.
-- Runs after the migrations on `npx supabase start` and `npx supabase db reset`. Never runs on production.

-- One household with Baby A / Baby B.
with h as (
  insert into public.households (name) values ('Our family') returning id
)
insert into public.children (household_id, slot, name, color)
select h.id, v.slot, v.name, v.color
from h, (values (1, 'Baby A', 'blue'), (2, 'Baby B', 'pink')) as v (slot, name, color);

-- Two test parents who can sign in locally. Password for both: password123
-- Placeholder emails only: never put real accounts here.
-- GoTrue needs the token columns as empty strings (not NULL) and a matching auth.identities row,
-- otherwise signInWithPassword fails.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select
  '00000000-0000-0000-0000-000000000000', v.id, 'authenticated', 'authenticated', v.email,
  extensions.crypt('password123', extensions.gen_salt('bf')), now(),
  '', '', '', '',
  '{"provider": "email", "providers": ["email"]}', '{}', now(), now()
from (values
  ('00000000-0000-0000-0000-00000000000a'::uuid, 'parent-a@example.com'),
  ('00000000-0000-0000-0000-00000000000b'::uuid, 'parent-b@example.com')
) as v (id, email);

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select
  u.id::text, u.id,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.email in ('parent-a@example.com', 'parent-b@example.com');

-- Both parents belong to the household, with the names shown as "by Parent A" in the timeline.
insert into public.household_members (household_id, user_id, display_name)
select h.id, u.id, v.display_name
from public.households h
cross join (values ('parent-a@example.com', 'Parent A'), ('parent-b@example.com', 'Parent B'))
  as v (email, display_name)
join auth.users u on u.email = v.email;
