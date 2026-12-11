-- Tester migrasjonen 20261211090000_v3_justeringer.sql. Bare oppdiktede testdata, bare lokal Postgres.
-- Kjøres av kjor_lokalt.ps1 ETTER v3_tilgang_test.sql i samme database, og bruker
-- testhjelperne (skjema test) og de oppdiktede personene derfra:
--   Spiller A ...a1, Spiller B ...b1, Forelder F ...f1 (til A), Trener T ...c1.
-- Tilstand fra forrige fil: A sin runde ...a1 er levert (plan 3...a1 med 3 prioriteringer
-- og månedsplan 1), B har en åpen runde ...b1, treneren har skrevet 2 kommentarer.

\set QUIET on
reset role;

-- ---------------------------------------------------------------------------
-- Struktur (som postgres)
-- ---------------------------------------------------------------------------
select test.ok(not exists (
  select 1 from pg_class c where c.relnamespace = 'v3'::regnamespace and c.relkind = 'r' and not c.relrowsecurity
), 'justeringer: RLS er på for alle tabeller i v3, også de nye');
select test.ok(not exists (
  select 1 from information_schema.role_table_grants
  where grantee = 'anon' and table_schema = 'v3' and table_name in ('fokus_avkrysning', 'spillerprofil')
), 'anon har ingen rettigheter på fokus_avkrysning og spillerprofil');
select test.ok(not has_function_privilege('anon', 'v3.lever_runde(uuid,text,jsonb)', 'execute'),
  'anon kan ikke kjøre lever_runde');
select test.ok(has_function_privilege('authenticated', 'v3.lever_runde(uuid,text,jsonb)', 'execute'),
  'authenticated kan kjøre lever_runde');
select test.ok(not (select prosecdef from pg_proc where oid = 'v3.lever_runde(uuid,text,jsonb)'::regprocedure),
  'lever_runde er security invoker (RLS gjelder)');
select test.ok(not exists (select 1 from pg_constraint where conname = 'prioriteringer_plan_id_punkt_id_key'),
  'gammel unik (plan_id, punkt_id) er borte');
select test.ok(not exists (
  select 1 from information_schema.columns where table_schema = 'public' and table_name = 'players'
    and column_name in ('draktnummer', 'foretrukket_fot')
), '2.0-tabellen players er ikke endret');
select test.ok((select count(*) from v3.trenerkommentarer where skrevet_av_navn = 'Testtrener T') = 2,
  'eksisterende kommentarer har fått trenerens navn');

-- ---------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '';
set role anon;
select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000b1', null, '[]')$$,
  array['42501'], 'anon kan ikke levere runde');
select test.feiler($$select * from v3.fokus_avkrysning$$, array['42501'], 'anon kan ikke lese avkrysning');
select test.feiler($$select * from v3.spillerprofil$$, array['42501'], 'anon kan ikke lese spillerprofil');

-- ---------------------------------------------------------------------------
-- Spiller A: side i prioriteringer
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
set role authenticated;

select test.ok(test.endrer($$insert into v3.runder (id) values ('20000000-0000-0000-0000-0000000000a2')$$) = 1,
  'spiller A lager ny runde');
select test.ok(test.endrer($$insert into v3.planer (id, runde_id, resultatmal)
  values ('30000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-0000000000a2', 'Utkast')$$) = 1,
  'spiller A lager plan til den nye runden');
select test.ok(test.endrer($$insert into v3.prioriteringer (plan_id, plass, punkt_id, side) values
  ('30000000-0000-0000-0000-0000000000a2', 1, 'C2', 'hoyre'),
  ('30000000-0000-0000-0000-0000000000a2', 2, 'C2', 'venstre')$$) = 2,
  'side: samme punkt kan prioriteres for høyre og venstre');
select test.feiler($$insert into v3.prioriteringer (plan_id, plass, punkt_id, side)
  values ('30000000-0000-0000-0000-0000000000a2', 3, 'C2', 'hoyre')$$, array['23505'],
  'side: samme punkt og side to ganger avvises');
select test.feiler($$insert into v3.prioriteringer (plan_id, plass, punkt_id, side)
  values ('30000000-0000-0000-0000-0000000000a2', 3, 'A1', 'hoyre')$$, array['P0001'],
  'side: avvises på punkt uten har_sider');
select test.feiler($$insert into v3.prioriteringer (plan_id, plass, punkt_id, side)
  values ('30000000-0000-0000-0000-0000000000a2', 3, 'C4', 'midt')$$, array['23514'],
  'side: bare hoyre/venstre');
