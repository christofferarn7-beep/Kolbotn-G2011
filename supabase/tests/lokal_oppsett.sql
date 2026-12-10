-- Etterligner det minste av Supabase som v3-migrasjonene trenger, i en tom lokal Postgres.
-- Brukes bare av kjor_lokalt.ps1. Aldri mot den ekte databasen.

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end
$$;

-- Supabase lar ikke public-skjemaet stå åpent for alle; vi gjør det samme.
revoke create on schema public from public;
grant usage on schema public to anon, authenticated, service_role;

-- auth-skjemaet
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

-- Som i Supabase: leser sub fra request.jwt.claim.sub (eller request.jwt.claims).
create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;
