// Tester datalaget (src/data/supabase-kilde.js) mot en FALSK supabase-klient. Ingen nett, ingen database.
// Sjekker at riktige skjema, tabeller, kolonner og onConflict brukes.  Kjør: npm test
import assert from 'node:assert/strict';
import { lagKilde } from '../src/data/supabase-kilde.js';

const lag = {
  id: 'testlag', tidssone: 'Europe/Oslo',
  supabase: { skjema: 'v3', epostDomene: 'brukere.testlag.invalid' },
  sesong: { perioder: [{ navn: 'Vår 2027', fra: '2026-12-01', til: '2027-06-30' }] }
};

/** Falsk klient: hver spørring logges som { schema, tabell, ops: [[navn, ...args]] }.
 *  svar(kall) bestemmer { data, error } ut fra tabell og operasjoner. */
function falskKlient(svar) {
  const logg = [];
  const bygg = (schema, tabell) => {
    const kall = { schema, tabell, ops: [] };
    logg.push(kall);
    const q = {};
    for (const op of ['select', 'insert', 'update', 'upsert', 'delete', 'eq', 'is', 'not', 'in', 'gte', 'lte', 'order', 'limit', 'single']) {
      q[op] = (...args) => { kall.ops.push([op, ...args]); return q; };
    }
    q.then = (ok, nei) => Promise.resolve(svar(kall) || { data: null, error: null }).then(ok, nei);
    return q;
  };
  const rpc = (schema, navn, args) => {
    const kall = { schema, rpc: navn, args, ops: [] };
    logg.push(kall);
    return { then: (ok, nei) => Promise.resolve(svar(kall) || { data: null, error: null }).then(ok, nei) };
  };
  return {
    logg,
    schema: (s) => ({ from: (t) => bygg(s, t), rpc: (navn, args) => rpc(s, navn, args) }),
    from: (t) => bygg('(standard)', t),
    auth: { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: null } }), signOut: async () => {}, updateUser: async () => ({ error: null }) },
    functions: { invoke: async () => ({ data: null, error: new Error('ikke i test') }) }
  };
}

const har = (kall, op) => kall.ops.find((o) => o[0] === op);
const skriv = (logg) => logg.filter((k) => k.ops.some((o) => ['insert', 'update', 'upsert', 'delete'].includes(o[0])));

// Felles svar: litt skjema (A med C4 som har sider) og en levert runde.
function standard(kall, ekstra = {}) {
  const t = kall.tabell;
  if (ekstra[t]) { const s = ekstra[t](kall); if (s) return s; }
  if (t === 'omrader') return { data: [{ kode: 'A', navn: 'Mentalt', type: 'niva', sort: 1 }, { kode: 'C', navn: 'Teknikk', type: 'niva', sort: 3 }, { kode: 'E', navn: 'Rutiner', type: 'rutine', sort: 5 }] };
  if (t === 'punkter') return { data: [
    { id: 'A1', omrade: 'A', navn: 'TODO: bekreft tekst A1', forklaring: null, har_sider: false, sort: 1 },
    { id: 'C4', omrade: 'C', navn: 'Pasning', forklaring: null, har_sider: true, sort: 2 },
    { id: 'E1', omrade: 'E', navn: 'Søvn', forklaring: null, har_sider: false, sort: 3 }] };
  if (t === 'runder' && har(kall, 'not')) return { data: [{ id: 'r-levert', startet: '2026-08-01', levert_at: '2026-08-20T10:00:00Z' }] };
  return { data: [] };
}

let ok = 0;
async function test(navn, fn) {
  try { await fn(); ok++; console.log('  ok   ' + navn); }
  catch (e) { console.log('  FEIL ' + navn + '\n       ' + e.message); process.exitCode = 1; }
}

console.log('Datalaget mot falsk klient');

await test('egenevaluering: ingen runde ved åpning, ny runde (uten player_id) ved første svar', async () => {
  const sb = falskKlient((k) => (k.tabell === 'runder' && har(k, 'insert') ? { data: { id: 'r-ny' } } : standard(k)));
  const kilde = lagKilde(sb, lag);
  const u = await kilde.hentUtkast('p1');
  assert.equal(u.id, null, 'ingen åpen runde: id null');
  assert.equal(skriv(sb.logg).length, 0, 'å åpne siden skriver ingenting');
  // To raske første svar samtidig: én ny runde, begge svarene i den
  const [id1, id2] = await Promise.all([kilde.lagreSvar(null, 'A1', { na: 3, mal: 4 }), kilde.lagreSvar(null, 'C4', { hoyre: { na: 4, mal: 4 }, venstre: { na: 2, mal: 3 } })]);
  assert.equal(id1, 'r-ny'); assert.equal(id2, 'r-ny');
  assert.equal(sb.logg.filter((k) => k.tabell === 'runder' && har(k, 'insert')).length, 1, 'bare én runde');
  assert.ok(sb.logg.filter((k) => k.tabell === 'vurderinger' && har(k, 'upsert')).every((k) => har(k, 'upsert')[1].runde_id === 'r-ny'));
  // Med kjent id lages ingen ny runde
  assert.equal(await kilde.lagreSvar('r-ny', 'A1', { na: 4, mal: 4 }), 'r-ny');
  assert.equal(sb.logg.filter((k) => k.tabell === 'runder' && har(k, 'insert')).length, 1);
  const ins = sb.logg.find((k) => k.tabell === 'runder' && har(k, 'insert'));
  assert.equal(ins.schema, 'v3');
  assert.deepEqual(har(ins, 'insert')[1], {});
  assert.ok(sb.logg.every((k) => k.schema === 'v3' || k.schema === 'public'), 'alle kall går via .schema()');
  // Punktnavn med TODO vises som de er
  const omr = await lagKilde(sb, lag).hentOmrader();
  assert.equal(omr[0].punkter[0].navn, 'TODO: bekreft tekst A1');
  assert.deepEqual(omr.map((o) => o.kode), ['A', 'C'], 'E (rutine) er ikke et nivåområde');
});

