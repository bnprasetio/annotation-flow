-- Minimal emulation of a fresh Supabase project, so migrations and RLS
-- behave the way they do in production. Runs inside PGlite (Postgres
-- compiled to WASM), so the tests need no Docker and no network.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create schema extensions;

-- Same definition Supabase ships: the user id comes from the JWT claims
-- that PostgREST sets for each request.
create function auth.uid() returns uuid
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

grant usage on schema public, auth, extensions to anon, authenticated, service_role;

-- Supabase default privileges: API roles get table and function access
-- in public; RLS is what actually restricts rows.
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
