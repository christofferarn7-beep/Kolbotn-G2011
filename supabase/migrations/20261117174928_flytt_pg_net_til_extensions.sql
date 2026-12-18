-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261117174928, navn flytt_pg_net_til_extensions. Ikke endre: dette er det som er kjørt.

drop extension if exists pg_net;
create extension if not exists pg_net with schema extensions;
