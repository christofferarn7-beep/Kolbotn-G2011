-- 3.0 · felles startinnhold for utviklingsdelen (skjema v3)
--
-- Kjøres etter migrasjonene, som service_role/postgres. Kan kjøres flere ganger:
-- rader som finnes fra før blir ikke overskrevet (on conflict do nothing),
-- så lagets egne rettelser står seg.
--
-- Innhold: nivåskala 1–5, områdene A–F, punktene og forslag til koblinger.
-- Ingen lagspesifikke data, ingen personer.
--
-- Punktnavn: bare de vi er sikre på (fra Plan_3.0 del 4) har ordentlig tekst.
-- Resten er merket «TODO: bekreft tekst» og må fylles inn fra FPN-skjemaet
-- «Plan og egenevaluering fotball» før appen vises for laget.

begin;

-- Nivåskala -------------------------------------------------------------------
insert into v3.nivaskala (niva, navn) values
  (1, 'Mangelfullt'),
  (2, 'Noe mangelfullt'),
  (3, 'Referansenivå for å skille seg ut i egen aldersgruppe'),
  (4, 'Sterk ferdighet / langt fremme nasjonalt'),
  (5, 'Toppnivå')
on conflict (niva) do nothing;

-- Områder ---------------------------------------------------------------------
insert into v3.omrader (kode, navn, type, sort) values
  ('A', 'Mentale egenskaper og rutiner', 'niva', 1),
  ('B', 'Spillforståelse', 'niva', 2),
  ('C', 'Tekniske ferdigheter', 'niva', 3),
  ('D', 'Fysiske egenskaper', 'niva', 4),
  ('E', 'Restitusjon, ernæring og skadeforebygging', 'rutine', 5),
  ('F', 'Omgivelser', 'fritt', 6)
on conflict (kode) do nothing;

-- A: 15 punkter (A1+A10 slått sammen, A14 flyttet til D som D9) ----------------
insert into v3.punkter (id, omrade, navn, fpn_ref, sort) values
  ('A1',  'A', 'Treningsvilje og innstilling på trening', 'A1+A10', 1),
  ('A2',  'A', 'TODO: bekreft tekst (A2)',  'A2',  2),
  ('A3',  'A', 'TODO: bekreft tekst (A3)',  'A3',  3),
  ('A4',  'A', 'TODO: bekreft tekst (A4)',  'A4',  4),
  ('A5',  'A', 'TODO: bekreft tekst (A5)',  'A5',  5),
  ('A6',  'A', 'TODO: bekreft tekst (A6)',  'A6',  6),
  ('A7',  'A', 'TODO: bekreft tekst (A7)',  'A7',  7),
  ('A8',  'A', 'TODO: bekreft tekst (A8)',  'A8',  8),
  ('A9',  'A', 'TODO: bekreft tekst (A9)',  'A9',  9),
  ('A11', 'A', 'TODO: bekreft tekst (A11)', 'A11', 11),
  ('A12', 'A', 'TODO: bekreft tekst (A12)', 'A12', 12),
  ('A13', 'A', 'TODO: bekreft tekst (A13)', 'A13', 13),
  ('A15', 'A', 'TODO: bekreft tekst (A15)', 'A15', 15),
  ('A16', 'A', 'TODO: bekreft tekst (A16)', 'A16', 16),
  ('A17', 'A', 'TODO: bekreft tekst (A17)', 'A17', 17)
on conflict (id) do nothing;

-- B: 15 punkter ----------------------------------------------------------------
insert into v3.punkter (id, omrade, navn, fpn_ref, sort)
select 'B' || n, 'B', 'TODO: bekreft tekst (B' || n || ')', 'B' || n, n
from generate_series(1, 15) n
on conflict (id) do nothing;

