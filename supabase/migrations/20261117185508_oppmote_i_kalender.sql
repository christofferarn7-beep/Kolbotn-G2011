-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261117185508, navn oppmote_i_kalender. Ikke endre: dette er det som er kjørt.

alter table public.events add column meet_at timestamptz;
alter table public.events add constraint oppmote_for_start check (meet_at is null or meet_at <= starts_at);
comment on column public.events.meet_at is 'Oppmøtetid. Standard for TG1: 15 minutter før start.';
