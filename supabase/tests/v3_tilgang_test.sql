-- Tester tilgangsreglene i skjema v3. Bare oppdiktede testdata, bare lokal Postgres.
-- Hver test skriver «OK: ...» (NOTICE) eller feiler med «FEIL: ...» (ERROR).
-- Kjøres av kjor_lokalt.ps1 med ON_ERROR_STOP=0 og variabelen forventet_v3_regler.
--
-- Personer (oppdiktet):
--   Spiller A  bruker ...a1  spiller 1...a1
--   Spiller B  bruker ...b1  spiller 1...b1
--   Forelder F bruker ...f1  forelder til spiller A
--   Trener T   bruker ...c1

\set QUIET on

-- ---------------------------------------------------------------------------
-- Testhjelpere (eies av postgres, kjøres som innlogget rolle)
-- ---------------------------------------------------------------------------
create schema test;
grant usage on schema test to anon, authenticated;

create function test.ok(betingelse boolean, navn text) returns void
language plpgsql as $$
begin
  if coalesce(betingelse, false) then
    raise notice 'OK: %', navn;
  else
    raise exception 'FEIL: %', navn;
  end if;
end $$;

create function test.feiler(sql text, koder text[], navn text) returns void
language plpgsql as $$
declare
  kode text;
  melding text;
begin
  begin
    execute sql;
  exception when others then
    kode := sqlstate;
    melding := sqlerrm;
  end;
  if kode is null then
    raise exception 'FEIL: % (ingen feil, men det skulle feilet)', navn;
  elsif kode = any (koder) then
    raise notice 'OK: % (avvist med %)', navn, kode;
  else
    raise exception 'FEIL: % (fikk % %)', navn, kode, melding;
  end if;
end $$;

create function test.endrer(sql text) returns integer
language plpgsql as $$
declare n integer;
begin
  execute sql;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema test to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Oppdiktede personer (som postgres, forbi RLS)
-- ---------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'spiller.a@test.invalid'),
  ('00000000-0000-0000-0000-0000000000b1', 'spiller.b@test.invalid'),
  ('00000000-0000-0000-0000-0000000000f1', 'forelder.f@test.invalid'),
  ('00000000-0000-0000-0000-0000000000c1', 'trener.t@test.invalid');
insert into public.players (id, full_name) values
  ('10000000-0000-0000-0000-0000000000a1', 'Testspiller A'),
  ('10000000-0000-0000-0000-0000000000b1', 'Testspiller B');
insert into public.profiles (id, username, full_name, role, player_id) values
  ('00000000-0000-0000-0000-0000000000a1', 'test-a', 'Testspiller A', 'spiller', '10000000-0000-0000-0000-0000000000a1'),
  ('00000000-0000-0000-0000-0000000000b1', 'test-b', 'Testspiller B', 'spiller', '10000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000f1', 'test-f', 'Testforelder F', 'forelder', null),
  ('00000000-0000-0000-0000-0000000000c1', 'test-t', 'Testtrener T', 'trener', null);
insert into public.parent_links (parent_id, player_id) values
  ('00000000-0000-0000-0000-0000000000f1', '10000000-0000-0000-0000-0000000000a1');

-- ---------------------------------------------------------------------------
-- Struktur (som postgres)
-- ---------------------------------------------------------------------------
select test.ok(not exists (
  select 1 from pg_class c where c.relnamespace = 'v3'::regnamespace and c.relkind = 'r' and not c.relrowsecurity
), 'RLS er på for alle tabeller i v3');

select test.ok((select count(*) from pg_class c where c.relnamespace = 'v3'::regnamespace and c.relkind = 'r') = 14,
  'v3 har 14 tabeller (12 + fokus_avkrysning og spillerprofil)');

select test.ok(not exists (
  select 1 from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'v3'
), 'anon har ingen tabellrettigheter i v3');

select test.ok(not has_schema_privilege('anon', 'v3', 'usage') and not has_schema_privilege('anon', 'v3_intern', 'usage'),
  'anon har ikke tilgang til skjemaene v3 og v3_intern');