select test.ok(test.endrer($$insert into v3.prioriteringer (plan_id, plass, punkt_id)
  values ('30000000-0000-0000-0000-0000000000a2', 3, 'A1')$$) = 1, 'side: punkt uten side går fint uten side');
select test.feiler($$insert into v3.prioriteringer (plan_id, plass, punkt_id)
  values ('30000000-0000-0000-0000-0000000000a2', 3, 'A2')$$, array['23505'], 'side: maks 3 gjelder fortsatt (plass opptatt)');
select test.feiler($$insert into v3.prioriteringer (plan_id, plass, punkt_id)
  values ('30000000-0000-0000-0000-0000000000a2', 4, 'A2')$$, array['23514'], 'side: plass 4 avvises fortsatt');
select test.feiler($$update v3.prioriteringer set side = 'venstre'
  where plan_id = '30000000-0000-0000-0000-0000000000a2' and plass = 3$$, array['P0001'],
  'side: kan ikke settes i ettertid på punkt uten sider');

-- ---------------------------------------------------------------------------
-- Spiller A: lever_runde
-- ---------------------------------------------------------------------------
select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000a2', 'x',
  '[{"punkt_id":"A1"},{"punkt_id":"A2"},{"punkt_id":"A3"},{"punkt_id":"A4"}]')$$, array['P0001'],
  'lever_runde: 4 prioriteringer avvises');
select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000a2', 'x',
  '[{"punkt_id":"A1","side":"hoyre"}]')$$, array['P0001'], 'lever_runde: side på punkt uten sider avvises');
select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000a2', 'x', '{"punkt_id":"A1"}')$$,
  array['22023'], 'lever_runde: prioriteringer må være en liste');
select test.ok((select levert_at is null from v3.runder where id = '20000000-0000-0000-0000-0000000000a2')
  and (select count(*) from v3.prioriteringer where plan_id = '30000000-0000-0000-0000-0000000000a2') = 3
  and (select resultatmal from v3.planer where id = '30000000-0000-0000-0000-0000000000a2') = 'Utkast',
  'lever_runde: mislykket levering endrer ingenting (én transaksjon)');
select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000b1', 'x', '[]')$$,
  array['42501'], 'lever_runde: spiller A kan ikke levere B sin runde');
select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000a1', 'x', '[]')$$,
  array['P0001'], 'lever_runde: levert runde er låst');

select test.ok(v3.lever_runde('20000000-0000-0000-0000-0000000000a2', '  Oppdiktet resultatmål  ',
  '[{"punkt_id":"C2","side":"venstre","strategi":"Oppdiktet tiltak"},{"punkt_id":"D2"},{"plass":3,"punkt_id":"C2","side":"hoyre"}]')
  = '30000000-0000-0000-0000-0000000000a2', 'lever_runde: egen åpen runde går, gjenbruker planen og returnerer plan-id');
select test.ok((select levert_at is not null from v3.runder where id = '20000000-0000-0000-0000-0000000000a2'),
  'lever_runde: runden er levert');
select test.ok((select resultatmal from v3.planer where id = '30000000-0000-0000-0000-0000000000a2') = 'Oppdiktet resultatmål',
  'lever_runde: resultatmålet er lagret (trimmet)');
select test.ok((select string_agg(plass || ':' || punkt_id || ':' || coalesce(side, '-'), ',' order by plass)
  from v3.prioriteringer where plan_id = '30000000-0000-0000-0000-0000000000a2') = '1:C2:venstre,2:D2:-,3:C2:hoyre',
  'lever_runde: prioriteringene er erstattet, med side');
select test.ok((select strategi from v3.prioriteringer where plan_id = '30000000-0000-0000-0000-0000000000a2' and plass = 1)
  = 'Oppdiktet tiltak', 'lever_runde: strategi er lagret');
select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000a2', 'x', '[]')$$,
  array['P0001'], 'lever_runde: kan ikke levere samme runde to ganger');

-- ---------------------------------------------------------------------------
-- Spiller A: avkrysning
-- ---------------------------------------------------------------------------
select test.ok(test.endrer($$insert into v3.fokus_avkrysning (plan_id, punkt_id, gjort, player_id)
  values ('30000000-0000-0000-0000-0000000000a2', 'C2', true, '10000000-0000-0000-0000-0000000000b1')$$) = 1,
  'avkrysning: spiller krysser av punkt i egen plan');
select test.ok((select player_id from v3.fokus_avkrysning where punkt_id = 'C2')
  = '10000000-0000-0000-0000-0000000000a1', 'avkrysning: player_id settes av databasen (ikke klienten)');
