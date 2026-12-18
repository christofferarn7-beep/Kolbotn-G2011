-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261117174435, navn trinn1_grunnmur. Ikke endre: dette er det som er kjørt.

-- Trinn 1: grunnmur for lagets nettside (Kolbotn G2011, TG1)
-- Roller: spiller, forelder, trener. Felles del (kalender, perioder, sider) for alle medlemmer.
-- Bare trenere endrer. Foreldre ser felles del og gir samtykke for eget barn.

create schema if not exists private;
create extension if not exists pg_net;

-- 1. Spillere i TG1
create table public.players (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  position text check (position in ('keeper','back','stopper','midtbane','kant','spiss')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Profiler, én per innlogging (opprettes av innloggingsfunksjonen)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  full_name text not null,
  role text not null check (role in ('spiller','forelder','trener')),
  player_id uuid references public.players(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint spillerprofil_har_spiller check (role <> 'spiller' or player_id is not null)
);
create unique index profiles_en_konto_per_spiller on public.profiles(player_id) where role = 'spiller';
create index profiles_player_id_idx on public.profiles(player_id);

alter table public.players add column primary_coach uuid references public.profiles(id) on delete set null;
create index players_primary_coach_idx on public.players(primary_coach);

-- 3. Foreldre koblet til spiller
create table public.parent_links (
  parent_id uuid not null references public.profiles(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (parent_id, player_id)
);
create index parent_links_player_id_idx on public.parent_links(player_id);

-- 4. Engangskoder: ny konto eller nytt passord
create table public.invites (
  code text primary key default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  purpose text not null default 'ny_konto' check (purpose in ('ny_konto','nytt_passord')),
  role text check (role in ('spiller','forelder','trener')),
  full_name text,
  player_id uuid references public.players(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_at timestamptz,
  constraint invite_gyldig check (
    (purpose = 'ny_konto' and role is not null
      and (role = 'trener' or player_id is not null)
      and (role = 'spiller' or full_name is not null))
    or (purpose = 'nytt_passord' and user_id is not null)
  )
);
create index invites_player_id_idx on public.invites(player_id);
create index invites_user_id_idx on public.invites(user_id);
create index invites_created_by_idx on public.invites(created_by);

-- 5. Samtykke fra foresatte
create table public.consents (
  player_id uuid not null references public.players(id) on delete cascade,
  parent_id uuid not null references public.profiles(id) on delete cascade,
  version text not null,
  accepted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  primary key (player_id, parent_id, version)
);
create index consents_parent_id_idx on public.consents(parent_id);

-- 6. Perioder i årshjulet
create table public.periods (
  id text primary key,
  title text not null,
  start_date date not null,
  end_date date not null,
  focus text,
  why text,
  constraint periode_datoer check (end_date >= start_date)
);

-- 7. Kalender
create table public.events (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('trening','fysisk','kamp','cup','møte','fri','annet')),
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  theme text,
  why text,
  details text,
  opponent text,
  period_id text references public.periods(id) on delete set null,
  status text not null default 'bekreftet' check (status in ('planlagt','bekreftet','avlyst')),
  updated_at timestamptz not null default now(),
  constraint event_tid check (ends_at is null or ends_at > starts_at)
);
create index events_starts_at_idx on public.events(starts_at);
create index events_period_id_idx on public.events(period_id);

-- 8. Innholdssider (spillmodell, utviklingsplan ...)
create table public.pages (
  slug text primary key check (slug ~ '^[a-z0-9-]+$'),
  title text not null,
  body text not null default '',
  audience text not null default 'alle' check (audience in ('alle','trener')),
  sort int not null default 0,
  updated_at timestamptz not null default now()
);

-- Hjelpefunksjoner (ikke eksponert i API-et)
create or replace function private.set_updated_at() returns trigger
language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

create trigger events_updated_at before update on public.events
  for each row execute function private.set_updated_at();
create trigger pages_updated_at before update on public.pages
  for each row execute function private.set_updated_at();

create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles p where p.id = (select auth.uid())) $$;

create or replace function private.is_coach() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'trener') $$;

create or replace function private.my_player_id() returns uuid
language sql stable security definer set search_path = ''
as $$ select p.player_id from public.profiles p where p.id = (select auth.uid()) and p.role = 'spiller' $$;

create or replace function private.is_parent_of(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.parent_links l where l.parent_id = (select auth.uid()) and l.player_id = target) $$;

revoke all on all functions in schema private from public, anon;
grant usage on schema private to authenticated, service_role;
grant execute on function private.is_member(), private.is_coach(), private.my_player_id(), private.is_parent_of(uuid), private.set_updated_at() to authenticated, service_role;

-- Tilgangsregler
alter table public.players enable row level security;
alter table public.profiles enable row level security;
alter table public.parent_links enable row level security;
alter table public.invites enable row level security;
alter table public.consents enable row level security;
alter table public.periods enable row level security;
alter table public.events enable row level security;
alter table public.pages enable row level security;

revoke all on public.players, public.profiles, public.parent_links, public.invites,
  public.consents, public.periods, public.events, public.pages from anon;

-- Spillere: trenere ser alle, spiller ser seg selv, forelder ser eget barn
create policy "Les spillere" on public.players for select to authenticated
  using ((select private.is_coach()) or id = (select private.my_player_id()) or private.is_parent_of(id));
create policy "Trenere legger til spillere" on public.players for insert to authenticated
  with check ((select private.is_coach()));
create policy "Trenere endrer spillere" on public.players for update to authenticated
  using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter spillere" on public.players for delete to authenticated
  using ((select private.is_coach()));

-- Profiler: egen profil, trenere ser og endrer alle
create policy "Les profiler" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_coach()));
create policy "Trenere endrer profiler" on public.profiles for update to authenticated
  using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter profiler" on public.profiles for delete to authenticated
  using ((select private.is_coach()));