select test.ok(not exists (
  select 1 from pg_constraint k where k.connamespace = 'v3'::regnamespace
    and pg_get_constraintdef(k.oid) ~ '\m10\M'
), 'ingen 1–10-skala i v3');

select test.ok((select count(*) from v3.punkter where omrade = 'A') = 15, 'A har 15 punkter');
select test.ok((select count(*) from v3.punkter where omrade = 'B') = 15, 'B har 15 punkter');
select test.ok((select count(*) from v3.punkter where omrade = 'C') = 13, 'C har 13 punkter');
select test.ok((select count(*) from v3.punkter where omrade = 'C' and har_sider) = 7, 'C har 7 punkter med høyre/venstre');
select test.ok((select count(*) from v3.punkter where omrade = 'D') = 9, 'D har 8+1 punkter');
select test.ok((select count(*) from v3.punkter where omrade = 'E') = 7, 'E har 7 rutiner');
select test.ok((select count(*) from v3.punkter where omrade = 'F') = 6
  and (select type from v3.omrader where kode = 'F') = 'fritt', 'F har 6 hjelpespørsmål og er fritt felt (ingen nivå)');

select test.ok((select count(*) from pg_policies where schemaname = 'public' and policyname like 'v3:%') = :forventet_v3_regler,
  'grunnmur: riktig antall v3-regler på felles tabeller (0 når 2.0 finnes, 5 på tomt prosjekt)');

-- ---------------------------------------------------------------------------
-- anon
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '';
set role anon;
select test.feiler($$select * from v3.runder$$, array['42501'], 'anon kan ikke lese runder');
select test.feiler($$select * from v3.punkter$$, array['42501'], 'anon kan ikke lese punkter');
select test.feiler($$insert into v3.runder (player_id) values ('10000000-0000-0000-0000-0000000000a1')$$,
  array['42501'], 'anon kan ikke lage runde');

-- ---------------------------------------------------------------------------
-- Spiller A fyller ut
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
set role authenticated;

select test.ok((select count(*) from v3.punkter) = 65, 'spiller leser alle 65 punktene (59 + F1–F6)');
select test.ok(test.endrer($$insert into v3.runder (id) values ('20000000-0000-0000-0000-0000000000a1')$$) = 1,
  'spiller A lager egen runde');
select test.ok((select player_id from v3.runder where id = '20000000-0000-0000-0000-0000000000a1')
  = '10000000-0000-0000-0000-0000000000a1', 'runden får spiller A sin id automatisk');
select test.ok(test.endrer($$insert into v3.vurderinger (runde_id, punkt_id, niva, onsket_niva, niva_venstre, onsket_venstre)
  values ('20000000-0000-0000-0000-0000000000a1', 'C2', 3, 4, 2, 3)$$) = 1, 'spiller setter høyre og venstre på C2');
select test.ok(test.endrer($$insert into v3.vurderinger (runde_id, punkt_id, niva, onsket_niva)
  values ('20000000-0000-0000-0000-0000000000a1', 'A1', 4, 5)$$) = 1, 'spiller setter nivå på A1');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, niva, niva_venstre)
  values ('20000000-0000-0000-0000-0000000000a1', 'A2', 2, 2)$$, array['P0001'], 'venstre-verdi avvises på punkt uten sider');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, niva)
  values ('20000000-0000-0000-0000-0000000000a1', 'B1', 6)$$, array['23514'], 'nivå 6 avvises (bare 1–5)');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, onsket_niva)
  values ('20000000-0000-0000-0000-0000000000a1', 'B1', 0)$$, array['23514'], 'ønsket nivå 0 avvises');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, niva)
  values ('20000000-0000-0000-0000-0000000000a1', 'E1', 3)$$, array['P0001'], 'E får ikke nivå');
select test.feiler($$insert into v3.runder (player_id) values ('10000000-0000-0000-0000-0000000000b1')$$,
  array['42501'], 'spiller A kan ikke lage runde for spiller B');

select test.ok(test.endrer($$insert into v3.omgivelser (runde_id, tekst)
  values ('20000000-0000-0000-0000-0000000000a1', 'Oppdiktet tekst om omgivelser')$$) = 1, 'spiller skriver F (ikke delt)');

