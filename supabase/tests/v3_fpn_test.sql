-- Tester migrasjonen 20261211120000_v3_fpn.sql og strukturen i startinnholdet.
-- Bare oppdiktede testdata, bare lokal Postgres. Kjøres av kjor_lokalt.ps1 etter
-- v3_tilgang_test.sql og v3_justeringer_test.sql i samme database (bruker
-- testhjelperne og de oppdiktede personene derfra).
-- Sjekker ikke punkttekstene: de kommer fra en fil utenfor repoet.

\set QUIET on
reset role;

-- ---------------------------------------------------------------------------
-- Struktur (som postgres)
-- ---------------------------------------------------------------------------
select test.ok((select string_agg(id, ',' order by omrade, sort) from v3.punkter where omrade = 'A')
  = 'A1,A2,A3,A4,A5,A6,A7,A8,A9,A11,A12,A13,A15,A16,A17', 'fpn: A har id-ene fra skjemaet (uten A10 og A14)');
select test.ok((select string_agg(id, ',' order by sort) from v3.punkter where omrade = 'C')
  = 'C1,C2,C4,C6,C8,C10,C12,C14,C16,C17,C18,C19,C20', 'fpn: C har 13 id-er (høyre-id for sammenslåtte)');
select test.ok((select string_agg(id || '=' || fpn_ref, ',' order by sort) from v3.punkter where har_sider)
  = 'C2=C2/C3,C4=C4/C5,C6=C6/C7,C8=C8/C9,C10=C10/C11,C12=C12/C13,C14=C14/C15', 'fpn: sammenslåtte punkter viser begge FPN-numre');
select test.ok((select fpn_ref from v3.punkter where id = 'A1') = 'A1+A10'
  and (select fpn_ref from v3.punkter where id = 'D9') = 'A14', 'fpn: A1 = A1+A10 og D9 = A14');
select test.ok(not exists (select 1 from v3.punkter where omrade = 'E' and fpn_ref is distinct from id),
  'fpn: E1–E7 har FPN-nummer lik id');
select test.ok((select string_agg(id, ',') from v3.punkter where kilde = 'belastning') = 'E1',
  'fpn: bare E1 hentes fra belastningsloggen');
select test.ok(not exists (select 1 from v3.punkter where navn ~* 'todo' or fpn_ref ~* 'todo'),
  'fpn: ingen TODO-plassholdere igjen');
select test.ok((select count(*) from v3.punkt_koblinger where type = 'spillmodell' and ref = 'spillmodell') = 15
  and not exists (select 1 from v3.punkter p where p.omrade = 'B'
                  and not exists (select 1 from v3.punkt_koblinger k where k.punkt_id = p.id and k.type = 'spillmodell')),
  'fpn: alle 15 B-punktene peker til spillmodellen');

-- ---------------------------------------------------------------------------
-- Spiller A: E1 og F1–F6 kan ikke fylles ut som nivå/rutine
-- ---------------------------------------------------------------------------
reset role; set request.jwt.claim.sub = '00000000-0000-0000-0000-0000000000a1';
set role authenticated;

select test.ok((select count(*) from v3.punkter where omrade = 'F') = 6, 'fpn: spiller leser F-spørsmålene');
select test.feiler($$insert into v3.rutinesjekk (uke, punkt_id, dager) values ('2026-12-14', 'E1', 3)$$,
  array['P0001'], 'fpn: E1 fylles ikke ut i rutinesjekken');
select test.ok(test.endrer($$insert into v3.rutinesjekk (uke, punkt_id, dager) values ('2026-12-14', 'E5', 6)$$) = 1,
  'fpn: E5 kan rutinesjekkes');
select test.ok(test.endrer($$insert into v3.runder (id) values ('20000000-0000-0000-0000-0000000000a3')$$) = 1,
  'fpn: spiller A lager ny runde');
select test.feiler($$insert into v3.vurderinger (runde_id, punkt_id, niva)
  values ('20000000-0000-0000-0000-0000000000a3', 'F1', 3)$$, array['P0001'], 'fpn: F-spørsmål får ikke nivå');
select test.ok(test.endrer($$insert into v3.vurderinger (runde_id, punkt_id, niva, onsket_niva)
  values ('20000000-0000-0000-0000-0000000000a3', 'D9', 3, 4)$$) = 1, 'fpn: D9 (A14 i skjemaet) får nivå');
select test.feiler($$select v3.lever_runde('20000000-0000-0000-0000-0000000000a3', null, '[{"punkt_id":"F2"}]')$$,
  array['P0001'], 'fpn: F-spørsmål kan ikke prioriteres');

reset role;