await test('åpen runde finnes: ingen ny insert', async () => {
  const sb = falskKlient((k) => (k.tabell === 'runder' && har(k, 'is') && !har(k, 'update') ? { data: [{ id: 'r-apen', startet: '2026-12-01' }] } : standard(k)));
  const u = await lagKilde(sb, lag).hentUtkast('p1');
  assert.equal(u.id, 'r-apen');
  assert.equal(skriv(sb.logg).length, 0);
});

await test('lagre vurdering uten sider', async () => {
  const sb = falskKlient((k) => standard(k));
  await lagKilde(sb, lag).lagreSvar('r1', 'A1', { na: 3, mal: 4 });
  const [k] = skriv(sb.logg);
  assert.equal(k.schema, 'v3'); assert.equal(k.tabell, 'vurderinger');
  const [, rad, valg] = har(k, 'upsert');
  assert.deepEqual(rad, { runde_id: 'r1', punkt_id: 'A1', niva: 3, onsket_niva: 4 });
  assert.equal(valg.onConflict, 'runde_id,punkt_id');
});

await test('lagre vurdering med venstre', async () => {
  const sb = falskKlient((k) => standard(k));
  await lagKilde(sb, lag).lagreSvar('r1', 'C4', { hoyre: { na: 4, mal: 4 }, venstre: { na: 2, mal: 3 } });
  const [, rad] = har(skriv(sb.logg)[0], 'upsert');
  assert.deepEqual(rad, { runde_id: 'r1', punkt_id: 'C4', niva: 4, onsket_niva: 4, niva_venstre: 2, onsket_venstre: 3 });
});

const MANGLER_RPC = { data: null, error: { code: 'PGRST202', message: 'Could not find the function v3.lever_runde' } };
const MANGLER_KOL = { data: null, error: { code: '42703', message: 'column does not exist' } };
const MANGLER_KOL_SKRIV = { data: null, error: { code: 'PGRST204', message: "Could not find the 'side' column" } };
const MANGLER_TAB = { data: null, error: { code: 'PGRST205', message: "Could not find the table 'v3.x' in the schema cache" } };
const velger = (k, kol) => (har(k, 'select')?.[1] || '').split(',').includes(kol);

await test('levere: ett rpc-kall lever_runde med side per prioritering', async () => {
  const sb = falskKlient((k) => (k.rpc ? { data: 'plan1' } : standard(k)));
  await lagKilde(sb, lag).leverRunde('r1', { prioriteringer: ['C4:venstre', 'C4:hoyre', 'B4'], resultatmal: '' });
  const r = sb.logg.find((k) => k.rpc);
  assert.equal(r.schema, 'v3'); assert.equal(r.rpc, 'lever_runde');
  assert.deepEqual(r.args, { p_runde_id: 'r1', p_resultatmal: null, p_prioriteringer: [
    { plass: 1, punkt_id: 'C4', side: 'venstre', strategi: null },
    { plass: 2, punkt_id: 'C4', side: 'hoyre', strategi: null },
    { plass: 3, punkt_id: 'B4', side: null, strategi: null }] });
  assert.equal(skriv(sb.logg).length, 0, 'ingen andre skriv');
  await assert.rejects(lagKilde(sb, lag).leverRunde('r1', { prioriteringer: ['A1', 'B4', 'C4', 'D2'] }), /Maks 3/);
});

await test('levere: feil fra rpc (f.eks. allerede levert) vises, ingen tilbakefall', async () => {
  const sb = falskKlient((k) => (k.rpc ? { data: null, error: { code: 'P0001', message: 'Runden er allerede levert.' } } : standard(k)));
  await assert.rejects(lagKilde(sb, lag).leverRunde('r1', { prioriteringer: [] }), /allerede levert/);
  assert.equal(skriv(sb.logg).length, 0);
});

await test('levere uten rpc (PGRST202): tre steg som før', async () => {
  const sb = falskKlient((k) => (k.rpc ? MANGLER_RPC : k.tabell === 'planer' && har(k, 'insert') ? { data: { id: 'plan1' } } : standard(k)));
  await lagKilde(sb, lag).leverRunde('r1', { prioriteringer: ['C4:venstre', 'B4'], resultatmal: 'Mål' });
  const s = skriv(sb.logg);
  assert.deepEqual(s.map((k) => k.tabell), ['planer', 'prioriteringer', 'prioriteringer', 'runder'], 'rekkefølge');
  assert.deepEqual(har(s[0], 'insert')[1], { runde_id: 'r1', resultatmal: 'Mål' });
  const lever = s[3];
  assert.ok(typeof har(lever, 'update')[1].levert_at === 'string');
  assert.deepEqual(har(lever, 'eq'), ['eq', 'id', 'r1']);
  assert.deepEqual(har(lever, 'is'), ['is', 'levert_at', null]);
  assert.ok(!s.some((k) => JSON.stringify(k.ops).includes('player_id')), 'player_id sendes aldri');
});

await test('lagre 3 prioriteringer: plass 1–3 med side, upsert på (plan_id, plass), maks 3', async () => {
  const sb = falskKlient((k) => standard(k));
  const kilde = lagKilde(sb, lag);
  await kilde.lagrePrioriteringer('plan1', ['C4:venstre', 'C4:hoyre', 'B4']);
  const up = skriv(sb.logg).find((k) => har(k, 'upsert'));
  const [, rader, valg] = har(up, 'upsert');
  assert.equal(up.tabell, 'prioriteringer');
  assert.deepEqual(rader, [
    { plan_id: 'plan1', plass: 1, punkt_id: 'C4', side: 'venstre' },
    { plan_id: 'plan1', plass: 2, punkt_id: 'C4', side: 'hoyre' },
    { plan_id: 'plan1', plass: 3, punkt_id: 'B4', side: null }]);
  assert.equal(valg.onConflict, 'plan_id,plass');
  await assert.rejects(kilde.lagrePrioriteringer('plan1', ['A1', 'B4', 'C4', 'D2']), /Maks 3/);
});

