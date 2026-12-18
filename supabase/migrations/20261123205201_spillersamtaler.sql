-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261123205201, navn spillersamtaler. Ikke endre: dette er det som er kjørt.

-- Spillersamtaler: faste tider som spillerne booker selv i appen.
-- Spillerne ser bare om en tid er ledig, og sin egen tid. Foreldre ser barnets. Trenerne ser alt.
-- Spillerne booker gjennom funksjoner som låser tiden, så to aldri får samme tid,
-- og ingen kan booke i en annens navn. Påmeldingen er stengt til treneren åpner den.

create table public.samtaler (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 2 and 120),
  details text check (char_length(details) <= 2000),
  location text check (char_length(location) <= 120),
  apen boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.samtale_tider (
  id uuid primary key default gen_random_uuid(),
  samtale_id uuid not null references public.samtaler(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  player_id uuid references public.players(id) on delete set null,
  booked_at timestamptz,
  constraint samtale_tider_slutt_etter_start check (ends_at > starts_at),
  constraint samtale_tider_unik_start unique (samtale_id, starts_at)
);
-- Én tid per spiller per runde
create unique index samtale_tider_en_per_spiller on public.samtale_tider (samtale_id, player_id) where player_id is not null;
create index samtale_tider_player_id_idx on public.samtale_tider (player_id);

-- «Passer ikke»: annen dag, telefon eller annet
create table public.samtale_svar (
  samtale_id uuid not null references public.samtaler(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  valg text not null check (valg in ('annen_dag', 'telefon', 'annet')),
  merknad text check (char_length(merknad) <= 300),
  created_at timestamptz not null default now(),
  primary key (samtale_id, player_id)
);
create index samtale_svar_player_id_idx on public.samtale_svar (player_id);

revoke all on table public.samtaler, public.samtale_tider, public.samtale_svar from anon;
revoke truncate, references, trigger on table public.samtaler, public.samtale_tider, public.samtale_svar from authenticated;

alter table public.samtaler enable row level security;
alter table public.samtale_tider enable row level security;
alter table public.samtale_svar enable row level security;

create policy "Medlemmer leser samtaler" on public.samtaler
  for select to authenticated using ((select private.is_member()));
create policy "Trenere legger til samtaler" on public.samtaler
  for insert to authenticated with check ((select private.is_coach()));
create policy "Trenere endrer samtaler" on public.samtaler
  for update to authenticated using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter samtaler" on public.samtaler
  for delete to authenticated using ((select private.is_coach()));

create policy "Les samtaletider" on public.samtale_tider
  for select to authenticated
  using ((select private.is_coach()) or player_id = (select private.my_player_id()) or private.is_parent_of(player_id));
create policy "Trenere legger til samtaletider" on public.samtale_tider
  for insert to authenticated with check ((select private.is_coach()));
create policy "Trenere endrer samtaletider" on public.samtale_tider
  for update to authenticated using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter samtaletider" on public.samtale_tider
  for delete to authenticated using ((select private.is_coach()));

create policy "Les samtalesvar" on public.samtale_svar
  for select to authenticated
  using ((select private.is_coach()) or player_id = (select private.my_player_id()) or private.is_parent_of(player_id));
create policy "Trenere legger til samtalesvar" on public.samtale_svar
  for insert to authenticated with check ((select private.is_coach()));
create policy "Trenere endrer samtalesvar" on public.samtale_svar
  for update to authenticated using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter samtalesvar" on public.samtale_svar
  for delete to authenticated using ((select private.is_coach()));

-- Alle tider med ledig/opptatt, uten å vise hvem som har tatt dem.
-- «min» er spillerens egen tid, eller barnets tid for en forelder.
create function private.samtale_tider_status()
returns table (id uuid, samtale_id uuid, starts_at timestamptz, ends_at timestamptz, ledig boolean, min boolean)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.samtale_id, t.starts_at, t.ends_at,
         t.player_id is null,
         coalesce(t.player_id = private.my_player_id() or private.is_parent_of(t.player_id), false)
  from public.samtale_tider t
  where (select private.is_member())
  order by t.starts_at
$$;

-- Spilleren booker en ledig tid. Har han en tid fra før, byttes den, og et «passer ikke»-svar fjernes.
-- Treneren kan sette inn en spiller (p_spiller), også når påmeldingen er stengt.
create function private.book_samtaletid(p_tid uuid, p_spiller uuid default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_spiller uuid;
  v_samtale uuid;
  v_holder uuid;
  v_apen boolean;
begin
  if p_spiller is not null and not private.is_coach() then
    raise exception 'Bare trenere kan booke for andre.' using errcode = 'P0001';
  end if;
  v_spiller := coalesce(p_spiller, private.my_player_id());
  if v_spiller is null then
    raise exception 'Bare spillere kan booke tid.' using errcode = 'P0001';
  end if;

  -- Låser tiden, så den som kommer sekundet etter, venter og får beskjed om at den er tatt
  select t.samtale_id, t.player_id into v_samtale, v_holder
    from public.samtale_tider t where t.id = p_tid for update;
  if not found then
    raise exception 'Fant ikke tiden. Last siden på nytt.' using errcode = 'P0001';
  end if;

  select s.apen into v_apen from public.samtaler s where s.id = v_samtale;
  if p_spiller is null and not coalesce(v_apen, false) then
    raise exception 'Påmeldingen er stengt.' using errcode = 'P0001';
  end if;

  if v_holder is not null and v_holder <> v_spiller then
    raise exception 'Tiden ble akkurat tatt. Velg en annen.' using errcode = 'P0001';
  end if;

  if v_holder is null then
    update public.samtale_tider t set player_id = null, booked_at = null
      where t.samtale_id = v_samtale and t.player_id = v_spiller;
    update public.samtale_tider t set player_id = v_spiller, booked_at = now()
      where t.id = p_tid;
  end if;
  delete from public.samtale_svar s where s.samtale_id = v_samtale and s.player_id = v_spiller;
exception
  when unique_violation then
    raise exception 'Noe kom i veien. Prøv igjen.' using errcode = 'P0001';
end
$$;

-- Spilleren gir fra seg tiden sin mens påmeldingen er åpen
create function private.avbestill_samtaletid(p_samtale uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_spiller uuid := private.my_player_id();
begin
  if v_spiller is null then
    raise exception 'Bare spillere kan avbestille selv.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.samtaler s where s.id = p_samtale and s.apen) then
    raise exception 'Påmeldingen er stengt. Ta kontakt med treneren.' using errcode = 'P0001';
  end if;
  update public.samtale_tider t set player_id = null, booked_at = null
    where t.samtale_id = p_samtale and t.player_id = v_spiller;
end
$$;

-- «Passer ikke»: spilleren velger annen dag, telefon eller annet. En eventuell tid gis fra seg.
create function private.samtale_annen_losning(p_samtale uuid, p_valg text, p_merknad text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_spiller uuid := private.my_player_id();
  v_merknad text := nullif(btrim(coalesce(p_merknad, '')), '');
begin
  if v_spiller is null then
    raise exception 'Bare spillere kan svare selv.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.samtaler s where s.id = p_samtale and s.apen) then
    raise exception 'Påmeldingen er stengt. Ta kontakt med treneren.' using errcode = 'P0001';
  end if;
  if p_valg is null or p_valg not in ('annen_dag', 'telefon', 'annet') then
    raise exception 'Velg hva som passer.' using errcode = 'P0001';
  end if;
  if char_length(v_merknad) > 300 then
    raise exception 'Skriv litt kortere (maks 300 tegn).' using errcode = 'P0001';
  end if;
  update public.samtale_tider t set player_id = null, booked_at = null
    where t.samtale_id = p_samtale and t.player_id = v_spiller;
  insert into public.samtale_svar (samtale_id, player_id, valg, merknad)
  values (p_samtale, v_spiller, p_valg, v_merknad)
  on conflict (samtale_id, player_id) do update
    set valg = excluded.valg, merknad = excluded.merknad, created_at = now();
end
$$;

-- Det appen kaller (POST /rest/v1/rpc/...). Selve reglene ligger i private.
create function public.samtale_tider_status()
returns table (id uuid, samtale_id uuid, starts_at timestamptz, ends_at timestamptz, ledig boolean, min boolean)
language sql stable security invoker set search_path = ''
as $$ select * from private.samtale_tider_status() $$;

create function public.book_samtaletid(p_tid uuid, p_spiller uuid default null)
returns void language plpgsql security invoker set search_path = ''
as $$ begin perform private.book_samtaletid(p_tid, p_spiller); end $$;

create function public.avbestill_samtaletid(p_samtale uuid)
returns void language plpgsql security invoker set search_path = ''
as $$ begin perform private.avbestill_samtaletid(p_samtale); end $$;

create function public.samtale_annen_losning(p_samtale uuid, p_valg text, p_merknad text default null)
returns void language plpgsql security invoker set search_path = ''
as $$ begin perform private.samtale_annen_losning(p_samtale, p_valg, p_merknad); end $$;

revoke all on function private.samtale_tider_status() from public;
revoke all on function private.book_samtaletid(uuid, uuid) from public;
revoke all on function private.avbestill_samtaletid(uuid) from public;
revoke all on function private.samtale_annen_losning(uuid, text, text) from public;
grant execute on function private.samtale_tider_status() to authenticated, service_role;
grant execute on function private.book_samtaletid(uuid, uuid) to authenticated, service_role;
grant execute on function private.avbestill_samtaletid(uuid) to authenticated, service_role;
grant execute on function private.samtale_annen_losning(uuid, text, text) to authenticated, service_role;

revoke all on function public.samtale_tider_status() from public, anon;
revoke all on function public.book_samtaletid(uuid, uuid) from public, anon;
revoke all on function public.avbestill_samtaletid(uuid) from public, anon;
revoke all on function public.samtale_annen_losning(uuid, text, text) from public, anon;
grant execute on function public.samtale_tider_status() to authenticated, service_role;
grant execute on function public.book_samtaletid(uuid, uuid) to authenticated, service_role;
grant execute on function public.avbestill_samtaletid(uuid) to authenticated, service_role;
grant execute on function public.samtale_annen_losning(uuid, text, text) to authenticated, service_role;