select test.ok(test.endrer($$insert into v3.planer (id, runde_id, resultatmal)
  values ('30000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-0000000000a1', 'Oppdiktet mål')$$) = 1,
  'spiller lager 6-månedersplan');
select test.ok(test.endrer($$insert into v3.prioriteringer (plan_id, plass, punkt_id) values
  ('30000000-0000-0000-0000-0000000000a1', 1, 'C2'),
  ('30000000-0000-0000-0000-0000000000a1', 2, 'D2'),
  ('30000000-0000-0000-0000-0000000000a1', 3, 'A1')$$) = 3, 'spiller velger 3 prioriteringer');
select test.feiler($$insert into v3.prioriteringer (plan_id, plass, punkt_id)
  values ('30000000-0000-0000-0000-0000000000a1', 4, 'B1')$$, array['23514'], 'prioritering nr. 4 avvises');
select test.feiler($$insert into v3.prioriteringer (plan_id, plass, punkt_id)
  values ('30000000-0000-0000-0000-0000000000a1', 1, 'B1')$$, array['23505'], 'fjerde prioritering på opptatt plass avvises');
select test.feiler($$insert into v3.prioriteringer (plan_id, plass, punkt_id)
  values ('30000000-0000-0000-0000-0000000000a1', 0, 'B1')$$, array['23514'], 'prioritering på plass 0 avvises');
select test.ok((select count(*) from v3.prioriteringer where plan_id = '30000000-0000-0000-0000-0000000000a1') = 3,
  'planen har fortsatt nøyaktig 3 prioriteringer');
select test.ok(test.endrer($$update v3.prioriteringer set punkt_id = 'B3'
  where plan_id = '30000000-0000-0000-0000-0000000000a1' and plass = 3$$) = 1, 'spiller kan bytte en prioritering');

select test.ok(test.endrer($$insert into v3.maanedsplaner (plan_id, maned, hovedfokus)
  values ('30000000-0000-0000-0000-0000000000a1', 1, 'Oppdiktet fokus')$$) = 1, 'spiller lager månedsplan 1');
select test.feiler($$insert into v3.maanedsplaner (plan_id, maned) values ('30000000-0000-0000-0000-0000000000a1', 7)$$,
  array['23514'], 'måned 7 avvises');

select test.ok(test.endrer($$insert into v3.rutinesjekk (uke, punkt_id, dager) values ('2026-12-07', 'E2', 5)$$) = 1,
  'spiller fyller ukentlig rutinesjekk');
select test.feiler($$insert into v3.rutinesjekk (uke, punkt_id, dager) values ('2026-12-07', 'C2', 5)$$,
  array['P0001'], 'rutinesjekk bare for E-punkter');
select test.feiler($$insert into v3.rutinesjekk (uke, punkt_id, dager) values ('2026-12-08', 'E3', 5)$$,
  array['23514'], 'uke må være en mandag');
select test.feiler($$insert into v3.rutinesjekk (uke, punkt_id, dager) values ('2026-12-07', 'E3', 8)$$,
  array['23514'], 'dager over 7 avvises');

select test.feiler($$insert into v3.trenerkommentarer (runde_id, tekst)
  values ('20000000-0000-0000-0000-0000000000a1', 'Ros meg selv')$$, array['42501'], 'spiller kan ikke skrive trenerkommentar');
select test.feiler($$insert into v3.punkt_koblinger (punkt_id, type, ref) values ('C1', 'demo', 'x-test')$$,
  array['42501'], 'spiller kan ikke endre koblinger');
select test.feiler($$update v3.punkter set navn = 'Hacket' where id = 'C2'$$,
  array['42501'], 'spiller kan ikke endre punktene');

-- ---------------------------------------------------------------------------
-- Spiller B ser ikke A og kan ikke skrive for A
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;

