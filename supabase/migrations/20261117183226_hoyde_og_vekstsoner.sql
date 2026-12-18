-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261117183226, navn hoyde_og_vekstsoner. Ikke endre: dette er det som er kjørt.

-- Månedlig høydemåling og vekstsoner etter skaderisikoplanen (Kolbotn G2011, TG1)
-- Grønn: under 1,0 cm siste måned og under 0,6 cm/mnd i snitt siste tre måneder.
-- Gul: 1,0 cm siste måned eller 0,6 cm/mnd i snitt, uten at noen grense overskrides.
-- Rød: over 1,0 cm siste måned eller over 0,6 cm/mnd i snitt.
-- Under tre måneders historikk brukes bare siste måned.

create or replace function private.has_consent(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.consents c where c.player_id = target and c.withdrawn_at is null) $$;
revoke all on function private.has_consent(uuid) from public, anon;
grant execute on function private.has_consent(uuid) to authenticated, service_role;

create table public.heights (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null default private.my_player_id() references public.players(id) on delete cascade,
  measured_on date not null default current_date,
  height_cm numeric(4,1) not null check (height_cm between 120 and 230),
  created_at timestamptz not null default now(),
  constraint en_maling_per_dag unique (player_id, measured_on)
);

alter table public.heights enable row level security;
revoke all on public.heights from anon;

create policy "Les høyde" on public.heights for select to authenticated
  using (player_id = (select private.my_player_id()) or (select private.is_coach()));
create policy "Registrer høyde med samtykke" on public.heights for insert to authenticated
  with check (
    (player_id = (select private.my_player_id()) or (select private.is_coach()))
    and private.has_consent(player_id)
    and measured_on <= current_date
  );
create policy "Rett høyde" on public.heights for update to authenticated
  using ((player_id = (select private.my_player_id()) and created_at > now() - interval '7 days') or (select private.is_coach()))
  with check (
    (player_id = (select private.my_player_id()) or (select private.is_coach()))
    and private.has_consent(player_id)
    and measured_on <= current_date
  );
create policy "Slett høyde" on public.heights for delete to authenticated
  using ((player_id = (select private.my_player_id()) and created_at > now() - interval '7 days') or (select private.is_coach()));

-- Vekstsoner per spiller, bare for trenere
create view public.vekstsoner with (security_invoker = true) as
with m as (
  select h.player_id, h.measured_on, h.height_cm,
         row_number() over (partition by h.player_id order by h.measured_on desc) as nr
  from public.heights h
),
siste as (select player_id, measured_on, height_cm from m where nr = 1),
forrige as (select player_id, measured_on, height_cm from m where nr = 2),
tre as (
  select distinct on (m.player_id) m.player_id, m.measured_on, m.height_cm
  from m join siste s on s.player_id = m.player_id
  where m.measured_on <= s.measured_on - 75
  order by m.player_id, m.measured_on desc
),
beregnet as (
  select p.id as player_id, p.full_name, p.position,
    s.measured_on as sist_malt,
    s.height_cm as hoyde_cm,
    case when f.player_id is null then null
         else round((s.height_cm - f.height_cm) * 30.4 / greatest(s.measured_on - f.measured_on, 1), 1) end as vekst_siste_mnd,
    case when t.player_id is null then null
         else round((s.height_cm - t.height_cm) * 30.4 / greatest(s.measured_on - t.measured_on, 1), 1) end as snitt_per_mnd_3,
    (s.measured_on is null or s.measured_on < current_date - 30) as maling_forfalt
  from public.players p
  left join siste s on s.player_id = p.id
  left join forrige f on f.player_id = p.id
  left join tre t on t.player_id = p.id
  where p.active and (select private.is_coach())
)
select b.*,
  case
    when b.vekst_siste_mnd is null then 'mangler'
    when b.vekst_siste_mnd > 1.0 or coalesce(b.snitt_per_mnd_3, 0) > 0.6 then 'rød'
    when b.vekst_siste_mnd >= 1.0 or coalesce(b.snitt_per_mnd_3, 0) >= 0.6 then 'gul'
    else 'grønn'
  end as sone
from beregnet b;

revoke all on public.vekstsoner from anon;
grant select on public.vekstsoner to authenticated;
