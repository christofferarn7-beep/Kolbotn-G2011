-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261206080232, navn media_tillat_video. Ikke endre: dette er det som er kjørt.

alter table public.media drop constraint media_mime_check;
alter table public.media add constraint media_mime_check check (mime = any (array['image/jpeg'::text, 'image/png'::text, 'image/webp'::text, 'video/mp4'::text]));