select test.ok(test.endrer($$insert into v3.fokus_avkrysning (maanedsplan_id, tekst)
  select id, 'Oppdiktet fokus' from v3.maanedsplaner
  where plan_id = '30000000-0000-0000-0000-0000000000a1' and maned = 1$$) = 1,
  'avkrysning: spiller legger fritekst i egen månedsplan');
select test.ok(test.endrer($$insert into v3.fokus_avkrysning (plan_id, punkt_id, gjort)
  values ('30000000-0000-0000-0000-0000000000a2', 'C2', false)
  on conflict (plan_id, maanedsplan_id, punkt_id, tekst) do update set gjort = excluded.gjort$$) = 1,
  'avkrysning: upsert på samme punkt går');
select test.ok((select count(*) from v3.fokus_avkrysning) = 2
  and not (select gjort from v3.fokus_avkrysning where punkt_id = 'C2'),
  'avkrysning: upsert oppdaterte i stedet for å lage ny rad');
select test.feiler($$insert into v3.fokus_avkrysning (plan_id, maanedsplan_id, tekst)
  select '30000000-0000-0000-0000-0000000000a2', id, 'x' from v3.maanedsplaner limit 1$$,
  array['23514'], 'avkrysning: plan ELLER månedsplan, ikke begge');
select test.feiler($$insert into v3.fokus_avkrysning (plan_id) values ('30000000-0000-0000-0000-0000000000a2')$$,
  array['23514'], 'avkrysning: må ha punkt eller tekst');

-- ---------------------------------------------------------------------------
-- Spiller A: spillerprofil
-- ---------------------------------------------------------------------------
select test.ok(test.endrer($$insert into v3.spillerprofil (draktnummer, foretrukket_fot) values (10, 'venstre')$$) = 1,
  'spillerprofil: spiller lager egen');
select test.ok((select player_id from v3.spillerprofil) = '10000000-0000-0000-0000-0000000000a1',
  'spillerprofil: player_id settes til spillerens egen');
select test.feiler($$update v3.spillerprofil set draktnummer = 100$$, array['23514'], 'spillerprofil: draktnummer 100 avvises');
select test.feiler($$update v3.spillerprofil set draktnummer = 0$$, array['23514'], 'spillerprofil: draktnummer 0 avvises');
select test.feiler($$update v3.spillerprofil set foretrukket_fot = 'midt'$$, array['23514'], 'spillerprofil: ukjent fot avvises');
select test.ok(test.endrer($$update v3.spillerprofil set foretrukket_fot = 'begge'$$) = 1, 'spillerprofil: spiller endrer egen');
select test.feiler($$insert into v3.spillerprofil (player_id, draktnummer) values ('10000000-0000-0000-0000-0000000000b1', 9)$$,
  array['42501'], 'spillerprofil: spiller A kan ikke lage profil for B');

-- ---------------------------------------------------------------------------
-- Spiller B
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;

select test.ok((select count(*) from v3.fokus_avkrysning) = 0, 'avkrysning: spiller B ser ikke A sine');
select test.ok(test.endrer($$update v3.fokus_avkrysning set gjort = true$$) = 0, 'avkrysning: spiller B kan ikke endre A sine');
select test.ok(test.endrer($$delete from v3.fokus_avkrysning$$) = 0, 'avkrysning: spiller B kan ikke slette A sine');
select test.feiler($$insert into v3.fokus_avkrysning (plan_id, tekst) values ('30000000-0000-0000-0000-0000000000a2', 'x')$$,
  array['42501'], 'avkrysning: spiller B kan ikke krysse av i A sin plan');
select test.ok((select count(*) from v3.spillerprofil) = 0, 'spillerprofil: spiller B ser ikke A sin');
select test.ok(test.endrer($$update v3.spillerprofil set draktnummer = 99$$) = 0, 'spillerprofil: spiller B kan ikke endre A sin');

select test.ok((select v3.lever_runde('20000000-0000-0000-0000-0000000000b1', null, '[]')) is not null,
  'lever_runde: spiller B leverer egen runde uten plan fra før');
select test.ok((select count(*) from v3.planer where runde_id = '20000000-0000-0000-0000-0000000000b1'
       and player_id = '10000000-0000-0000-0000-0000000000b1') = 1
  and (select levert_at is not null from v3.runder where id = '20000000-0000-0000-0000-0000000000b1'),
  'lever_runde: ny plan er laget for B, og runden er levert');

-- ---------------------------------------------------------------------------
-- Trener
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
set role authenticated;