await test('prioriteringer uten side-kolonne (PGRST204): høyre/venstre slås sammen som før', async () => {
  const sb = falskKlient((k) => (k.tabell === 'prioriteringer' && har(k, 'upsert') && 'side' in har(k, 'upsert')[1][0] ? MANGLER_KOL_SKRIV : standard(k)));
  await lagKilde(sb, lag).lagrePrioriteringer('plan1', ['C4:venstre', 'C4:hoyre', 'B4']);
  const ups = skriv(sb.logg).filter((k) => har(k, 'upsert'));
  assert.equal(ups.length, 2);
  assert.deepEqual(har(ups[1], 'upsert')[1], [{ plan_id: 'plan1', plass: 1, punkt_id: 'C4' }, { plan_id: 'plan1', plass: 2, punkt_id: 'B4' }]);
});

const medPlan = (ekstra = {}) => (k) => standard(k, {
  planer: () => ({ data: [{ id: 'plan1', runde_id: 'r-levert', fra: '2026-08-01', til: '2027-01-31', resultatmal: 'x', fokus_hverdag: 'Legge meg tidlig\nSpise etter økta', evaluering: null }] }),
  vurderinger: () => ({ data: [{ punkt_id: 'C4', niva: 4, onsket_niva: 5, niva_venstre: 2, onsket_venstre: 3 }] }),
  ...ekstra
});

await test('lese prioriteringer: side fra databasen', async () => {
  const sb = falskKlient(medPlan({ prioriteringer: (k) => ({ data: [{ plass: 1, punkt_id: 'C4', side: 'hoyre', strategi: 'Vegg' }] }) }));
  const [p] = await lagKilde(sb, lag).hentPrioriteringer('p1');
  assert.ok(velger(sb.logg.find((k) => k.tabell === 'prioriteringer'), 'side'));
  assert.equal(p.nokkel, 'C4:hoyre'); assert.equal(p.fra, 4); assert.equal(p.tiltak, 'Vegg');
});

await test('lese prioriteringer uten side-kolonne (42703): gammel select og svak fot', async () => {
  const sb = falskKlient(medPlan({ prioriteringer: (k) => (velger(k, 'side') ? MANGLER_KOL : { data: [{ plass: 1, punkt_id: 'C4', strategi: null }] }) }));
  const [p] = await lagKilde(sb, lag).hentPrioriteringer('p1');
  assert.equal(p.nokkel, 'C4:venstre'); assert.equal(p.fra, 2);
});

await test('avkrysning: leses for plan og månedsplaner, lagres med upsert uten player_id', async () => {
  const sb = falskKlient(medPlan({
    maanedsplaner: () => ({ data: [{ id: 'm2', maned: 2, hovedfokus: 'H', jobbe_med: 'j1\nj2', spesielle_aktiviteter: null, evaluering: null }] }),
    fokus_avkrysning: (k) => ({ data: har(k, 'in')?.[1] === 'plan_id'
      ? [{ plan_id: 'plan1', maanedsplan_id: null, punkt_id: null, tekst: 'Legge meg tidlig', gjort: true }]
      : [{ plan_id: null, maanedsplan_id: 'm2', punkt_id: null, tekst: 'j2', gjort: true }] })
  }));
  const kilde = lagKilde(sb, lag);
  const plan = await kilde.hentPlan('p1');
  assert.deepEqual(plan.fokus.map((f) => f.gjort), [true, false]);
  assert.deepEqual(plan.fokus[1].mal, { planId: 'plan1', tekst: 'Spise etter økta' });
  const m = await kilde.hentManeder('p1');
  assert.deepEqual(m[1].jobbeMed.map((j) => j.gjort), [false, true]);
  assert.equal(m[0].jobbeMed.length, 0);
  const les = sb.logg.filter((k) => k.tabell === 'fokus_avkrysning');
  assert.equal(har(les[0], 'select')[1], 'plan_id,maanedsplan_id,punkt_id,tekst,gjort');
  assert.deepEqual(har(les[1], 'in'), ['in', 'maanedsplan_id', ['m2']]);

  await kilde.lagreAvkrysning(m[1].jobbeMed[0].mal, true);
  const up = skriv(sb.logg).at(-1);
  assert.equal(up.schema, 'v3'); assert.equal(up.tabell, 'fokus_avkrysning');
  assert.deepEqual(har(up, 'upsert')[1], { plan_id: null, maanedsplan_id: 'm2', punkt_id: null, tekst: 'j1', gjort: true });
  assert.equal(har(up, 'upsert')[2].onConflict, 'plan_id,maanedsplan_id,punkt_id,tekst');
});

await test('avkrysning uten tabell (PGRST205): ingen bokser, lagring gir rolig feil', async () => {
  const sb = falskKlient(medPlan({ fokus_avkrysning: () => MANGLER_TAB }));
  const kilde = lagKilde(sb, lag);
  const plan = await kilde.hentPlan('p1');
  assert.deepEqual(plan.fokus.map((f) => f.gjort), [null, null]);
  await assert.rejects(kilde.lagreAvkrysning({ planId: 'plan1', tekst: 'x' }, true), /kan ikke lagres ennå/);
});

