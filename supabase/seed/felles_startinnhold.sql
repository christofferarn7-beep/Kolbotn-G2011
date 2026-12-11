-- 3.0 · felles startinnhold for utviklingsdelen (skjema v3): bare struktur
--
-- Kjøres etter migrasjonene, som service_role/postgres. Kan kjøres flere ganger:
-- rader som finnes fra før blir ikke overskrevet (on conflict do nothing),
-- så lagets egne rettelser står seg.
--
-- Innhold: nivåskala 1–5, områdene A–F, punktkodene (med har_sider, kilde og
-- sortering) og forslag til koblinger. Ingen lagspesifikke data, ingen personer.
--
-- Punkttekstene kjøres fra en fil utenfor repoet, se NYTT_LAG. Her står bare
-- nøytrale plassholdere («Punkt A1» osv.), som den fila overskriver.

begin;

-- Nivåskala (plassholdere) ------------------------------------------------------
insert into v3.nivaskala (niva, navn)
select n, 'Nivå ' || n from generate_series(1, 5) n
on conflict (niva) do nothing;

-- Områder (plassholdere for navn; type og rekkefølge er struktur) --------------
insert into v3.omrader (kode, navn, type, sort) values
  ('A', 'Område A', 'niva',   1),
  ('B', 'Område B', 'niva',   2),
  ('C', 'Område C', 'niva',   3),
  ('D', 'Område D', 'niva',   4),
  ('E', 'Område E', 'rutine', 5),
  ('F', 'Område F', 'fritt',  6)
on conflict (kode) do nothing;

-- A: 15 punkter (A1 dekker A1+A10, A14 er flyttet til D som D9) ----------------
insert into v3.punkter (id, omrade, navn, fpn_ref, sort)
select 'A' || n, 'A', 'Punkt A' || n, case n when 1 then 'A1+A10' else 'A' || n end, n
from generate_series(1, 17) n
where n not in (10, 14)
on conflict (id) do nothing;

-- B: 15 punkter -----------------------------------------------------------------
insert into v3.punkter (id, omrade, navn, fpn_ref, sort)
select 'B' || n, 'B', 'Punkt B' || n, 'B' || n, n
from generate_series(1, 15) n
on conflict (id) do nothing;

-- C: 13 punkter. Partallene 2–14 dekker høyre (id-en) og venstre (id + 1). ------
insert into v3.punkter (id, omrade, navn, har_sider, fpn_ref, sort)
select 'C' || n, 'C',
       case when n between 2 and 14 then 'Punkt C' || n || '/' || (n + 1) else 'Punkt C' || n end,
       n between 2 and 14,
       case when n between 2 and 14 then 'C' || n || '/C' || (n + 1) else 'C' || n end,
       n
from generate_series(1, 20) n
where not (n between 3 and 15 and n % 2 = 1)
on conflict (id) do nothing;

-- D: 8 + 1 (D9 er A14 fra skjemaet) --------------------------------------------
insert into v3.punkter (id, omrade, navn, fpn_ref, sort)
select 'D' || n, 'D', 'Punkt D' || n, case n when 9 then 'A14' else 'D' || n end, n
from generate_series(1, 9) n
on conflict (id) do nothing;

-- E: 7 rutiner (ukentlig sjekk, ikke nivå). E1 hentes fra belastningsloggen. ---
insert into v3.punkter (id, omrade, navn, fpn_ref, sort, kilde)
select 'E' || n, 'E', 'Punkt E' || n, 'E' || n, n, case n when 1 then 'belastning' else 'spiller' end
from generate_series(1, 7) n
on conflict (id) do nothing;

-- F: 6 hjelpespørsmål til det frie feltet (v3.omgivelser). Område F er «fritt»,
-- så disse kan aldri få nivå, prioriteres eller rutinesjekkes.
insert into v3.punkter (id, omrade, navn, fpn_ref, sort)
select 'F' || n, 'F', 'Punkt F' || n, 'F' || n, n
from generate_series(1, 6) n
on conflict (id) do nothing;

-- Koblinger (forslag) ----------------------------------------------------------
-- Peker på id-er i public.programs og public.demos (felles startinnhold) og på
-- lagets spillmodell-side. Finnes ikke id-en hos et lag, viser appen bare ikke lenken.
insert into v3.punkt_koblinger (punkt_id, type, ref, notat, sort) values
  ('C20', 'program', 'fpn-6-ballkontroll',  'Fra Plan_3.0', 1),
  ('C20', 'demo',    'vendinger',           'Fra Plan_3.0', 2),
  ('D2',  'program', 'fpn-3-topphastighet', 'Fra Plan_3.0', 1),
  ('D2',  'program', 'sprint-2',            'Fra Plan_3.0', 2),
  ('D2',  'demo',    'sprint-40',           'Forslag, bekreft', 3),
  ('C4',  'program', 'fpn-7-pasning',       'Forslag, bekreft', 1),
  ('C4',  'demo',    'veggpasning',         'Forslag, bekreft', 2),
  ('C6',  'program', 'fpn-7-pasning',       'Forslag, bekreft', 1),
  ('C6',  'demo',    'langpasning',         'Forslag, bekreft', 2),
  ('C2',  'program', 'fpn-8-blikk',         'Forslag, bekreft', 1)
on conflict (punkt_id, type, ref) do nothing;

-- Alle B-punktene peker til spillmodellen (samme som migrasjon 20261211120000).
insert into v3.punkt_koblinger (punkt_id, type, ref, notat, sort)
select p.id, 'spillmodell', 'spillmodell', 'Lagets spillmodell', 1
from v3.punkter p where p.omrade = 'B'
on conflict (punkt_id, type, ref) do nothing;

commit;
