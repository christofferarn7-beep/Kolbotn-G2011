-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261117201914, navn trinn2_logg_og_mal. Ikke endre: dette er det som er kjørt.

-- Logg etter økt og utviklingsmål per spiller og periode.

-- Hjelpefunksjoner
create or replace function private.kan_logges(okt uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = okt
      and e.kind in ('trening', 'fysisk', 'kamp', 'cup')
      and e.status <> 'avlyst'
      and e.starts_at <= now()
      and e.ends_at >= now() - interval '7 days'
  )
$$;

create or replace function private.periode_apen(periode text, dager_etter integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.periods p
    where p.id = periode
      and p.end_date >= (now() at time zone 'Europe/Oslo')::date - dager_etter
  )
$$;

revoke all on function private.kan_logges(uuid) from public;
revoke all on function private.periode_apen(text, integer) from public;
grant execute on function private.kan_logges(uuid) to authenticated;
grant execute on function private.periode_apen(text, integer) to authenticated;

-- Logg etter økt
create table public.session_logs (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null default private.my_player_id() references public.players(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete restrict,
  rpe smallint not null check (rpe between 1 and 10),
  minutes smallint not null check (minutes between 1 and 240),
  pain text not null default 'nei' check (pain in ('nei', 'litt', 'mye')),
  pain_where text check (char_length(pain_where) <= 80),
  good_1 text check (char_length(good_1) <= 120),
  good_2 text check (char_length(good_2) <= 120),
  good_3 text check (char_length(good_3) <= 120),
  improve text check (char_length(improve) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (player_id, event_id)
);

create index session_logs_event_idx on public.session_logs (event_id);
create trigger session_logs_updated_at before update on public.session_logs
  for each row execute function private.set_updated_at();

alter table public.session_logs enable row level security;
revoke all on public.session_logs from anon;
grant select, insert, update, delete on public.session_logs to authenticated;

create policy "Les logg" on public.session_logs for select to authenticated
  using (player_id = (select private.my_player_id()) or (select private.is_coach()));

create policy "Logg økt med samtykke" on public.session_logs for insert to authenticated
  with check (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and private.has_consent(player_id) and private.kan_logges(event_id))
  );

create policy "Rett logg" on public.session_logs for update to authenticated
  using (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and created_at > now() - interval '7 days')
  )
  with check (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and private.has_consent(player_id) and private.kan_logges(event_id))
  );

create policy "Slett logg" on public.session_logs for delete to authenticated
  using (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and created_at > now() - interval '7 days')
  );

-- Utviklingsmål per spiller og periode
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null default private.my_player_id() references public.players(id) on delete cascade,
  period_id text not null references public.periods(id) on delete restrict,
  goal text not null check (char_length(goal) between 3 and 160),
  how text check (char_length(how) <= 240),
  status text not null default 'aktiv' check (status in ('aktiv', 'nådd', 'delvis', 'ikke_nådd')),
  reflection text check (char_length(reflection) <= 300),
  coach_comment text check (char_length(coach_comment) <= 400),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index goals_player_idx on public.goals (player_id, period_id);

-- Spillere kan ikke skrive trenerkommentar, flytte mål til andre spillere eller ha flere enn tre mål per periode.
create or replace function private.vokt_mal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select private.is_coach()) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.coach_comment := null;
    new.created_by := auth.uid();
  else
    new.coach_comment := old.coach_comment;
    new.player_id := old.player_id;
    new.created_by := old.created_by;
  end if;
  if (tg_op = 'INSERT' or new.period_id is distinct from old.period_id)
     and (select count(*) from public.goals g where g.player_id = new.player_id and g.period_id = new.period_id) >= 3 then
    raise exception 'Du kan ha maks tre mål per periode.' using errcode = 'P0001';
  end if;
  return new;
end
$$;

revoke all on function private.vokt_mal() from public;

create trigger goals_vokt before insert or update on public.goals
  for each row execute function private.vokt_mal();
create trigger goals_updated_at before update on public.goals
  for each row execute function private.set_updated_at();

alter table public.goals enable row level security;
revoke all on public.goals from anon;
grant select, insert, update, delete on public.goals to authenticated;

create policy "Les mål" on public.goals for select to authenticated
  using (player_id = (select private.my_player_id()) or (select private.is_coach()));

create policy "Sett mål" on public.goals for insert to authenticated
  with check (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and private.periode_apen(period_id, 0))
  );

create policy "Endre mål" on public.goals for update to authenticated
  using (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and private.periode_apen(period_id, 14))
  )
  with check (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and private.periode_apen(period_id, 14))
  );

create policy "Slett mål" on public.goals for delete to authenticated
  using (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and private.periode_apen(period_id, 0))
  );