select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000a2', 'x', '[]')$$,
  array['42501'], 'lever_runde: trener kan ikke levere for spiller');
select test.ok((select count(*) from v3.prioriteringer where side is not null) = 2, 'trener ser sidene i prioriteringene');

select test.ok((select count(*) from v3.fokus_avkrysning) = 2, 'avkrysning: trener leser');
select test.ok(test.endrer($$update v3.fokus_avkrysning set gjort = true$$) = 0, 'avkrysning: trener kan ikke endre');
select test.feiler($$insert into v3.fokus_avkrysning (plan_id, tekst) values ('30000000-0000-0000-0000-0000000000a2', 'x')$$,
  array['42501'], 'avkrysning: trener kan ikke krysse av');

select test.ok(test.endrer($$insert into v3.trenerkommentarer (plan_id, tekst, skrevet_av_navn)
  values ('30000000-0000-0000-0000-0000000000a2', 'Oppdiktet kommentar', 'Falskt navn')$$) = 1,
  'trenernavn: trener kommenterer og prøver å sette navnet selv');
select test.ok((select skrevet_av_navn from v3.trenerkommentarer where plan_id = '30000000-0000-0000-0000-0000000000a2')
  = 'Testtrener T', 'trenernavn: navnet kommer fra profiles, ikke fra klienten');
select test.ok(test.endrer($$update v3.trenerkommentarer set skrevet_av_navn = 'Falskt navn', tekst = 'Endret kommentar'
  where plan_id = '30000000-0000-0000-0000-0000000000a2'$$) = 1, 'trenernavn: trener endrer egen kommentar');
select test.ok((select skrevet_av_navn from v3.trenerkommentarer where plan_id = '30000000-0000-0000-0000-0000000000a2') = 'Testtrener T'
  and (select tekst from v3.trenerkommentarer where plan_id = '30000000-0000-0000-0000-0000000000a2') = 'Endret kommentar',
  'trenernavn: kan ikke endres ved update (teksten kan)');

select test.ok((select count(*) from v3.spillerprofil) = 1, 'spillerprofil: trener leser');
select test.ok(test.endrer($$update v3.spillerprofil set draktnummer = 11
  where player_id = '10000000-0000-0000-0000-0000000000a1'$$) = 1, 'spillerprofil: trener endrer');
select test.ok(test.endrer($$insert into v3.spillerprofil (player_id, draktnummer, foretrukket_fot)
  values ('10000000-0000-0000-0000-0000000000b1', 7, 'hoyre')$$) = 1, 'spillerprofil: trener lager for spiller B');

-- ---------------------------------------------------------------------------
-- Forelder til A
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
set role authenticated;

select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000a2', 'x', '[]')$$,
  array['42501'], 'lever_runde: forelder kan ikke levere for barnet');
select test.ok((select count(*) from v3.fokus_avkrysning) = 2, 'avkrysning: forelder leser barnets');
select test.ok(test.endrer($$update v3.fokus_avkrysning set gjort = true$$) = 0, 'avkrysning: forelder kan ikke endre');
select test.ok(test.endrer($$delete from v3.fokus_avkrysning$$) = 0, 'avkrysning: forelder kan ikke slette');
select test.feiler($$insert into v3.fokus_avkrysning (plan_id, tekst) values ('30000000-0000-0000-0000-0000000000a2', 'x')$$,
  array['42501'], 'avkrysning: forelder kan ikke krysse av');
select test.ok((select count(*) from v3.trenerkommentarer where skrevet_av_navn = 'Testtrener T') = 3,
  'trenernavn: forelder ser trenerens navn');
select test.ok((select count(*) from v3.spillerprofil) = 1
  and (select player_id from v3.spillerprofil) = '10000000-0000-0000-0000-0000000000a1',
  'spillerprofil: forelder ser bare barnets');
select test.ok(test.endrer($$update v3.spillerprofil set draktnummer = 1$$) = 0, 'spillerprofil: forelder kan ikke endre');
select test.ok(test.endrer($$delete from v3.spillerprofil$$) = 0, 'spillerprofil: forelder kan ikke slette');

-- ---------------------------------------------------------------------------
-- Spiller A ser trenerens endring og kan krysse av videre
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
set role authenticated;
select test.ok((select draktnummer from v3.spillerprofil) = 11, 'spillerprofil: spiller ser trenerens endring');
select test.ok(test.endrer($$update v3.fokus_avkrysning set gjort = true where punkt_id = 'C2'$$) = 1,
  'avkrysning: spiller krysser av igjen (også etter at runden er levert)');

reset role;