await test('trenernavn: skrevet_av_navn, og «Treneren» uten kolonnen (42703)', async () => {
  const rad = { tekst: 'Bra', created_at: '2026-12-01T10:00:00Z' };
  const sb = falskKlient((k) => standard(k, { trenerkommentarer: () => ({ data: [{ ...rad, skrevet_av_navn: 'Trener Test' }] }) }));
  assert.equal((await lagKilde(sb, lag).hentKommentar('p1', 'evaluering')).hvem, 'Trener Test');
  assert.ok(velger(sb.logg.find((k) => k.tabell === 'trenerkommentarer'), 'skrevet_av_navn'));
  const sb2 = falskKlient((k) => standard(k, { trenerkommentarer: (q) => (velger(q, 'skrevet_av_navn') ? MANGLER_KOL : { data: [rad] }) }));
  const k2 = await lagKilde(sb2, lag).hentKommentar('p1', 'evaluering');
  assert.equal(k2.hvem, 'Treneren'); assert.equal(k2.tekst, 'Bra');
});

await test('spillerprofil: nummer og fot i finnSpiller og hentLaget, lagring med upsert', async () => {
  const sb = falskKlient((k) => standard(k, {
    players: () => ({ data: [{ id: 'p1', full_name: 'Test Spiller', position: 'midtbane' }, { id: 'p2', full_name: 'Test To', position: 'spiss' }] }),
    spillerprofil: () => ({ data: [{ player_id: 'p1', draktnummer: 7, foretrukket_fot: 'venstre' }] })
  }));
  const kilde = lagKilde(sb, lag);
  const s = await kilde.finnSpiller('p1');
  assert.equal(s.nr, 7); assert.equal(s.fot, 'venstre');
  const laget = await kilde.hentLaget();
  assert.deepEqual(laget.map((x) => x.spiller.nr), [7, null]);
  const prof = sb.logg.filter((k) => k.tabell === 'spillerprofil');
  assert.equal(prof[0].schema, 'v3');
  assert.deepEqual(har(prof.at(-1), 'in'), ['in', 'player_id', ['p1', 'p2']]);
  await kilde.lagreSpillerprofil('p1', { draktnummer: 8 });
  const up = skriv(sb.logg).at(-1);
  assert.deepEqual(har(up, 'upsert').slice(1), [{ player_id: 'p1', draktnummer: 8 }, { onConflict: 'player_id' }]);
});

await test('spillerprofil uten tabell (PGRST205): nr og fot er null, ingen krasj', async () => {
  const sb = falskKlient((k) => standard(k, {
    players: () => ({ data: [{ id: 'p1', full_name: 'Test Spiller', position: 'midtbane' }] }),
    spillerprofil: () => MANGLER_TAB
  }));
  const s = await lagKilde(sb, lag).finnSpiller('p1');
  assert.equal(s.nr, null); assert.equal(s.fot, null); assert.equal(s.posisjon, 'Midtbane');
});

await test('månedsplan: upsert i maanedsplaner på (plan_id, maned)', async () => {
  const sb = falskKlient((k) => standard(k));
  await lagKilde(sb, lag).lagreManed('plan1', 2, { hovedfokus: 'Venstrefoten', jobbe_med: 'a\nb' });
  const [, rad, valg] = har(skriv(sb.logg)[0], 'upsert');
  assert.equal(skriv(sb.logg)[0].tabell, 'maanedsplaner');
  assert.deepEqual(rad, { plan_id: 'plan1', maned: 2, hovedfokus: 'Venstrefoten', jobbe_med: 'a\nb' });
  assert.equal(valg.onConflict, 'plan_id,maned');
});

await test('månedsplaner leses som 6 måneder fra planens start', async () => {
  const sb = falskKlient((k) => standard(k, {
    planer: () => ({ data: [{ id: 'plan1', runde_id: 'r-levert', fra: '2026-08-01', til: '2027-01-31', resultatmal: 'x', fokus_hverdag: 'a\nb', evaluering: null }] }),
    maanedsplaner: () => ({ data: [{ id: 'm2', maned: 2, hovedfokus: 'H', jobbe_med: 'j1\nj2', spesielle_aktiviteter: null, evaluering: null }] })
  }));
  const m = await lagKilde(sb, lag).hentManeder('p1');
  assert.equal(m.length, 6);
  assert.deepEqual(m.map((x) => x.kort), ['aug', 'sep', 'okt', 'nov', 'des', 'jan']);
  assert.equal(m[1].jobbeMed.length, 2);
});

await test('trenerkommentar: bare mål-id og tekst (player_id/skrevet_av settes av databasen)', async () => {
  const sb = falskKlient((k) => standard(k));
  const kilde = lagKilde(sb, lag);
  await kilde.lagreKommentar('p1', 'evaluering', 'Bra jobba');
  await kilde.lagreKommentar('p1', 'maned', 'Fin måned', 'm2');
  const ins = skriv(sb.logg).map((k) => [k.schema, k.tabell, har(k, 'insert')[1]]);
  assert.deepEqual(ins, [
    ['v3', 'trenerkommentarer', { runde_id: 'r-levert', tekst: 'Bra jobba' }],
    ['v3', 'trenerkommentarer', { maanedsplan_id: 'm2', tekst: 'Fin måned' }]
  ]);
});

await test('lese F som forelder: select fra omgivelser for siste leverte runde', async () => {
  const sb = falskKlient((k) => standard(k, { omgivelser: () => ({ data: [{ tekst: 'Mye lekser', delt_med_forelder: true }] }) }));
  const f = await lagKilde(sb, lag).hentOmgivelser('p1');
  assert.deepEqual(f, { tekst: 'Mye lekser', delt: true });
  const les = sb.logg.find((k) => k.tabell === 'omgivelser');
  assert.equal(les.schema, 'v3');
  assert.deepEqual(har(les, 'eq'), ['eq', 'runde_id', 'r-levert']);
  assert.equal(skriv(sb.logg).length, 0, 'ingen skriving');
  // Ikke delt: RLS gir ingen rad -> null
  const sb2 = falskKlient((k) => standard(k));
  assert.equal(await lagKilde(sb2, lag).hentOmgivelser('p1'), null);
});