-- C: 13 punkter (høyre/venstre som to verdier for 7 punkter) -------------------
insert into v3.punkter (id, omrade, navn, har_sider, fpn_ref, sort) values
  ('C1',  'C', 'TODO: bekreft tekst (C1)',  false, 'C1',      1),
  ('C2',  'C', 'Mottak',                    true,  'C2/C3',   2),
  ('C4',  'C', 'Kortpasning',               true,  'C4/C5',   4),
  ('C6',  'C', 'Langpasning',               true,  'C6/C7',   6),
  ('C8',  'C', 'Innlegg',                   true,  'C8/C9',   8),
  ('C10', 'C', 'Skuddpresisjon',            true,  'C10/C11', 10),
  ('C12', 'C', 'Skuddkraft',                true,  'C12/C13', 12),
  ('C14', 'C', 'Volley',                    true,  'C14/C15', 14),
  ('C16', 'C', 'TODO: bekreft tekst (C16)', false, 'C16',     16),
  ('C17', 'C', 'TODO: bekreft tekst (C17)', false, 'C17',     17),
  ('C18', 'C', 'TODO: bekreft tekst (C18)', false, 'C18',     18),
  ('C19', 'C', 'TODO: bekreft tekst (C19)', false, 'C19',     19),
  ('C20', 'C', 'Vendinger',                 false, 'C20',     20)
on conflict (id) do nothing;

-- D: 8 + 1 (reaksjonsevne flyttet fra A14) -------------------------------------
insert into v3.punkter (id, omrade, navn, fpn_ref, sort) values
  ('D1', 'D', 'TODO: bekreft tekst (D1)', 'D1', 1),
  ('D2', 'D', 'Toppfart',                 'D2', 2),
  ('D3', 'D', 'TODO: bekreft tekst (D3)', 'D3', 3),
  ('D4', 'D', 'TODO: bekreft tekst (D4)', 'D4', 4),
  ('D5', 'D', 'TODO: bekreft tekst (D5)', 'D5', 5),
  ('D6', 'D', 'TODO: bekreft tekst (D6)', 'D6', 6),
  ('D7', 'D', 'TODO: bekreft tekst (D7)', 'D7', 7),
  ('D8', 'D', 'TODO: bekreft tekst (D8)', 'D8', 8),
  ('D9', 'D', 'Reaksjonsevne',            'A14', 9)
on conflict (id) do nothing;

-- E: rutiner (ukentlig sjekk, ikke nivå) ----------------------------------------
-- E1 er sikker. Søvn, mat, væske, oppvarming og skadeforebygging er sikre som tema,
-- men rekkefølgen/numrene E2–E6 er ikke bekreftet mot skjemaet. E7 er ukjent.
insert into v3.punkter (id, omrade, navn, forklaring, fpn_ref, sort) values
  ('E1', 'E', 'Intensitetsstyring', 'Kobles til belastningen som logges etter økt.', 'E1', 1),
  ('E2', 'E', 'Søvn',              null, 'TODO: bekreft nummer', 2),
  ('E3', 'E', 'Mat',               null, 'TODO: bekreft nummer', 3),
  ('E4', 'E', 'Væske',             null, 'TODO: bekreft nummer', 4),
  ('E5', 'E', 'Oppvarming',        null, 'TODO: bekreft nummer', 5),
  ('E6', 'E', 'Skadeforebygging',  null, 'TODO: bekreft nummer', 6),
  ('E7', 'E', 'TODO: bekreft tekst (E7)', null, 'TODO: bekreft nummer', 7)
on conflict (id) do nothing;

-- F har ingen punkter: ett valgfritt fritt felt per runde (v3.omgivelser).

-- Koblinger (forslag) ----------------------------------------------------------
-- Peker på id-er i public.programs og public.demos (felles startinnhold).
-- Finnes ikke id-en hos et lag, viser appen bare ikke lenken.
insert into v3.punkt_koblinger (punkt_id, type, ref, notat, sort) values
  ('C20', 'program', 'fpn-6-ballkontroll',  'Fra planen: C20 vendinger -> FPN 6', 1),
  ('C20', 'demo',    'vendinger',           'Fra planen: demoen «vendinger»', 2),
  ('D2',  'program', 'fpn-3-topphastighet', 'Fra planen: D2 toppfart -> sprintprogrammene', 1),
  ('D2',  'program', 'sprint-2',            'Fra planen: D2 toppfart -> sprintprogrammene', 2),
  ('D2',  'demo',    'sprint-40',           'Forslag, bekreft', 3),
  ('C4',  'program', 'fpn-7-pasning',       'Forslag, bekreft', 1),
  ('C4',  'demo',    'veggpasning',         'Forslag, bekreft', 2),
  ('C6',  'program', 'fpn-7-pasning',       'Forslag, bekreft', 1),
  ('C6',  'demo',    'langpasning',         'Forslag, bekreft', 2),
  ('C2',  'program', 'fpn-8-blikk',         'Forslag, bekreft', 1)
on conflict (punkt_id, type, ref) do nothing;

commit;