-- Foreldrekoblinger
create policy "Les foreldrekoblinger" on public.parent_links for select to authenticated
  using (parent_id = (select auth.uid()) or (select private.is_coach()));
create policy "Trenere kobler foreldre" on public.parent_links for insert to authenticated
  with check ((select private.is_coach()));
create policy "Trenere fjerner koblinger" on public.parent_links for delete to authenticated
  using ((select private.is_coach()));

-- Koder: bare trenere
create policy "Trenere ser koder" on public.invites for select to authenticated
  using ((select private.is_coach()));
create policy "Trenere lager koder" on public.invites for insert to authenticated
  with check ((select private.is_coach()) and created_by = (select auth.uid()));
create policy "Trenere sletter koder" on public.invites for delete to authenticated
  using ((select private.is_coach()));

-- Samtykke: forelder for eget barn, spiller ser sitt, trenere ser alt
create policy "Les samtykke" on public.consents for select to authenticated
  using (parent_id = (select auth.uid()) or player_id = (select private.my_player_id()) or (select private.is_coach()));
create policy "Forelder gir samtykke" on public.consents for insert to authenticated
  with check (parent_id = (select auth.uid()) and private.is_parent_of(player_id));
create policy "Forelder trekker samtykke" on public.consents for update to authenticated
  using (parent_id = (select auth.uid()))
  with check (parent_id = (select auth.uid()) and private.is_parent_of(player_id));
revoke insert, update on public.consents from authenticated;
grant insert (player_id, parent_id, version) on public.consents to authenticated;
grant update (withdrawn_at) on public.consents to authenticated;

-- Felles del: alle medlemmer leser, trenere endrer
create policy "Medlemmer leser perioder" on public.periods for select to authenticated
  using ((select private.is_member()));
create policy "Trenere legger til perioder" on public.periods for insert to authenticated
  with check ((select private.is_coach()));
create policy "Trenere endrer perioder" on public.periods for update to authenticated
  using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter perioder" on public.periods for delete to authenticated
  using ((select private.is_coach()));

create policy "Medlemmer leser kalender" on public.events for select to authenticated
  using ((select private.is_member()));
create policy "Trenere legger til i kalender" on public.events for insert to authenticated
  with check ((select private.is_coach()));
create policy "Trenere endrer kalender" on public.events for update to authenticated
  using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter i kalender" on public.events for delete to authenticated
  using ((select private.is_coach()));

create policy "Medlemmer leser sider" on public.pages for select to authenticated
  using ((select private.is_member()) and (audience = 'alle' or (select private.is_coach())));
create policy "Trenere legger til sider" on public.pages for insert to authenticated
  with check ((select private.is_coach()));
create policy "Trenere endrer sider" on public.pages for update to authenticated
  using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter sider" on public.pages for delete to authenticated
  using ((select private.is_coach()));