select test.ok((select count(*) from v3.runder) = 0, 'spiller B ser ingen av A sine runder');
select test.ok((select count(*) from v3.vurderinger) = 0, 'spiller B ser ingen av A sine vurderinger');
select test.ok((select count(*) from v3.omgivelser) = 0, 'spiller B ser ikke A sin F');
select test.ok((select count(*) from v3.planer) + (select count(*) from v3.prioriteringer)
  + (select count(*) from v3.maanedsplaner) + (select count(*) from v3.rutinesjekk) = 0,
  'spiller B ser ingen av A sine planer eller rutiner');
select test.ok(test.endrer($$update v3.vurderinger set niva = 1 where runde_id = '20000000-0000-0000-0000-0000000000a1'$$) = 0,
  'spiller B kan ikke endre A sine nivåer');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, niva)
  values ('20000000-0000-0000-0000-0000000000a1', 'B1', 1)$$, array['42501'], 'spiller B kan ikke skrive i A sin runde');
select test.feiler($$insert into v3.maanedsplaner (plan_id, maned) values ('30000000-0000-0000-0000-0000000000a1', 2)$$,
  array['42501'], 'spiller B kan ikke skrive i A sin plan');
select test.ok(test.endrer($$delete from v3.planer where id = '30000000-0000-0000-0000-0000000000a1'$$) = 0,
  'spiller B kan ikke slette A sin plan');
select test.ok(test.endrer($$update v3.planer set player_id = '10000000-0000-0000-0000-0000000000b1'
  where id = '30000000-0000-0000-0000-0000000000a1'$$) = 0, 'spiller B kan ikke ta over A sin plan');
select test.ok(test.endrer($$insert into v3.runder (id) values ('20000000-0000-0000-0000-0000000000b1')$$) = 1,
  'spiller B lager egen runde');

-- ---------------------------------------------------------------------------
-- Trener: leser alt, skriver bare kommentarer
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000c1';
set role authenticated;

select test.ok((select count(*) from v3.runder) = 2, 'trener ser alle runder på laget');
select test.ok((select count(*) from v3.vurderinger) = 2, 'trener ser vurderingene');
select test.ok((select count(*) from v3.prioriteringer) = 3, 'trener ser prioriteringene');
select test.ok((select count(*) from v3.omgivelser) = 1, 'trener ser F');
select test.ok(test.endrer($$update v3.vurderinger set niva = 5
  where runde_id = '20000000-0000-0000-0000-0000000000a1'$$) = 0, 'trener kan ikke endre nivå');
select test.ok((select niva from v3.vurderinger where runde_id = '20000000-0000-0000-0000-0000000000a1' and punkt_id = 'A1') = 4,
  'nivået står uendret etter trenerens forsøk');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, niva)
  values ('20000000-0000-0000-0000-0000000000b1', 'B1', 3)$$, array['42501'], 'trener kan ikke sette nivå for spiller');
select test.feiler($$insert into v3.runder (player_id) values ('10000000-0000-0000-0000-0000000000a1')$$,
  array['42501'], 'trener kan ikke lage runde');
select test.ok(test.endrer($$update v3.planer set resultatmal = 'Trenerens mål'$$) = 0, 'trener kan ikke endre planen');
select test.ok(test.endrer($$delete from v3.prioriteringer$$) = 0, 'trener kan ikke slette prioriteringer');
select test.ok(test.endrer($$insert into v3.trenerkommentarer (runde_id, tekst, player_id)
  values ('20000000-0000-0000-0000-0000000000a1', 'Oppdiktet kommentar', '10000000-0000-0000-0000-0000000000b1')$$) = 1,
  'trener kommenterer A sin runde');
select test.ok((select player_id from v3.trenerkommentarer) = '10000000-0000-0000-0000-0000000000a1',
  'kommentaren knyttes til riktig spiller selv om klienten sendte feil id');
select test.ok(test.endrer($$insert into v3.trenerkommentarer (plan_id, tekst)
  values ('30000000-0000-0000-0000-0000000000a1', 'Oppdiktet plan-kommentar')$$) = 1, 'trener kommenterer A sin plan');
select test.feiler($$insert into v3.trenerkommentarer (runde_id, plan_id, tekst)
  values ('20000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1', 'x')$$,
  array['23514'], 'kommentar må gjelde nøyaktig én ting');
