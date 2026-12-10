-- Etterligner et prosjekt der 2.0 allerede finnes (som dagens Kolbotn-prosjekt):
-- de fem felles tabellene finnes med RLS og egne 2.0-regler.
-- Brukes for å vise at grunnmur-migrasjonen ikke endrer noe på 2.0-tabellene.
-- Kolonnene er tatt fra strukturen i dagens prosjekt (ingen data).

create table public.players (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  position text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary_coach uuid
);
create table public.profiles (
  id uuid primary key references auth.users (id),
  username text not null unique,
  full_name text not null,
  role text not null check (role = any (array['spiller','forelder','trener'])),
  player_id uuid references public.players (id),
  created_at timestamptz not null default now()
);
alter table public.players add foreign key (primary_coach) references public.profiles (id);
create table public.parent_links (
  parent_id uuid not null references public.profiles (id),
  player_id uuid not null references public.players (id),
  created_at timestamptz not null default now(),
  primary key (parent_id, player_id)
);
create table public.programs (
  id text primary key, title text not null, category text not null,
  minutes smallint, summary text, purpose text, body text not null default '',
  sort smallint not null default 100, updated_at timestamptz not null default now()
);
create table public.demos (
  id text primary key, title text not null, spec jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.players enable row level security;
alter table public.profiles enable row level security;
alter table public.parent_links enable row level security;
alter table public.programs enable row level security;
alter table public.demos enable row level security;

create policy "2.0 regel" on public.players for select to authenticated using (true);
create policy "2.0 regel" on public.profiles for select to authenticated using (id = auth.uid());
create policy "2.0 regel" on public.parent_links for select to authenticated using (parent_id = auth.uid());
create policy "2.0 regel" on public.programs for select to authenticated using (true);
create policy "2.0 regel" on public.demos for select to authenticated using (true);
