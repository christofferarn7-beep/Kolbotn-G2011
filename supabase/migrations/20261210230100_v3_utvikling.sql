-- 3.0 · migrasjon 2 av 2: utviklingsdelen i skjema v3
--
-- Bygd på FPN-skjemaet «Plan og egenevaluering fotball», forenklet (Plan_3.0 del 4):
--   A–D: nivå 1–5 og ønsket nivå 1–5 per punkt, høyre/venstre som to verdier der det gjelder.
--   E:   ukentlig rutinesjekk (antall dager 0–7), ikke nivå.
--   F:   valgfritt fritt felt; forelder ser det bare hvis spilleren deler.
--   6-månedersplan med maks 3 prioriteringer (håndhevet med plass 1–3 som primærnøkkel).
--   Månedsplan for måned 1–6.
--   Koblinger fra punkter til programmer, demoer, øvelser og spillmodell.
--
-- Hvem gjør hva:
--   Spilleren: eneste som skriver nivå, planer og rutinesjekk (bare sine egne).
--   Treneren:  leser alt på laget, skriver bare kommentarer (og koblinger til innhold).
--   Forelder:  leser barnets (F bare når delt), skriver ingenting.
--   anon:      ingenting.
--
-- Ingen 1–10-felt finnes i dette skjemaet.
-- Krever migrasjon 20261210230000_v3_felles_grunnmur.sql.

create schema if not exists v3;
revoke all on schema v3 from public;
grant usage on schema v3 to authenticated, service_role;

-- Felles trigger: updated_at --------------------------------------------------
create or replace function v3_intern.sett_oppdatert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- =============================================================================
-- Felles innhold (fylles av supabase/seed/felles_startinnhold.sql)
-- =============================================================================

create table v3.nivaskala (
  niva smallint primary key check (niva between 1 and 5),
  navn text not null check (char_length(navn) between 2 and 80),
  forklaring text check (char_length(forklaring) <= 300)
);
comment on table v3.nivaskala is 'Nivå 1–5 fra FPN-skjemaet. Felles startinnhold.';

create table v3.omrader (
  kode text primary key check (kode ~ '^[A-Z]$'),
  navn text not null check (char_length(navn) between 2 and 80),
  type text not null check (type in ('niva', 'rutine', 'fritt')),
  forklaring text check (char_length(forklaring) <= 500),
  sort smallint not null default 0
);
comment on table v3.omrader is 'Områdene A–F. type: niva = nivå 1–5 (A–D), rutine = ukentlig sjekk (E), fritt = fritt felt (F).';

create table v3.punkter (
  id text primary key check (id ~ '^[A-Z][0-9]{1,2}$'),
  omrade text not null references v3.omrader (kode),
  navn text not null check (char_length(navn) between 2 and 120),
  forklaring text check (char_length(forklaring) <= 500),
  har_sider boolean not null default false,
  fpn_ref text check (char_length(fpn_ref) <= 60),
  sort smallint not null default 0,
  aktiv boolean not null default true
);
create index punkter_omrade_idx on v3.punkter (omrade, sort);
comment on column v3.punkter.har_sider is 'true = høyre og venstre fot vurderes hver for seg (C2/3, C4/5 ... C14/15).';
comment on column v3.punkter.fpn_ref is 'Nummer i FPN-skjemaet, f.eks. «C2/C3» eller «A1+A10».';

create table v3.punkt_koblinger (
  id uuid primary key default gen_random_uuid(),
  punkt_id text not null references v3.punkter (id) on delete cascade,
  type text not null check (type in ('program', 'demo', 'ovelse', 'spillmodell')),
  ref text not null check (ref ~ '^[A-Za-z0-9._-]{1,80}$'),
  notat text check (char_length(notat) <= 200),
  sort smallint not null default 0,
  unique (punkt_id, type, ref)
);
comment on table v3.punkt_koblinger is
  'Peker fra et punkt til innhold via id: program -> public.programs.id, demo -> public.demos.id, '
  'ovelse -> id i lagets treningsbank, spillmodell -> id/slug i lagets spillmodell. Ingen kopi av innholdet.';

-- =============================================================================
-- Egenevaluering
-- =============================================================================

