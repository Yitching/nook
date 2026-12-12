-- Just enough of Supabase's auth schema and roles to run the migrations on a
-- plain local Postgres for tests. Never applied to a real Supabase project.
create role anon nologin;
create role authenticated nologin;

create schema auth;
create table auth.users (
  id uuid primary key,
  email text,
  raw_user_meta_data jsonb not null default '{}'
);
create function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase grants everything on new public tables by default; the migration
-- has to narrow that itself, so mirror it here.
alter default privileges in schema public grant all on tables to anon, authenticated;
