-- 3.0 · migrasjon 3: justeringer etter ønsker fra app-boten
--
-- Kjøres én gang på toppen av 20261210230000_v3_felles_grunnmur.sql og
-- 20261210230100_v3_utvikling.sql (som ikke endres). Bruker if not exists /
-- create or replace / drop ... if exists der det går, så et nytt forsøk etter
-- en halvferdig kjøring ikke knekker.
--
--   1. Side (høyre/venstre) i prioriteringer, bare for punkter med har_sider.
--   2. rpc v3.lever_runde: plan + prioriteringer + levert_at i én transaksjon.
--   3. v3.fokus_avkrysning: avkrysning av fokuspunkter i plan og månedsplan.
--   4. trenerkommentarer.skrevet_av_navn: settes av databasen fra profiles.full_name.
--   5. v3.spillerprofil: draktnummer og foretrukket fot (2.0-tabellen players røres ikke).

-- =============================================================================
-- 1. Side i prioriteringer
-- =============================================================================

alter table v3.prioriteringer
  add column if not exists side text check (side in ('hoyre', 'venstre'));
comment on column v3.prioriteringer.side is
  'Valgfri: hoyre/venstre for punkter med har_sider. Samme punkt kan prioriteres for begge sider.';

-- Gammel regel: et punkt bare én gang per plan. Ny: én gang per plan og side.
alter table v3.prioriteringer drop constraint if exists prioriteringer_plan_id_punkt_id_key;
create unique index if not exists prioriteringer_plan_punkt_side_idx
  on v3.prioriteringer (plan_id, punkt_id, coalesce(side, ''));

-- Utvider kontrolltriggeren (samme funksjon, trigger finnes fra før):
-- punkt fra A–E, og side bare der punktet har høyre/venstre.
create or replace function v3_intern.sjekk_prioritering()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_sider boolean;
begin
  select p.har_sider into v_sider
  from v3.punkter p join v3.omrader o on o.kode = p.omrade
  where p.id = new.punkt_id and o.type in ('niva', 'rutine');
  if not found then
    raise exception 'Punktet % kan ikke prioriteres.', new.punkt_id using errcode = 'P0001';
  end if;
  if new.side is not null and not v_sider then
    raise exception 'Punktet % har ikke høyre/venstre.', new.punkt_id using errcode = 'P0001';
  end if;
  return new;
end
$$;

-- =============================================================================
-- 2. rpc: lever en runde
-- =============================================================================
-- security invoker: alle skriv går gjennom RLS som spilleren selv. I tillegg en
-- eksplisitt sjekk på at runden er spillerens egen og åpen, slik at trener og
-- forelder (som kan LESE runden) får en tydelig avvisning.
--
-- p_prioriteringer: jsonb-liste med maks 3 elementer
--   { "plass": 1-3 (valgfri, ellers rekkefølgen), "punkt_id": "C2",
--     "side": "hoyre" | "venstre" | null, "strategi": "..." }
-- Returnerer id-en til planen.