create table v3.runder (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null default v3_intern.meg_spiller_id()
    references public.players (id) on delete cascade,
  startet date not null default current_date,
  levert_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index runder_player_idx on v3.runder (player_id, startet desc);
comment on table v3.runder is 'En egenevalueringsrunde (ca. hver 6. måned). Når levert_at er satt, er runden låst (historikk).';

create table v3.vurderinger (
  runde_id uuid not null references v3.runder (id) on delete cascade,
  punkt_id text not null references v3.punkter (id),
  niva smallint check (niva between 1 and 5),
  onsket_niva smallint check (onsket_niva between 1 and 5),
  niva_venstre smallint check (niva_venstre between 1 and 5),
  onsket_venstre smallint check (onsket_venstre between 1 and 5),
  notat text check (char_length(notat) <= 300),
  updated_at timestamptz not null default now(),
  primary key (runde_id, punkt_id)
);
create index vurderinger_punkt_idx on v3.vurderinger (punkt_id);
comment on column v3.vurderinger.niva is 'Nivå 1–5. For punkter med har_sider er dette høyre fot.';
comment on column v3.vurderinger.niva_venstre is 'Bare for punkter med har_sider: venstre fot.';

create table v3.omgivelser (
  runde_id uuid primary key references v3.runder (id) on delete cascade,
  tekst text not null default '' check (char_length(tekst) <= 2000),
  delt_med_forelder boolean not null default false,
  updated_at timestamptz not null default now()
);
comment on table v3.omgivelser is 'Område F: valgfritt fritt felt. Forelder ser det bare når delt_med_forelder = true.';

create table v3.rutinesjekk (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null default v3_intern.meg_spiller_id()
    references public.players (id) on delete cascade,
  uke date not null check (extract(isodow from uke) = 1),
  punkt_id text not null references v3.punkter (id),
  dager smallint not null check (dager between 0 and 7),
  notat text check (char_length(notat) <= 200),
  updated_at timestamptz not null default now(),
  unique (player_id, uke, punkt_id)
);
create index rutinesjekk_punkt_idx on v3.rutinesjekk (punkt_id);
comment on table v3.rutinesjekk is 'Område E: «hvor mange dager klarte du det denne uka» (0–7). uke = mandagen i uka.';

-- =============================================================================
-- Planer
-- =============================================================================

create table v3.planer (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null default v3_intern.meg_spiller_id()
    references public.players (id) on delete cascade,
  runde_id uuid references v3.runder (id) on delete set null,
  fra date not null default current_date,
  til date not null default (current_date + interval '6 months')::date,
  resultatmal text check (char_length(resultatmal) <= 500),
  fokus_hverdag text check (char_length(fokus_hverdag) <= 500),
  evaluering text check (char_length(evaluering) <= 1000),
  avsluttet_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (til > fra)
);
create index planer_player_idx on v3.planer (player_id, fra desc);
create index planer_runde_idx on v3.planer (runde_id);
comment on table v3.planer is '6-månedersplan: resultatmål, fokus i hverdagen, evaluering. Erstatter «Mine mål».';

create table v3.prioriteringer (
  plan_id uuid not null references v3.planer (id) on delete cascade,
  plass smallint not null check (plass between 1 and 3),
  punkt_id text not null references v3.punkter (id),
  strategi text check (char_length(strategi) <= 500),
  updated_at timestamptz not null default now(),
  primary key (plan_id, plass),
  unique (plan_id, punkt_id)
);
create index prioriteringer_punkt_idx on v3.prioriteringer (punkt_id);
comment on table v3.prioriteringer is 'Maks 3 per plan: plass 1–3 er en del av primærnøkkelen.';

create table v3.maanedsplaner (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references v3.planer (id) on delete cascade,
  maned smallint not null check (maned between 1 and 6),
  hovedfokus text check (char_length(hovedfokus) <= 300),
  jobbe_med text check (char_length(jobbe_med) <= 1000),
  spesielle_aktiviteter text check (char_length(spesielle_aktiviteter) <= 1000),
  evaluering text check (char_length(evaluering) <= 1000),
  updated_at timestamptz not null default now(),
  unique (plan_id, maned)
);
comment on table v3.maanedsplaner is 'Månedsplan for måned 1–6 i en 6-månedersplan.';

-- =============================================================================
-- Trenerens kommentarer (eneste sted treneren skriver om en spiller)
-- =============================================================================

create table v3.trenerkommentarer (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  runde_id uuid references v3.runder (id) on delete cascade,
  plan_id uuid references v3.planer (id) on delete cascade,
  maanedsplan_id uuid references v3.maanedsplaner (id) on delete cascade,
  tekst text not null check (char_length(tekst) between 1 and 1000),
  skrevet_av uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(runde_id, plan_id, maanedsplan_id) = 1)
);
create index trenerkommentarer_player_idx on v3.trenerkommentarer (player_id);
create index trenerkommentarer_runde_idx on v3.trenerkommentarer (runde_id);
create index trenerkommentarer_plan_idx on v3.trenerkommentarer (plan_id);
create index trenerkommentarer_maanedsplan_idx on v3.trenerkommentarer (maanedsplan_id);
create index trenerkommentarer_skrevet_av_idx on v3.trenerkommentarer (skrevet_av);