select test.ok(test.endrer($$insert into v3.punkt_koblinger (punkt_id, type, ref) values ('C1', 'ovelse', 'test-ovelse')$$) = 1,
  'trener legger inn kobling til øvelse');

-- ---------------------------------------------------------------------------
-- Forelder til A: leser barnets, skriver ingenting, F bare når delt
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
set role authenticated;

select test.ok((select count(*) from v3.runder) = 1
  and (select player_id from v3.runder) = '10000000-0000-0000-0000-0000000000a1', 'forelder ser bare barnets runde');
select test.ok((select count(*) from v3.vurderinger) = 2, 'forelder leser barnets vurderinger');
select test.ok((select count(*) from v3.planer) = 1 and (select count(*) from v3.prioriteringer) = 3
  and (select count(*) from v3.maanedsplaner) = 1, 'forelder leser barnets planer');
select test.ok((select count(*) from v3.trenerkommentarer) = 2, 'forelder leser trenerens kommentarer');
select test.ok((select count(*) from v3.omgivelser) = 0, 'forelder ser ikke F når den ikke er delt');
select test.ok(test.endrer($$update v3.vurderinger set niva = 5$$) = 0, 'forelder kan ikke endre nivå');
select test.ok(test.endrer($$update v3.planer set resultatmal = 'Forelderens mål'$$) = 0, 'forelder kan ikke endre planen');
select test.ok(test.endrer($$delete from v3.runder$$) = 0, 'forelder kan ikke slette runder');
select test.feiler($$insert into v3.runder (player_id) values ('10000000-0000-0000-0000-0000000000a1')$$,
  array['42501'], 'forelder kan ikke lage runde for barnet');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, niva)
  values ('20000000-0000-0000-0000-0000000000a1', 'B1', 3)$$, array['42501'], 'forelder kan ikke skrive vurdering');
select test.feiler($$insert into v3.trenerkommentarer (runde_id, tekst)
  values ('20000000-0000-0000-0000-0000000000a1', 'x')$$, array['42501'], 'forelder kan ikke skrive kommentar');
select test.feiler($$insert into v3.omgivelser (runde_id, tekst) values ('20000000-0000-0000-0000-0000000000b1', 'x')$$,
  array['42501'], 'forelder kan ikke skrive F');

-- ---------------------------------------------------------------------------
-- Spiller A deler F, leser kommentarer, leverer runden (låses)
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
set role authenticated;

select test.ok((select count(*) from v3.trenerkommentarer) = 2, 'spiller A leser trenerens kommentarer');
select test.ok(test.endrer($$update v3.trenerkommentarer set tekst = 'Endret av spiller'$$) = 0,
  'spiller kan ikke endre trenerens kommentar');
select test.ok(test.endrer($$update v3.omgivelser set delt_med_forelder = true
  where runde_id = '20000000-0000-0000-0000-0000000000a1'$$) = 1, 'spiller deler F med forelder');
select test.ok(test.endrer($$update v3.runder set levert_at = now()
  where id = '20000000-0000-0000-0000-0000000000a1'$$) = 1, 'spiller leverer runden');
select test.ok(test.endrer($$update v3.vurderinger set niva = 1
  where runde_id = '20000000-0000-0000-0000-0000000000a1'$$) = 0, 'levert runde er låst for endring');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, niva)
  values ('20000000-0000-0000-0000-0000000000a1', 'B2', 3)$$, array['42501'], 'levert runde tar ikke nye vurderinger');
select test.ok(test.endrer($$delete from v3.runder where id = '20000000-0000-0000-0000-0000000000a1'$$) = 0,
  'levert runde kan ikke slettes');

reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000f1';
set role authenticated;
select test.ok((select count(*) from v3.omgivelser) = 1, 'forelder ser F når spilleren har delt');

reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000b1';
set role authenticated;
select test.ok((select count(*) from v3.trenerkommentarer) = 0, 'spiller B ser ikke kommentarer til A');
select test.ok((select count(*) from v3.omgivelser) = 0, 'spiller B ser ikke A sin delte F');

reset role;