create or replace function v3.lever_runde(p_runde_id uuid, p_resultatmal text, p_prioriteringer jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_meg uuid := v3_intern.meg_spiller_id();
  v_eier uuid;
  v_levert timestamptz;
  v_plan uuid;
  v_prio jsonb := coalesce(p_prioriteringer, '[]'::jsonb);
begin
  if v_meg is null then
    raise exception 'Bare en spiller kan levere en runde.' using errcode = '42501';
  end if;

  select r.player_id, r.levert_at into v_eier, v_levert
  from v3.runder r where r.id = p_runde_id;
  if v_eier is distinct from v_meg then
    raise exception 'Runden finnes ikke eller er ikke din.' using errcode = '42501';
  end if;
  if v_levert is not null then
    raise exception 'Runden er allerede levert.' using errcode = 'P0001';
  end if;

  if jsonb_typeof(v_prio) <> 'array' then
    raise exception 'p_prioriteringer må være en liste.' using errcode = '22023';
  end if;
  if jsonb_array_length(v_prio) > 3 then
    raise exception 'Maks 3 prioriteringer.' using errcode = 'P0001';
  end if;

  -- Lås runden så to samtidige leveringer ikke begge går gjennom.
  perform 1 from v3.runder r where r.id = p_runde_id and r.levert_at is null for update;
  if not found then
    raise exception 'Runden er allerede levert.' using errcode = 'P0001';
  end if;

  select p.id into v_plan
  from v3.planer p where p.runde_id = p_runde_id
  order by p.created_at desc limit 1;

  if v_plan is null then
    insert into v3.planer (runde_id, resultatmal)   -- player_id settes av databasen
    values (p_runde_id, nullif(btrim(p_resultatmal), ''))
    returning id into v_plan;
  else
    update v3.planer set resultatmal = nullif(btrim(p_resultatmal), '') where id = v_plan;
  end if;

  delete from v3.prioriteringer where plan_id = v_plan;
  insert into v3.prioriteringer (plan_id, plass, punkt_id, side, strategi)
  select v_plan,
         coalesce((x.e ->> 'plass')::smallint, x.n::smallint),
         x.e ->> 'punkt_id',
         nullif(x.e ->> 'side', ''),
         nullif(btrim(x.e ->> 'strategi'), '')
  from jsonb_array_elements(v_prio) with ordinality as x(e, n);

  update v3.runder set levert_at = now() where id = p_runde_id;
  return v_plan;
end
$$;

comment on function v3.lever_runde(uuid, text, jsonb) is
  'Leverer spillerens egen åpne runde: lager/oppdaterer planen (resultatmål), erstatter prioriteringene (maks 3) og setter levert_at. Returnerer plan-id.';

revoke execute on function v3.lever_runde(uuid, text, jsonb) from public, anon;
grant execute on function v3.lever_runde(uuid, text, jsonb) to authenticated, service_role;

-- =============================================================================
-- 3. Avkrysning av fokuspunkter
-- =============================================================================

create table if not exists v3.fokus_avkrysning (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.players (id) on delete cascade,
  plan_id uuid references v3.planer (id) on delete cascade,
  maanedsplan_id uuid references v3.maanedsplaner (id) on delete cascade,
  punkt_id text references v3.punkter (id) on delete cascade,
  tekst text check (char_length(tekst) between 1 and 300),
  gjort boolean not null default false,
  oppdatert_at timestamptz not null default now(),
  check (num_nonnulls(plan_id, maanedsplan_id) = 1),
  check (num_nonnulls(punkt_id, tekst) >= 1),
  constraint fokus_avkrysning_unik unique nulls not distinct (plan_id, maanedsplan_id, punkt_id, tekst)
);
create index if not exists fokus_avkrysning_player_idx on v3.fokus_avkrysning (player_id);
create index if not exists fokus_avkrysning_maanedsplan_idx on v3.fokus_avkrysning (maanedsplan_id);
create index if not exists fokus_avkrysning_punkt_idx on v3.fokus_avkrysning (punkt_id);
comment on table v3.fokus_avkrysning is
  'Avkrysning («gjort») av et fokuspunkt i en plan ELLER en månedsplan. Punktet er et punkt_id og/eller fritekst. '
  'Unik per (plan_id, maanedsplan_id, punkt_id, tekst) med nulls not distinct, så klienten kan bruke upsert.';

-- player_id utledes fra planen/månedsplanen, oppdatert_at settes ved hver endring.
create or replace function v3_intern.fyll_avkrysning()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.player_id := coalesce(v3_intern.plan_eier(new.plan_id), v3_intern.maanedsplan_eier(new.maanedsplan_id));
  new.oppdatert_at := now();
  return new;
end
$$;

create or replace trigger fokus_avkrysning_fyll before insert or update on v3.fokus_avkrysning
  for each row execute function v3_intern.fyll_avkrysning();

alter table v3.fokus_avkrysning enable row level security;

drop policy if exists "spiller, trener og forelder leser" on v3.fokus_avkrysning;
drop policy if exists "spiller lager egen" on v3.fokus_avkrysning;
drop policy if exists "spiller endrer egen" on v3.fokus_avkrysning;
drop policy if exists "spiller sletter egen" on v3.fokus_avkrysning;
create policy "spiller, trener og forelder leser" on v3.fokus_avkrysning for select to authenticated
  using ((select v3_intern.kan_lese_spiller(player_id)));
create policy "spiller lager egen" on v3.fokus_avkrysning for insert to authenticated
  with check (player_id = (select v3_intern.meg_spiller_id()));
create policy "spiller endrer egen" on v3.fokus_avkrysning for update to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()))
  with check (player_id = (select v3_intern.meg_spiller_id()));