-- =============================================================================
-- Hjelpefunksjoner for nøstede tabeller (eier via forelder-rad)
-- =============================================================================

create or replace function v3_intern.runde_eier(r uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$ select x.player_id from v3.runder x where x.id = r $$;

create or replace function v3_intern.runde_apen(r uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$ select exists (select 1 from v3.runder x where x.id = r and x.levert_at is null) $$;

create or replace function v3_intern.plan_eier(p uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$ select x.player_id from v3.planer x where x.id = p $$;

create or replace function v3_intern.maanedsplan_eier(m uuid)
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select x.player_id from v3.maanedsplaner m2 join v3.planer x on x.id = m2.plan_id where m2.id = m
$$;

-- =============================================================================
-- Kontrolltriggere
-- =============================================================================

-- Vurdering: bare punkter i nivå-områder; venstre-verdier bare der punktet har sider.
create or replace function v3_intern.sjekk_vurdering()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_type text;
  v_sider boolean;
begin
  select o.type, p.har_sider into v_type, v_sider
  from v3.punkter p join v3.omrader o on o.kode = p.omrade
  where p.id = new.punkt_id;
  if v_type is distinct from 'niva' then
    raise exception 'Punktet % får ikke nivå (bare område A–D).', new.punkt_id using errcode = 'P0001';
  end if;
  if not v_sider and (new.niva_venstre is not null or new.onsket_venstre is not null) then
    raise exception 'Punktet % har ikke høyre/venstre.', new.punkt_id using errcode = 'P0001';
  end if;
  return new;
end
$$;

create trigger vurderinger_sjekk before insert or update on v3.vurderinger
  for each row execute function v3_intern.sjekk_vurdering();

-- Rutinesjekk: bare punkter i rutine-området (E).
create or replace function v3_intern.sjekk_rutine()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from v3.punkter p join v3.omrader o on o.kode = p.omrade
                 where p.id = new.punkt_id and o.type = 'rutine') then
    raise exception 'Punktet % er ikke en rutine (område E).', new.punkt_id using errcode = 'P0001';
  end if;
  return new;
end
$$;

create trigger rutinesjekk_sjekk before insert or update on v3.rutinesjekk
  for each row execute function v3_intern.sjekk_rutine();

-- Prioritering: punkt fra A–E (ikke F).
create or replace function v3_intern.sjekk_prioritering()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from v3.punkter p join v3.omrader o on o.kode = p.omrade
                 where p.id = new.punkt_id and o.type in ('niva', 'rutine')) then
    raise exception 'Punktet % kan ikke prioriteres.', new.punkt_id using errcode = 'P0001';
  end if;
  return new;
end
$$;

create trigger prioriteringer_sjekk before insert or update on v3.prioriteringer
  for each row execute function v3_intern.sjekk_prioritering();

-- Trenerkommentar: player_id og skrevet_av settes av databasen, ikke av klienten.
-- security definer så den kan slå opp eier uansett, men den bare utleder verdier;
-- selve skriveretten styres av RLS (bare trener).
create or replace function v3_intern.fyll_trenerkommentar()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.player_id := coalesce(
    v3_intern.runde_eier(new.runde_id),
    v3_intern.plan_eier(new.plan_id),
    v3_intern.maanedsplan_eier(new.maanedsplan_id)
  );
  if tg_op = 'INSERT' then
    new.skrevet_av := auth.uid();
  else
    new.skrevet_av := old.skrevet_av;
  end if;
  return new;
end
$$;

create trigger trenerkommentarer_fyll before insert or update on v3.trenerkommentarer
  for each row execute function v3_intern.fyll_trenerkommentar();

-- updated_at
create trigger runder_oppdatert before update on v3.runder
  for each row execute function v3_intern.sett_oppdatert();
create trigger vurderinger_oppdatert before update on v3.vurderinger
  for each row execute function v3_intern.sett_oppdatert();
create trigger omgivelser_oppdatert before update on v3.omgivelser
  for each row execute function v3_intern.sett_oppdatert();
create trigger rutinesjekk_oppdatert before update on v3.rutinesjekk
  for each row execute function v3_intern.sett_oppdatert();
create trigger planer_oppdatert before update on v3.planer
  for each row execute function v3_intern.sett_oppdatert();
create trigger prioriteringer_oppdatert before update on v3.prioriteringer
  for each row execute function v3_intern.sett_oppdatert();
create trigger maanedsplaner_oppdatert before update on v3.maanedsplaner
  for each row execute function v3_intern.sett_oppdatert();
create trigger trenerkommentarer_oppdatert before update on v3.trenerkommentarer
  for each row execute function v3_intern.sett_oppdatert();

-- =============================================================================
-- RLS
-- =============================================================================

alter table v3.nivaskala         enable row level security;
alter table v3.omrader           enable row level security;
alter table v3.punkter           enable row level security;
alter table v3.punkt_koblinger   enable row level security;
alter table v3.runder            enable row level security;
alter table v3.vurderinger       enable row level security;
alter table v3.omgivelser        enable row level security;
alter table v3.rutinesjekk       enable row level security;
alter table v3.planer            enable row level security;
alter table v3.prioriteringer    enable row level security;
alter table v3.maanedsplaner     enable row level security;
alter table v3.trenerkommentarer enable row level security;

-- Felles innhold: alle innloggede medlemmer leser. Endres med service_role (startinnhold).
create policy "medlemmer leser" on v3.nivaskala for select to authenticated
  using ((select v3_intern.er_medlem()));
create policy "medlemmer leser" on v3.omrader for select to authenticated
  using ((select v3_intern.er_medlem()));
create policy "medlemmer leser" on v3.punkter for select to authenticated
  using ((select v3_intern.er_medlem()));

-- Koblinger: alle medlemmer leser, treneren vedlikeholder.
create policy "medlemmer leser" on v3.punkt_koblinger for select to authenticated
  using ((select v3_intern.er_medlem()));
create policy "trener legger inn" on v3.punkt_koblinger for insert to authenticated
  with check ((select v3_intern.er_trener()));
create policy "trener endrer" on v3.punkt_koblinger for update to authenticated
  using ((select v3_intern.er_trener())) with check ((select v3_intern.er_trener()));
create policy "trener sletter" on v3.punkt_koblinger for delete to authenticated
  using ((select v3_intern.er_trener()));

-- runder
create policy "spiller, trener og forelder leser" on v3.runder for select to authenticated
  using ((select v3_intern.kan_lese_spiller(player_id)));
create policy "spiller lager egen" on v3.runder for insert to authenticated
  with check (player_id = (select v3_intern.meg_spiller_id()));
create policy "spiller endrer egen åpen" on v3.runder for update to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()) and levert_at is null)
  with check (player_id = (select v3_intern.meg_spiller_id()));
