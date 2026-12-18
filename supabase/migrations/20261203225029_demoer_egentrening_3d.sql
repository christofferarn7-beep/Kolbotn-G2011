-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261203225029, navn demoer_egentrening_3d. Ikke endre: dette er det som er kjørt.

-- 3D-demoer til Egentrening: én rad per øvelse (kjegler, bevegelser, tekst og stemme).
create table public.demos (
  id text primary key check (id ~ '^[a-z0-9-]{2,60}$'),
  title text not null check (char_length(title) between 2 and 80),
  spec jsonb not null check (jsonb_typeof(spec) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.demos enable row level security;
revoke all on public.demos from anon;
grant select, insert, update, delete on public.demos to authenticated;
create policy "Medlemmer leser demoer" on public.demos for select to authenticated using ((select private.is_member()));
create policy "Trenere lager demoer" on public.demos for insert to authenticated with check ((select private.is_coach()));
create policy "Trenere endrer demoer" on public.demos for update to authenticated using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter demoer" on public.demos for delete to authenticated using ((select private.is_coach()));
create trigger demos_updated_at before update on public.demos for each row execute function private.set_updated_at();
