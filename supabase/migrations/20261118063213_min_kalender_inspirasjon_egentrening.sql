-- Hentet fra Kolbotn-databasen (supabase_migrations.schema_migrations) 18.12.2026.
-- Versjon 20261118063213, navn min_kalender_inspirasjon_egentrening. Ikke endre: dette er det som er kjørt.

-- Min kalender: spillerens egne faste og enkeltstående oppføringer. Treneren ser alle.
create table public.personal_entries (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null default private.my_player_id() references public.players(id) on delete cascade,
  category text not null check (category in ('skole', 'kroppsoving', 'trening', 'kamp', 'mat', 'sovn', 'annet')),
  title text check (char_length(title) <= 60),
  weekdays smallint[] check (weekdays is null or (cardinality(weekdays) between 1 and 7 and weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[])),
  on_date date,
  starts time not null,
  ends time,
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fast_eller_en_dag check ((weekdays is null) <> (on_date is null))
);

create index personal_entries_player_idx on public.personal_entries (player_id);
create trigger personal_entries_updated_at before update on public.personal_entries
  for each row execute function private.set_updated_at();

alter table public.personal_entries enable row level security;
revoke all on public.personal_entries from anon;
grant select, insert, update, delete on public.personal_entries to authenticated;

create policy "Les egen kalender" on public.personal_entries for select to authenticated
  using (player_id = (select private.my_player_id()) or (select private.is_coach()));
create policy "Legg til i egen kalender" on public.personal_entries for insert to authenticated
  with check ((select private.is_coach()) or (player_id = (select private.my_player_id()) and private.has_consent(player_id)));
create policy "Endre egen kalender" on public.personal_entries for update to authenticated
  using ((select private.is_coach()) or player_id = (select private.my_player_id()))
  with check ((select private.is_coach()) or (player_id = (select private.my_player_id()) and private.has_consent(player_id)));
create policy "Slett fra egen kalender" on public.personal_entries for delete to authenticated
  using ((select private.is_coach()) or player_id = (select private.my_player_id()));