create policy "spiller sletter egen åpen" on v3.runder for delete to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()) and levert_at is null);

-- vurderinger (låst når runden er levert)
create policy "spiller, trener og forelder leser" on v3.vurderinger for select to authenticated
  using ((select v3_intern.kan_lese_spiller(v3_intern.runde_eier(runde_id))));
create policy "spiller skriver i egen åpen runde" on v3.vurderinger for insert to authenticated
  with check (v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id())
              and v3_intern.runde_apen(runde_id));
create policy "spiller endrer i egen åpen runde" on v3.vurderinger for update to authenticated
  using (v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id())
         and v3_intern.runde_apen(runde_id))
  with check (v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id())
              and v3_intern.runde_apen(runde_id));
create policy "spiller sletter i egen åpen runde" on v3.vurderinger for delete to authenticated
  using (v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id())
         and v3_intern.runde_apen(runde_id));

-- omgivelser (F): forelder bare når delt
create policy "spiller og trener leser, forelder når delt" on v3.omgivelser for select to authenticated
  using (
    v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id())
    or (select v3_intern.er_trener())
    or (delt_med_forelder and v3_intern.er_forelder_til(v3_intern.runde_eier(runde_id)))
  );
create policy "spiller skriver eget" on v3.omgivelser for insert to authenticated
  with check (v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id()));
create policy "spiller endrer eget" on v3.omgivelser for update to authenticated
  using (v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id()))
  with check (v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id()));
create policy "spiller sletter eget" on v3.omgivelser for delete to authenticated
  using (v3_intern.runde_eier(runde_id) = (select v3_intern.meg_spiller_id()));