await test('v3 ikke eksponert (PGRST106): rolig tom tilstand, ikke krasj', async () => {
  const sb = falskKlient((k) => (k.schema === 'v3' ? { data: null, error: { code: 'PGRST106', message: 'The schema must be one of the following: public' } } : { data: [] }));
  const kilde = lagKilde(sb, lag);
  assert.deepEqual(await kilde.hentKort('p1'), { na: null, forrige: null });
  assert.deepEqual(await kilde.hentPrioriteringer('p1'), []);
  assert.equal(await kilde.hentPlan('p1'), null);
  assert.deepEqual(await kilde.hentManeder('p1'), []);
  assert.ok((await kilde.hentOmrader()).length >= 4, 'reserve fra punkter.js');
  await assert.rejects(kilde.hentUtkast('p1'), /ikke slått på/);
});

await test('2.0-innlogging hentes inn første gang (samme adresse)', async () => {
  const lager = new Map([['kolbotn-g2011-okt', JSON.stringify({ access_token: 'a', refresh_token: 'rt-2.0', utloper: 0, bruker: 'u1' })]]);
  globalThis.localStorage = { getItem: (k) => lager.get(k) ?? null, removeItem: (k) => lager.delete(k) };
  let brukt = null;
  const sb = falskKlient((k) => standard(k));
  sb.auth.refreshSession = async ({ refresh_token }) => { brukt = refresh_token; return { data: { session: { access_token: 'ny' } }, error: null }; };
  const lagMed = { ...lag, supabase: { ...lag.supabase, forrigeOkt: 'kolbotn-g2011-okt' } };
  assert.equal(await lagKilde(sb, lagMed).innlogget(), true);
  assert.equal(brukt, 'rt-2.0');
  assert.equal(lager.has('kolbotn-g2011-okt'), false, 'gammel økt fjernet');
  // Utløpt 2.0-økt: ikke innlogget, og den gamle nøkkelen røres ikke.
  lager.set('kolbotn-g2011-okt', JSON.stringify({ refresh_token: 'gammel' }));
  sb.auth.refreshSession = async () => ({ data: { session: null }, error: { message: 'Invalid Refresh Token' } });
  assert.equal(await lagKilde(sb, lagMed).innlogget(), false);
  assert.equal(lager.has('kolbotn-g2011-okt'), true);
  // Lag uten forrigeOkt: ingen forsøk.
  sb.auth.refreshSession = async () => { throw new Error('skal ikke kalles'); };
  assert.equal(await lagKilde(sb, { ...lag, supabase: { ...lag.supabase, forrigeOkt: undefined } }).innlogget(), false);
  delete globalThis.localStorage;
});

// ---------- Lagdelen fra 2.0 (public-skjemaet, samme tabeller og rpc-er som 2.0) ----------
const fra = (sb, tabell, op) => sb.logg.filter((k) => k.tabell === tabell && (!op || har(k, op)));
const kun = (sb, tabell, op) => { const l = fra(sb, tabell, op); assert.equal(l.length, 1, `${tabell} ${op}: ${l.length} kall`); return l[0]; };

await test('FPN: nivåskala fra databasen, reserve er bare «Nivå n»', async () => {
  const sb = falskKlient((k) => (k.tabell === 'nivaskala' ? { data: [1, 2, 3, 4, 5].map((n) => ({ niva: n, navn: 'Tekst ' + n, forklaring: n === 3 ? 'Mer' : null })) } : standard(k)));
  const niv = await lagKilde(sb, lag).hentNivaer();
  assert.deepEqual(niv, ['Tekst 1', 'Tekst 2', 'Tekst 3. Mer', 'Tekst 4', 'Tekst 5']);
  assert.equal(kun(sb, 'nivaskala', 'select').schema, 'v3');
  const tom = await lagKilde(falskKlient(() => ({ data: [] })), lag).hentNivaer();
  assert.deepEqual(tom, ['Nivå 1', 'Nivå 2', 'Nivå 3', 'Nivå 4', 'Nivå 5']);
});

await test('FPN: reserven i punkter.js har ingen skjematekst', async () => {
  const { OMRADER, NIVAER, RUTINER, FRITT } = await import('../src/data/punkter.js');
  for (const o of OMRADER) for (const p of o.punkter) assert.equal(p.navn, 'Punkt ' + p.kode);
  assert.ok(OMRADER.every((o) => o.navn === 'Område ' + o.kode));
  assert.ok(NIVAER.every((n, i) => n === 'Nivå ' + (i + 1)));
  assert.ok(!RUTINER.some((p) => p.kode === 'E1'), 'E1 er ikke i rutinesjekken');
  assert.equal(FRITT.length, 6);
});

