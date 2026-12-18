-- Spilleren kan samtykke selv, når laget har valgt det (Follo U19).
-- Av som standard: Kolbotn og andre lag beholder samtykke fra foresatte.
create table if not exists public.lag_innstillinger (
  id boolean primary key default true check (id),
  samtykke_spiller_selv boolean not null default false
);
insert into public.lag_innstillinger (id) values (true) on conflict do nothing;
alter table public.lag_innstillinger enable row level security;
revoke all on public.lag_innstillinger from anon, authenticated;
grant select on public.lag_innstillinger to authenticated;
create policy "Medlemmer leser innstillinger" on public.lag_innstillinger for select to authenticated
  using ((select private.is_member()));

create or replace function private.spiller_samtykker_selv() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce((select s.samtykke_spiller_selv from public.lag_innstillinger s where s.id), false) $$;
revoke all on function private.spiller_samtykker_selv() from public, anon;
grant execute on function private.spiller_samtykker_selv() to authenticated, service_role;

create policy "Spiller gir samtykke selv" on public.consents for insert to authenticated
  with check (private.spiller_samtykker_selv()
              and parent_id = (select auth.uid())
              and player_id = (select private.my_player_id()));
create policy "Spiller trekker samtykke selv" on public.consents for update to authenticated
  using (parent_id = (select auth.uid()) and player_id = (select private.my_player_id()))
  with check (parent_id = (select auth.uid()) and player_id = (select private.my_player_id()));