-- rutinesjekk, planer: spiller eier direkte via player_id
create policy "spiller, trener og forelder leser" on v3.rutinesjekk for select to authenticated
  using ((select v3_intern.kan_lese_spiller(player_id)));
create policy "spiller lager egen" on v3.rutinesjekk for insert to authenticated
  with check (player_id = (select v3_intern.meg_spiller_id()));
create policy "spiller endrer egen" on v3.rutinesjekk for update to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()))
  with check (player_id = (select v3_intern.meg_spiller_id()));
create policy "spiller sletter egen" on v3.rutinesjekk for delete to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()));

create policy "spiller, trener og forelder leser" on v3.planer for select to authenticated
  using ((select v3_intern.kan_lese_spiller(player_id)));
create policy "spiller lager egen" on v3.planer for insert to authenticated
  with check (player_id = (select v3_intern.meg_spiller_id())
              and (runde_id is null or v3_intern.runde_eier(runde_id) = player_id));
create policy "spiller endrer egen" on v3.planer for update to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()))
  with check (player_id = (select v3_intern.meg_spiller_id())
              and (runde_id is null or v3_intern.runde_eier(runde_id) = player_id));
create policy "spiller sletter egen" on v3.planer for delete to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()));

-- prioriteringer og maanedsplaner: via planen
create policy "spiller, trener og forelder leser" on v3.prioriteringer for select to authenticated
  using ((select v3_intern.kan_lese_spiller(v3_intern.plan_eier(plan_id))));
create policy "spiller skriver i egen plan" on v3.prioriteringer for insert to authenticated
  with check (v3_intern.plan_eier(plan_id) = (select v3_intern.meg_spiller_id()));
create policy "spiller endrer i egen plan" on v3.prioriteringer for update to authenticated
  using (v3_intern.plan_eier(plan_id) = (select v3_intern.meg_spiller_id()))
  with check (v3_intern.plan_eier(plan_id) = (select v3_intern.meg_spiller_id()));
create policy "spiller sletter i egen plan" on v3.prioriteringer for delete to authenticated
  using (v3_intern.plan_eier(plan_id) = (select v3_intern.meg_spiller_id()));

create policy "spiller, trener og forelder leser" on v3.maanedsplaner for select to authenticated
  using ((select v3_intern.kan_lese_spiller(v3_intern.plan_eier(plan_id))));
create policy "spiller skriver i egen plan" on v3.maanedsplaner for insert to authenticated
  with check (v3_intern.plan_eier(plan_id) = (select v3_intern.meg_spiller_id()));
create policy "spiller endrer i egen plan" on v3.maanedsplaner for update to authenticated
  using (v3_intern.plan_eier(plan_id) = (select v3_intern.meg_spiller_id()))
  with check (v3_intern.plan_eier(plan_id) = (select v3_intern.meg_spiller_id()));
create policy "spiller sletter i egen plan" on v3.maanedsplaner for delete to authenticated
  using (v3_intern.plan_eier(plan_id) = (select v3_intern.meg_spiller_id()));

-- trenerkommentarer: trener skriver (egne), spiller/forelder/trener leser
create policy "spiller, trener og forelder leser" on v3.trenerkommentarer for select to authenticated
  using ((select v3_intern.kan_lese_spiller(player_id)));
create policy "trener skriver" on v3.trenerkommentarer for insert to authenticated
  with check ((select v3_intern.er_trener()) and skrevet_av = (select auth.uid()));
create policy "trener endrer egen" on v3.trenerkommentarer for update to authenticated
  using ((select v3_intern.er_trener()) and skrevet_av = (select auth.uid()))
  with check ((select v3_intern.er_trener()) and skrevet_av = (select auth.uid()));
create policy "trener sletter egen" on v3.trenerkommentarer for delete to authenticated
  using ((select v3_intern.er_trener()) and skrevet_av = (select auth.uid()));

-- =============================================================================
-- Rettigheter. anon får ingenting i v3. RLS bestemmer radene for authenticated.
-- =============================================================================

revoke all on all tables in schema v3 from public, anon;
grant select on v3.nivaskala, v3.omrader, v3.punkter to authenticated;
grant select, insert, update, delete on
  v3.punkt_koblinger, v3.runder, v3.vurderinger, v3.omgivelser, v3.rutinesjekk,
  v3.planer, v3.prioriteringer, v3.maanedsplaner, v3.trenerkommentarer
  to authenticated;
grant all on all tables in schema v3 to service_role;

revoke all on all functions in schema v3_intern from public, anon;
grant execute on all functions in schema v3_intern to authenticated, service_role;