await test('FPN: E1 (kilde belastning) er ute av rutinene og E-snittet; F er fritt; B lenker til spillmodellen', async () => {
  const sb = falskKlient((k) => {
    if (k.tabell === 'omrader') return { data: [{ kode: 'B', navn: 'B', type: 'niva', sort: 2 }, { kode: 'E', navn: 'E', type: 'rutine', sort: 5 }, { kode: 'F', navn: 'F', type: 'fritt', sort: 6 }] };
    if (k.tabell === 'punkter') return { data: [
      { id: 'B1', omrade: 'B', navn: 'b1', forklaring: null, har_sider: false, kilde: 'spiller', sort: 1 },
      { id: 'E1', omrade: 'E', navn: 'e1', forklaring: null, har_sider: false, kilde: 'belastning', sort: 2 },
      { id: 'E2', omrade: 'E', navn: 'e2', forklaring: null, har_sider: false, kilde: 'spiller', sort: 3 },
      { id: 'F1', omrade: 'F', navn: 'f1', forklaring: 'hjelp', har_sider: false, kilde: 'spiller', sort: 4 }] };
    if (k.tabell === 'punkt_koblinger') return { data: [{ punkt_id: 'B1', type: 'spillmodell', ref: 'spillmodell', notat: 'Lagets spillmodell', sort: 1 }] };
    if (k.tabell === 'rutinesjekk') return { data: [{ uke: '2026-08-10', punkt_id: 'E1', dager: 7 }, { uke: '2026-08-10', punkt_id: 'E2', dager: 7 }] };
    return standard(k);
  });
  const kilde = lagKilde(sb, lag);
  assert.deepEqual((await kilde.hentRutiner()).map((p) => p.kode), ['E2']);
  assert.deepEqual((await kilde.hentFritt()).map((p) => [p.kode, p.sporsmal]), [['F1', 'hjelp']]);
  const omr = await kilde.hentOmrader();
  assert.deepEqual(omr.map((o) => o.kode), ['B'], 'E og F er ikke nivåområder');
  assert.deepEqual(omr[0].punkter[0].lenker, [{ type: 'spillmodell', ref: 'spillmodell', navn: 'Lagets spillmodell' }]);
  assert.ok(har(kun(sb, 'punkt_koblinger', 'select'), 'eq').includes('spillmodell'));
  const kort = await kilde.hentKort('p1');
  assert.equal(kort.na.verdier.E, 5, 'E1-raden telles ikke, E2 alle dager = 5');
  const { sideLenke } = await import('../src/data/punkter.js');
  assert.equal(sideLenke('spillmodell'), '#/trening/spillmodell');
});

await test('FPN: uten kilde-kolonnen (42703) brukes gammel spørring, E1 holdes likevel utenfor', async () => {
  const sb = falskKlient((k) => {
    if (k.tabell === 'punkter' && har(k, 'select')[1].includes('kilde')) return { data: null, error: { code: '42703', message: 'column punkter.kilde does not exist' } };
    return standard(k);
  });
  const r = await lagKilde(sb, lag).hentRutiner();
  assert.deepEqual(r.map((p) => p.kode), [], 'E1 i testskjemaet er belastning');
  assert.equal(fra(sb, 'punkter', 'select').length, 2);
});

const { lagLagKilde } = await import('../src/data/lag-kilde.js');
const lagSvar = (k) => (k.rpc === 'samtale_tider_status' ? { data: [{ id: 't1', samtale_id: 's1', ledig: true, min: false }] }
  : k.tabell === 'parent_links' && har(k, 'eq') ? { data: [{ player_id: 'p1', players: { id: 'p1', full_name: 'Test Spiller' } }] }
    : k.tabell === 'pages' ? { data: [{ slug: 'samtykke', title: 'S', body: 'x' }] } : { data: [] });

await test('lastLag spiller: public-tabellene, egne rader filtrert på player_id', async () => {
  const sb = falskKlient(lagSvar);
  const L = await lagLagKilde(sb, lag).lastLag({ id: 'u1', rolle: 'spiller', spiller: { id: 'p1' } });
  assert.ok(sb.logg.every((k) => k.schema === 'public'));
  for (const t of ['periods', 'events', 'pages', 'programs', 'inspiration', 'samtaler', 'samtale_svar', 'consents', 'heights', 'session_logs', 'goals', 'personal_entries']) assert.ok(fra(sb, t).length, t);
  for (const t of ['heights', 'session_logs', 'goals', 'personal_entries', 'consents']) assert.deepEqual(har(kun(sb, t), 'eq'), ['eq', 'player_id', 'p1'], t);
  assert.ok(sb.logg.some((k) => k.rpc === 'samtale_tider_status'));
  assert.equal(L.sider.samtykke.title, 'S');
  assert.equal(L.trener, undefined);
  assert.equal(fra(sb, 'invites').length, 0, 'spilleren leser ikke koder');
});

await test('lastLag forelder: barn via parent_links med players innebygd; trener: laget', async () => {
  const sb = falskKlient(lagSvar);
  const L = await lagLagKilde(sb, lag).lastLag({ id: 'f1', rolle: 'forelder', spiller: null });
  assert.deepEqual(L.barn, [{ id: 'p1', full_name: 'Test Spiller' }]);
  assert.deepEqual(har(kun(sb, 'parent_links'), 'eq'), ['eq', 'parent_id', 'f1']);
  const sb2 = falskKlient(lagSvar);
  const T = await lagLagKilde(sb2, lag).lastLag({ id: 't1', rolle: 'trener', spiller: null });
  for (const t of ['players', 'profiles', 'parent_links', 'consents', 'invites', 'vekstsoner', 'session_logs', 'goals', 'personal_entries', 'samtale_tider']) assert.ok(fra(sb2, t).length, t);
  assert.ok(T.trener && Array.isArray(T.trener.spillere));
});

await test('lastLag er hurtigbufret til noe lagres', async () => {
  const sb = falskKlient(lagSvar);
  const k = lagLagKilde(sb, lag);
  const meg = { id: 'u1', rolle: 'spiller', spiller: { id: 'p1' } };
  await k.lastLag(meg); const n = sb.logg.length;
  await k.lastLag(meg); assert.equal(sb.logg.length, n);
  await k.lagreLogg({ player_id: 'p1', event_id: 'e1', rpe: 5, minutes: 60 });
  await k.lastLag(meg); assert.ok(sb.logg.length > n + 1, 'leser på nytt etter skriv');
});

