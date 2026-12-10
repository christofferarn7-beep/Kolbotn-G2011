-- 3.0 · migrasjon 1 av 2: felles grunnmur
--
-- Utviklingsdelen (skjema v3) peker på disse 2.0-tabellene via id-er:
--   public.profiles      (id = auth.users.id, role 'spiller' | 'forelder' | 'trener', player_id)
--   public.players       (id)
--   public.parent_links  (parent_id -> profiles.id, player_id -> players.id)
--   public.programs      (id text)  egentreningsprogrammer
--   public.demos         (id text)  3D-demoer
--
-- I dagens prosjekt finnes tabellene allerede. Da gjør denne fila INGENTING med dem:
-- hver tabell lages bare hvis den mangler (tomt prosjekt for et nytt lag), og
-- tilgangsreglene på dem lages bare samtidig med tabellen. 2.0 blir ikke rørt.
--
-- Kolonnene er de samme som i 2.0, slik at 2.0-koden og 3.0 leser likt.
-- Fullt oppsett av resten av 2.0 (invitasjoner, samtykker, kalender osv.) er ikke her.
--
-- I tillegg lages skjemaet v3_intern med hjelpefunksjoner for tilgangsreglene.
-- v3_intern skal IKKE eksponeres i Data API.

create schema if not exists v3_intern;
revoke all on schema v3_intern from public;
grant usage on schema v3_intern to authenticated, service_role;

do $grunnmur$
begin
  -- players ------------------------------------------------------------------
  if to_regclass('public.players') is null then
    create table public.players (
      id uuid primary key default gen_random_uuid(),
      full_name text not null,
      position text check (position = any (array['keeper','back','stopper','midtbane','kant','spiss'])),
      active boolean not null default true,
      created_at timestamptz not null default now(),
      primary_coach uuid
    );
    alter table public.players enable row level security;
    raise notice 'v3 grunnmur: laget public.players';
  end if;

  -- profiles -----------------------------------------------------------------
  if to_regclass('public.profiles') is null then
    create table public.profiles (
      id uuid primary key references auth.users (id) on delete cascade,
      username text not null unique check (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
      full_name text not null,
      role text not null check (role = any (array['spiller','forelder','trener'])),
      player_id uuid references public.players (id),
      created_at timestamptz not null default now()
    );
    create index profiles_player_id_idx on public.profiles (player_id);
    alter table public.profiles enable row level security;
    alter table public.players
      add constraint players_primary_coach_fkey foreign key (primary_coach) references public.profiles (id);
    raise notice 'v3 grunnmur: laget public.profiles';
  end if;

  -- parent_links -------------------------------------------------------------
  if to_regclass('public.parent_links') is null then
    create table public.parent_links (
      parent_id uuid not null references public.profiles (id) on delete cascade,
      player_id uuid not null references public.players (id) on delete cascade,
      created_at timestamptz not null default now(),
      primary key (parent_id, player_id)
    );
    create index parent_links_player_id_idx on public.parent_links (player_id);
    alter table public.parent_links enable row level security;
    raise notice 'v3 grunnmur: laget public.parent_links';
  end if;

  -- programs -----------------------------------------------------------------
  if to_regclass('public.programs') is null then
    create table public.programs (
      id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
      title text not null check (char_length(title) between 2 and 80),
      category text not null check (category = any (array['ball','sprint','styrke','annet'])),
      minutes smallint check (minutes between 5 and 240),
      summary text check (char_length(summary) <= 120),
      purpose text check (char_length(purpose) <= 240),
      body text not null default '',
      sort smallint not null default 100,
      updated_at timestamptz not null default now()
    );
    alter table public.programs enable row level security;
    raise notice 'v3 grunnmur: laget public.programs';
  end if;

  -- demos --------------------------------------------------------------------
  if to_regclass('public.demos') is null then
    create table public.demos (
      id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
      title text not null check (char_length(title) between 2 and 80),
      spec jsonb not null check (jsonb_typeof(spec) = 'object'),
      updated_at timestamptz not null default now()
    );
    alter table public.demos enable row level security;
    raise notice 'v3 grunnmur: laget public.demos';
  end if;
end
$grunnmur$;

-- Hjelpefunksjoner -----------------------------------------------------------
-- security definer: de leser profiles/parent_links uten å gå gjennom RLS der,
-- men svarer bare om den innloggede brukeren selv (auth.uid()).

create or replace function v3_intern.meg_spiller_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select p.player_id from public.profiles p
  where p.id = (select auth.uid()) and p.role = 'spiller'
$$;

create or replace function v3_intern.er_trener()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p
                 where p.id = (select auth.uid()) and p.role = 'trener')
$$;

create or replace function v3_intern.er_medlem()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()))
$$;

create or replace function v3_intern.er_forelder_til(spiller uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.parent_links l
    join public.profiles p on p.id = l.parent_id and p.role = 'forelder'
    where l.parent_id = (select auth.uid()) and l.player_id = spiller
  )
$$;

-- Spilleren selv, treneren eller spillerens forelder.
create or replace function v3_intern.kan_lese_spiller(spiller uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select spiller is not null and (
       spiller = v3_intern.meg_spiller_id()
    or v3_intern.er_trener()
    or v3_intern.er_forelder_til(spiller)
  )
$$;

-- Minimale leseregler på felles tabeller, men bare hvis tabellen ble laget nå
-- (tomt prosjekt). Uten policy ser ingen noe, og v3 trenger ikke mer enn dette.
do $regler$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles')
     and not exists (select 1 from public.profiles limit 1) then
    create policy "v3: les egen profil eller trener" on public.profiles
      for select to authenticated
      using (id = (select auth.uid()) or (select v3_intern.er_trener()));
    grant select on public.profiles to authenticated;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'players')
     and not exists (select 1 from public.players limit 1) then
    create policy "v3: medlemmer leser spillere" on public.players
      for select to authenticated using ((select v3_intern.er_medlem()));
    grant select on public.players to authenticated;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'parent_links')
     and not exists (select 1 from public.parent_links limit 1) then
    create policy "v3: les egne koblinger eller trener" on public.parent_links
      for select to authenticated
      using (parent_id = (select auth.uid()) or (select v3_intern.er_trener()));
    grant select on public.parent_links to authenticated;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'programs')
     and not exists (select 1 from public.programs limit 1) then
    create policy "v3: medlemmer leser programmer" on public.programs
      for select to authenticated using ((select v3_intern.er_medlem()));
    grant select on public.programs to authenticated;
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'demos')
     and not exists (select 1 from public.demos limit 1) then
    create policy "v3: medlemmer leser demoer" on public.demos
      for select to authenticated using ((select v3_intern.er_medlem()));
    grant select on public.demos to authenticated;
  end if;
end
$regler$;

revoke all on all functions in schema v3_intern from public, anon;
grant execute on all functions in schema v3_intern to authenticated, service_role;
