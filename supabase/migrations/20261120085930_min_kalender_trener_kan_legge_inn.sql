-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261120085930, navn min_kalender_trener_kan_legge_inn. Ikke endre: dette er det som er kjørt.

-- Treneren kan legge inn i spillernes kalender. Det treneren legger inn, kan ikke spilleren endre eller slette.
alter table public.personal_entries
  add column created_by uuid default auth.uid() references public.profiles(id) on delete set null;

drop policy "Legg til i egen kalender" on public.personal_entries;
drop policy "Endre egen kalender" on public.personal_entries;
drop policy "Slett fra egen kalender" on public.personal_entries;

create policy "Legg til i egen kalender" on public.personal_entries for insert to authenticated
  with check (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and private.has_consent(player_id)
        and (created_by is null or created_by = (select auth.uid())))
  );

create policy "Endre egen kalender" on public.personal_entries for update to authenticated
  using (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and (created_by is null or created_by = (select auth.uid())))
  )
  with check (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and private.has_consent(player_id)
        and (created_by is null or created_by = (select auth.uid())))
  );

create policy "Slett fra egen kalender" on public.personal_entries for delete to authenticated
  using (
    (select private.is_coach())
    or (player_id = (select private.my_player_id()) and (created_by is null or created_by = (select auth.uid())))
  );