await test('skriv: høyde, logg, mål, kalender, økter, feed med bilde', async () => {
  const sb = falskKlient((k) => (har(k, 'update') && har(k, 'select') ? { data: [{ id: 'x' }] } : { data: [{ code: 'ABC' }] }));
  const k = lagLagKilde(sb, lag);
  await k.lagreHoyde('p1', '2026-12-01', 170.5);
  const h = kun(sb, 'heights', 'upsert');
  assert.deepEqual(har(h, 'upsert').slice(1), [{ player_id: 'p1', measured_on: '2026-12-01', height_cm: 170.5 }, { onConflict: 'player_id,measured_on' }]);
  await k.lagreLogg({ player_id: 'p1', event_id: 'e1', rpe: 6 });
  assert.deepEqual(har(kun(sb, 'session_logs', 'upsert'), 'upsert')[2], { onConflict: 'player_id,event_id' });
  await k.lagreMal(null, { goal: 'Mål', period_id: 'P1' });
  assert.deepEqual(har(kun(sb, 'goals', 'insert'), 'insert')[1], { goal: 'Mål', period_id: 'P1' });
  await k.lagreMal('g1', { goal: 'Ny' });
  assert.deepEqual(har(kun(sb, 'goals', 'update'), 'eq'), ['eq', 'id', 'g1']);
  await k.lagreOppforing(null, { category: 'skole', starts: '08:00' }, ['p1', 'p2']);
  assert.deepEqual(har(kun(sb, 'personal_entries', 'insert'), 'insert')[1].map((r) => r.player_id), ['p1', 'p2']);
  await k.lagreHendelse(null, [{ kind: 'trening' }, { kind: 'trening' }]);
  assert.equal(har(kun(sb, 'events', 'insert'), 'insert')[1].length, 2);
  await k.slettInspirasjon('i1', 'm1');
  assert.deepEqual(har(kun(sb, 'media', 'delete'), 'eq'), ['eq', 'id', 'm1']);
  assert.ok(sb.logg.every((x) => x.schema === 'public'));
});

await test('samtykke, samtale-rpc-er, koder og passord som i 2.0', async () => {
  const sb = falskKlient((k) => (k.tabell === 'invites' ? { data: [{ code: 'ABCD1234' }] } : { data: [{ id: 'x' }] }));
  let passord = null;
  sb.auth.updateUser = async (d) => { passord = d.password; return { error: null }; };
  const k = lagLagKilde(sb, lag);
  await k.giSamtykke('p1', 'f1', '2026-11', false);
  assert.deepEqual(har(kun(sb, 'consents', 'insert'), 'insert')[1], { player_id: 'p1', parent_id: 'f1', version: '2026-11' });
  await k.trekkSamtykke('p1', 'f1');
  const t = kun(sb, 'consents', 'update');
  assert.ok(har(t, 'is') && har(t, 'is')[1] === 'withdrawn_at');
  await k.bookSamtale('t1'); await k.bookSamtale('t2', 'p9'); await k.avbestillSamtale('s1'); await k.samtaleAnnen('s1', 'telefon', 'kveld');
  const rpc = sb.logg.filter((x) => x.rpc).map((x) => [x.rpc, x.args]);
  assert.deepEqual(rpc, [['book_samtaletid', { p_tid: 't1' }], ['book_samtaletid', { p_tid: 't2', p_spiller: 'p9' }],
    ['avbestill_samtaletid', { p_samtale: 's1' }], ['samtale_annen_losning', { p_samtale: 's1', p_valg: 'telefon', p_merknad: 'kveld' }]]);
  assert.equal((await k.nyKode({ purpose: 'ny_konto', role: 'spiller', player_id: 'p1' })).code, 'ABCD1234');
  await k.byttPassord('hemmelig1');
  assert.equal(passord, 'hemmelig1');
  sb.auth.updateUser = async () => ({ error: { code: 'weak_password' } });
  await assert.rejects(k.byttPassord('x'), /for svakt/);
});

// ---------- Oppsettet som når nettleseren (virtual:lag) ----------
await test('virtual:lag for kolbotn-g2011: forrigeOkt er med, ingen hemmelige felt', async () => {
  const { lagPlugin, lesLag } = await import('../lag-plugin.js');
  const kode = lagPlugin('kolbotn-g2011').load('\0virtual:lag');
  assert.match(kode, /^export default /);
  const ut = JSON.parse(kode.replace(/^export default /, '').replace(/;\s*$/, ''));
  const fil = lesLag('kolbotn-g2011');
  assert.equal(ut.supabase.forrigeOkt, fil.supabase.forrigeOkt, 'forrigeOkt sendes med (henter inn 2.0-innloggingen)');
  assert.ok(ut.supabase.forrigeOkt, 'kolbotn-g2011 har forrigeOkt');
  assert.deepEqual(Object.keys(ut.supabase).sort(), ['epostDomene', 'forrigeOkt', 'nokkel', 'skjema', 'url']);
  assert.match(ut.supabase.nokkel, /^sb_publishable_/);
  const tekst = JSON.stringify(ut);
  assert.ok(!/sb_secret|service_role|hemmelig|secret/i.test(tekst), 'ingen hemmelige nøkler');
  assert.equal(ut.csp, undefined, 'CSP brukes bare i bygget');
});

// ---------- Oppstart: hentMeg + lastLag, aldri «Laster» for alltid ----------
await test('oppstart: feil i hentMeg/lastLag gir { feil }, ikke unntak', async () => {
  const { lastOppstart } = await import('../src/oppstart.js');
  const { lagLagKilde } = await import('../src/data/lag-kilde.js');
  // Ikke innlogget lenger (getUser gir ingen bruker)
  const sb = falskKlient(() => ({ data: [] }));
  const data = { ...lagKilde(sb, lag), ...lagLagKilde(sb, lag) };
  const a = await lastOppstart(data);
  assert.match(a.feil.message, /logget ut/);
  // Bruker finnes, men ingen profil
  sb.auth.getUser = async () => ({ data: { user: { id: 'u1' } } });
  assert.match((await lastOppstart(data)).feil.message, /profilen/);
  // Nettfeil underveis
  const nett = await lastOppstart({ hentMeg: async () => ({ id: 'u1', rolle: 'trener' }), lastLag: async () => { throw new TypeError('Failed to fetch'); } });
  assert.match(nett.feil.message, /kontakt med serveren/);
  // Alt i orden, for hver rolle
  const sb2 = falskKlient((k) => (k.tabell === 'profiles' ? { data: [{ id: 'u1', username: 'x', full_name: 'X', role: 'trener', player_id: null }] } : { data: [] }));
  sb2.auth.getUser = async () => ({ data: { user: { id: 'u1' } } });
  const ok = await lastOppstart({ ...lagKilde(sb2, lag), ...lagLagKilde(sb2, lag) });
  assert.equal(ok.feil, undefined);
  assert.equal(ok.meg.rolle, 'trener');
  assert.ok(ok.L.trener);
});