create policy "spiller sletter egen" on v3.fokus_avkrysning for delete to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()));

-- =============================================================================
-- 4. Trenerens navn på kommentarer
-- =============================================================================

alter table v3.trenerkommentarer add column if not exists skrevet_av_navn text;
comment on column v3.trenerkommentarer.skrevet_av_navn is
  'Visningsnavn (public.profiles.full_name) til den som skrev. Settes av databasen ved insert, kan ikke endres av klienten.';

-- Samme trigger som før, nå også med navnet. Ved update beholdes gamle verdier.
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
    new.skrevet_av_navn := (select p.full_name from public.profiles p where p.id = auth.uid());
  else
    new.skrevet_av := old.skrevet_av;
    new.skrevet_av_navn := old.skrevet_av_navn;
  end if;
  return new;
end
$$;

-- Fyll inn navn på kommentarer som finnes fra før (triggerne er av så updated_at
-- og «behold gammel verdi» ikke slår inn).
alter table v3.trenerkommentarer disable trigger trenerkommentarer_fyll;
alter table v3.trenerkommentarer disable trigger trenerkommentarer_oppdatert;
update v3.trenerkommentarer k set skrevet_av_navn = p.full_name
from public.profiles p
where p.id = k.skrevet_av and k.skrevet_av_navn is null;
alter table v3.trenerkommentarer enable trigger trenerkommentarer_fyll;
alter table v3.trenerkommentarer enable trigger trenerkommentarer_oppdatert;

-- =============================================================================
-- 5. Spillerprofil: draktnummer og foretrukket fot
-- =============================================================================

create table if not exists v3.spillerprofil (
  player_id uuid primary key default v3_intern.meg_spiller_id()
    references public.players (id) on delete cascade,
  draktnummer integer check (draktnummer between 1 and 99),
  foretrukket_fot text check (foretrukket_fot in ('hoyre', 'venstre', 'begge')),
  updated_at timestamptz not null default now()
);
comment on table v3.spillerprofil is
  'Tillegg til public.players (2.0) som 3.0 trenger. Spilleren selv og treneren skriver.';

create or replace trigger spillerprofil_oppdatert before update on v3.spillerprofil
  for each row execute function v3_intern.sett_oppdatert();

alter table v3.spillerprofil enable row level security;

drop policy if exists "spiller, trener og forelder leser" on v3.spillerprofil;
drop policy if exists "spiller eller trener lager" on v3.spillerprofil;
drop policy if exists "spiller eller trener endrer" on v3.spillerprofil;
drop policy if exists "spiller eller trener sletter" on v3.spillerprofil;
create policy "spiller, trener og forelder leser" on v3.spillerprofil for select to authenticated
  using ((select v3_intern.kan_lese_spiller(player_id)));
create policy "spiller eller trener lager" on v3.spillerprofil for insert to authenticated
  with check (player_id = (select v3_intern.meg_spiller_id()) or (select v3_intern.er_trener()));
create policy "spiller eller trener endrer" on v3.spillerprofil for update to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()) or (select v3_intern.er_trener()))
  with check (player_id = (select v3_intern.meg_spiller_id()) or (select v3_intern.er_trener()));
create policy "spiller eller trener sletter" on v3.spillerprofil for delete to authenticated
  using (player_id = (select v3_intern.meg_spiller_id()) or (select v3_intern.er_trener()));

-- =============================================================================
-- Rettigheter. anon får ingenting i v3.
-- =============================================================================

revoke all on v3.fokus_avkrysning, v3.spillerprofil from public, anon;
grant select, insert, update, delete on v3.fokus_avkrysning, v3.spillerprofil to authenticated;
grant all on v3.fokus_avkrysning, v3.spillerprofil to service_role;

revoke all on all functions in schema v3_intern from public, anon;
grant execute on all functions in schema v3_intern to authenticated, service_role;
