-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261123113240, navn feed_bilder_og_beskjeder. Ikke endre: dette er det som er kjørt.

create table public.media (
  id uuid primary key default gen_random_uuid(),
  path text not null check (path ~ '^img/feed/[a-z0-9]{16,64}\.bin$'),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  nokkel text not null check (nokkel ~ '^[A-Za-z0-9+/]{43}=$'),
  iv text not null check (iv ~ '^[A-Za-z0-9+/]{16}$'),
  alt text check (char_length(alt) <= 200),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index media_created_by_idx on public.media (created_by);
alter table public.media enable row level security;
create policy "Medlemmer ser bilder" on public.media for select to authenticated using ((select private.is_member()));
create policy "Trenere legger inn bilder" on public.media for insert to authenticated with check ((select private.is_coach()));
create policy "Trenere sletter bilder" on public.media for delete to authenticated using ((select private.is_coach()));

alter table public.inspiration alter column url drop not null;
alter table public.inspiration add column image_id uuid references public.media(id) on delete set null;
alter table public.inspiration add column route text check (route ~ '^[a-z]+(\?[a-z0-9=&_.-]+)?$' and char_length(route) <= 100);
alter table public.inspiration add constraint inspiration_har_innhold check (url is not null or route is not null or image_id is not null);
create index inspiration_image_id_idx on public.inspiration (image_id);