await test('trening: 3D-demoer fra public.demos; ingen demoer gir demo = null', async () => {
  const sb = falskKlient((k) => (k.tabell === 'demos' ? { data: [{ id: 'vending', title: 'Vending' }, { id: 'mottak', title: 'Mottak' }] } : standard(k)));
  const t = await lagKilde(sb, lag).hentTrening('p1');
  assert.equal(t.demo.id, 'vending');
  assert.equal(t.demoer.length, 2);
  const d = kun(sb, 'demos', 'select');
  assert.equal(d.schema, 'public');
  assert.equal(har(d, 'select')[1], 'id,title');
  const tom = await lagKilde(falskKlient((k) => standard(k)), lag).hentTrening('p1');
  assert.equal(tom.demo, null);
});

await test('egenevaluering: F-feltet eller levering uten svar lager runden først', async () => {
  const sb = falskKlient((k) => (k.tabell === 'runder' && har(k, 'insert') ? { data: { id: 'r-f' } } : standard(k)));
  const kilde = lagKilde(sb, lag);
  assert.equal(await kilde.lagreOmgivelser(null, 'Tekst', false), 'r-f');
  assert.equal(har(sb.logg.find((k) => k.tabell === 'omgivelser'), 'upsert')[1].runde_id, 'r-f');
  const sb2 = falskKlient((k) => (k.tabell === 'runder' && har(k, 'insert') ? { data: { id: 'r-l' } } : standard(k)));
  await lagKilde(sb2, lag).leverRunde(null, { prioriteringer: ['A1'], resultatmal: '' });
  const lever = sb2.logg.find((k) => k.rpc === 'lever_runde');
  assert.equal(lever.args.p_runde_id, 'r-l');
});

// ---------- «Se appen som spiller» (treneren): ingen skriving ----------
await test('se som spiller: alt som skriver stoppes, lesing virker, ingen skriv mot databasen', async () => {
  const { lagSomData, megSom, ikkeMuligTekst } = await import('../src/data/som.js');
  const { lagLagKilde } = await import('../src/data/lag-kilde.js');
  const sb = falskKlient((k) => {
    if (k.tabell === 'players') return { data: [{ id: 'p1', full_name: 'Ola Testesen', position: 'midtbane' }] };
    return standard(k);
  });
  const kilde = { ...lagKilde(sb, lag), ...lagLagKilde(sb, lag) };
  const som = lagSomData(kilde);
  const t = { profiler: [{ id: 'u-ola', username: 'ola', full_name: 'Ola Testesen', role: 'spiller', player_id: 'p1' }, { id: 'u-mor', username: 'mor', full_name: 'Mor Testesen', role: 'forelder', player_id: null }] };
  const meg = await megSom(som.data, t, { rolle: 'spiller', spiller: 'p1' });
  assert.equal(meg.rolle, 'spiller'); assert.equal(meg.id, 'u-ola'); assert.equal(meg.spiller.id, 'p1');
  const mor = await megSom(som.data, t, { rolle: 'forelder', spiller: 'p1', forelder: 'u-mor' });
  assert.equal(mor.rolle, 'forelder'); assert.equal(mor.id, 'u-mor');
  som.start({ rolle: 'spiller', navn: meg.navn });
  // Det sidene leser for spilleren
  await som.data.lastLag(meg);
  await som.data.hentUtkast('p1'); await som.data.hentKort('p1'); await som.data.hentPlan('p1'); await som.data.hentManeder('p1');
  await som.data.hentTrening('p1'); await som.data.hentPrioriteringer('p1'); await som.data.hentOmgivelser('p1');
  await som.data.lastLag(mor);
  // Alt som skriver, med ekte-lignende argumenter
  const skrivere = Object.keys(kilde).filter((n) => !/^(hent|last|finn|innlogget$|glemLag$|loggUt$)/.test(n));
  assert.ok(skrivere.length >= 30, 'fant skrivefunksjonene (' + skrivere.length + ')');
  for (const n of ['lagreSvar', 'leverRunde', 'lagreOmgivelser', 'lagreLogg', 'lagreHoyde', 'bookSamtale', 'lagreAvkrysning', 'delInspirasjon', 'giSamtykke', 'nyKode', 'byttPassord']) assert.ok(skrivere.includes(n), n);
  for (const n of skrivere) await assert.rejects(som.data[n]('p1', 'A1', { na: 3 }), { message: ikkeMuligTekst('spiller') }, n);
  assert.deepEqual(skriv(sb.logg), [], 'ingen insert/update/upsert/delete');
  assert.deepEqual(sb.logg.filter((k) => k.rpc && k.rpc !== 'samtale_tider_status'), [], 'ingen rpc som skriver');
  assert.equal(ikkeMuligTekst('forelder'), 'Ikke mulig når du ser som forelder.');
  // Avsluttet: skriving virker igjen
  som.slutt();
  await som.data.lagreSvar('r1', 'A1', { na: 3, mal: 4 });
  assert.equal(skriv(sb.logg).length, 1);
});

console.log(`\n${ok} tester ok${process.exitCode ? ', noen feilet' : ''}.`);