-- Inspirasjon: lenker treneren deler med laget.
create table public.inspiration (
  id uuid primary key default gen_random_uuid(),
  url text not null check (url ~* '^https?://\S+$' and char_length(url) <= 500),
  title text not null check (char_length(title) between 2 and 140),
  note text check (char_length(note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger inspiration_updated_at before update on public.inspiration
  for each row execute function private.set_updated_at();

alter table public.inspiration enable row level security;
revoke all on public.inspiration from anon;
grant select, insert, update, delete on public.inspiration to authenticated;

create policy "Medlemmer leser inspirasjon" on public.inspiration for select to authenticated
  using ((select private.is_member()));
create policy "Trenere deler inspirasjon" on public.inspiration for insert to authenticated
  with check ((select private.is_coach()));
create policy "Trenere endrer inspirasjon" on public.inspiration for update to authenticated
  using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter inspirasjon" on public.inspiration for delete to authenticated
  using ((select private.is_coach()));

-- Egentrening: programmer spillerne kan gjøre selv.
create table public.programs (
  id text primary key check (id ~ '^[a-z0-9-]{2,40}$'),
  title text not null check (char_length(title) between 2 and 80),
  category text not null check (category in ('ball', 'sprint', 'styrke', 'annet')),
  minutes smallint check (minutes between 5 and 240),
  summary text check (char_length(summary) <= 120),
  purpose text check (char_length(purpose) <= 240),
  body text not null default '',
  sort smallint not null default 100,
  updated_at timestamptz not null default now()
);

create trigger programs_updated_at before update on public.programs
  for each row execute function private.set_updated_at();

alter table public.programs enable row level security;
revoke all on public.programs from anon;
grant select, insert, update, delete on public.programs to authenticated;

create policy "Medlemmer leser programmer" on public.programs for select to authenticated
  using ((select private.is_member()));
create policy "Trenere lager programmer" on public.programs for insert to authenticated
  with check ((select private.is_coach()));
create policy "Trenere endrer programmer" on public.programs for update to authenticated
  using ((select private.is_coach())) with check ((select private.is_coach()));
create policy "Trenere sletter programmer" on public.programs for delete to authenticated
  using ((select private.is_coach()));

insert into public.programs (id, title, category, minutes, summary, purpose, sort, body) values
('balltouch', 'Balltouch og rolletrening', 'ball', 60, 'Ca. 700 touch · to og to',
 'Utvikle balltouchen og klargjøre kroppen til ettermiddagsøkta.', 10,
$b$Gjøres to og to. Totalt ca. 700 touch. Du trenger ball, en vegg og en makker.

## Oppvarming
- **Del 1 (200 touch):** Triksing en og en. Hold ballen i lufta til hverandre 20 ganger med to touch, og ta 20 headinger til hverandre.
- **Del 2 (100 touch):** Fotballtennis. Spill til 10 poeng per sett, og først til å vinne to sett.
- **Del 3 (160 touch):** Pasninger mot vegg: 2 × 20 direkte og 2 × 20 med første touch, med både høyre og venstre bein.
- **Del 4 (150 touch):** Pasning og mottak i firkant: 5 × 12 pasninger og mottak, med økende intensitet.

## Hoveddel 1: rolletrening (ca. 80 repetisjoner)
Spiller A er forsvarer og spiller B er angriper. Bytt roller neste gang.

| Øvelse | Mengde |
| --- | --- |
| A slår langpasning fra venstre. B tar ned og skyter. | 3 × 5 |
| B slår langpasning. A klarerer med hodet og kommuniserer tydelig. | 3 × 10 |
| A slår harde pasninger langs bakken. B tar imot og skyter. | 2 × 5 |

## Hoveddel 2: 1 mot 1 (ca. 50 repetisjoner)
- B utfordrer A: 2 × først til 5 poeng.
- A utfordrer B: 2 × først til 3 poeng.$b$),
('fotballhurtighet', 'Fotballhurtighet', 'ball', 75, 'Ca. 800 touch · med og uten ball',
 'Utvikle fotballhurtigheten med og uten ball.', 20,
$b$Totalt ca. 800 touch. Du trenger ball, 15 kjegler, en makker og noe å ta tiden med.

## Oppvarming
- **Del 1 (200 touch):** Føring mellom kjegler. 15 kjegler med to fot mellom: 5 øvelser × 2.
- **Del 2 (100 touch):** Føring i 8-tall med høyre og venstre fot. Først til 3 seire på hver fot.
- **Del 3 (100 touch):** Føring i sikksakk. Først til 5 seire.

## Hoveddel: lineær hurtighet
Ta 2–3 stigningsløp på 50 meter før maksløpene. Ta tiden på hvert løp, med fotoceller hvis dere har, ellers med stoppeklokke.

| Distanse | Løp | Pause |
| --- | --- | --- |
| 10 m | 3 | 2 min |
| 20 m | 3 | 2,5 min |
| 30 m | 3 | 3 min |

## Agility med ball
- Løp med ball i firkant: først til 3 seire.
- Løp med ball i firkant med rundkjøring: først til 3 seire.

## Før du starter
Sprint med friske bein på flatt, sklisikkert underlag. Har du vondt i knær, hæler eller rygg, eller har du vokst mye den siste tiden, snakk med treneren først.$b$),
('sprint-1', 'Sprint 1: Akselerasjon', 'sprint', 35, '4 × 10 m og 3 × 20 m',
 'Bli raskere på de første meterne.', 30,
$b$Varm opp i 15–20 minutter, med tre stigningsløp som blir gradvis raskere.

| Drag | Antall | Pause |
| --- | --- | --- |
| 10 m | 4 | ca. 2 min |
| 20 m | 3 | 2–3 min |

## Slik gjør du det
- Sprint med friske bein på flatt, sklisikkert underlag med god plass til å bremse ned.
- Avslutt hvis du blir merkbart tregere eller løper anspent.
- Ta gjerne tiden, så ser du kvaliteten på dragene.

## Før du starter
Har du vondt i knær, hæler eller rygg, eller har du vokst mye den siste tiden, snakk med treneren først. Er du tydelig støl etter beinøkter, tar du sprinten en annen dag.$b$),
('sprint-2', 'Sprint 2: Akselerasjon og toppfart', 'sprint', 40, '2 × 20 m og 3 × flyvende 10 m',
 'Trene akselerasjon og toppfart.', 40,
$b$Varm opp i 15–20 minutter, med tre stigningsløp som blir gradvis raskere.

| Drag | Antall | Pause |
| --- | --- | --- |
| 20 m | 2 | 2–3 min |
| Flyvende 10 m med 20–30 m tilløp | 3 | ca. 4 min |

På flyvende 10 m bygger du opp farten i tilløpet og løper maks gjennom de 10 meterne.

## Slik gjør du det
- Sprint med friske bein på flatt, sklisikkert underlag med god plass til å bremse ned.
- Avslutt hvis du blir merkbart tregere eller løper anspent.
- Ta gjerne tiden, så ser du kvaliteten på dragene.

## Før du starter
Har du vondt i knær, hæler eller rygg, eller har du vokst mye den siste tiden, snakk med treneren først. Er du tydelig støl etter beinøkter, tar du sprinten en annen dag.$b$),
('styrke-a', 'Styrke A: Bein', 'styrke', 45, 'Hopp, bein, baksida og kjerne',
 'Mer kraft i akselerasjoner og hopp, og bein og hofter som tåler kravene i fotballen.', 50,
$b$Utstyr: manualer eller vektstang. Varm opp og ta noen lette sett før hovedløftene. Gjør hoppene først, og ta 2–3 minutter pause mellom de tyngre settene.

| Øvelse | Mengde |
| --- | --- |
| CMJ (vertikalt hopp med svikt) | 2 × 3 |
| Splittknebøy med manualer | 3 × 6 per bein |
| RDL (rumensk markløft) med manualer eller stang | 3 × 6 |
| Assistert Nordic hamstring | 2 × 3 |
| Stående tåhev med vekt | 3 × 8 |
| Sideplanke | 2 × 20–30 sek per side |

## Vekt og mengde
- **Første uka:** to sett per øvelse og ett sett på tre repetisjoner i assistert Nordic. Bruk moderat vekt, og avslutt hvert sett med 3–4 gode repetisjoner igjen.
- **Når du kjenner øvelsene:** følg tabellen og ha 2–3 gode repetisjoner igjen.
- **Uvant med styrke:** to sett på 8–10 repetisjoner med lettere vekt.

Gi beskjed hvis du mangler utstyr, er usikker på teknikken eller har smerter.$b$),
('styrke-b', 'Styrke B: Overkropp', 'styrke', 45, 'Press, trekk og kjerne',
 'Sterkere overkropp i duellene.', 60,
$b$Utstyr: benk, manualer, stang til pullups og gjerne en strikk. Varm opp og ta noen lette sett før hovedløftene. Ta 2–3 minutter pause mellom de tyngre settene.

| Øvelse | Mengde |
| --- | --- |
| Benkpress eller manualpress | 3 × 6–8 |
| Pullups med strikk, eller ekstra vekt ved behov | 3 × 5–8 |
| Enarmsroing eller bench pull (velg én) | 3 × 6–8 |
| Skulderpress med manualer | 2 × 8 |
| Sideplanke eller Pallof press | 2 × 20–30 sek per side, eller 2 × 8 per side |

## Vekt og mengde
- **Første uka:** to sett per øvelse med moderat vekt. Avslutt hvert sett med 3–4 gode repetisjoner igjen.
- **Når du kjenner øvelsene:** følg tabellen og ha 2–3 gode repetisjoner igjen.
- **Uvant med styrke:** to sett på 8–10 repetisjoner med lettere vekt.

Gi beskjed hvis du mangler utstyr, er usikker på teknikken eller har smerter.$b$),
('styrke-c', 'Styrke C: Bein', 'styrke', 45, 'Hopp, knebøy, hofter og lyske',
 'Mer kraft i hopp og akselerasjoner, og sterke hofter og lyske.', 70,
$b$Utstyr: manual eller vektstang, og en benk til hip thrust. Varm opp og ta noen lette sett før hovedløftene. Gjør hoppene først, og ta 2–3 minutter pause mellom de tyngre settene.

| Øvelse | Mengde |
| --- | --- |
| Stående lengdehopp | 2 × 3 |
| Knebøy med manual eller vektstang | 3 × 6 |
| Hip thrust med vekt | 3 × 6 |
| Copenhagen adductor med kneet støttet | 2 × 5 per side |
| Tåhev med bøyd kne og vekt | 3 × 8 |
| Pallof press | 2 × 8 per side |

## Vekt og mengde
- **Første uka:** to sett per øvelse med moderat vekt. Avslutt hvert sett med 3–4 gode repetisjoner igjen.
- **Når du kjenner øvelsene:** følg tabellen og ha 2–3 gode repetisjoner igjen.
- **Uvant med styrke:** to sett på 8–10 repetisjoner med lettere vekt.

Gi beskjed hvis du mangler utstyr, er usikker på teknikken eller har smerter.$b$);
