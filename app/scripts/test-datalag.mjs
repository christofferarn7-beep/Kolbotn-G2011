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
  return {
    logg,
    schema: (s) => ({ from: (t) => bygg(s, t) }),
    from: (t) => bygg('(standard)', t),
    auth: { getSession: async () => ({ data: { session: null } }), getUser: async () => ({ data: { user: null } }), signOut: async () => {} },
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

await test('åpne runde: insert i v3.runder uten player_id', async () => {
  const sb = falskKlient((k) => (k.tabell === 'runder' && har(k, 'insert') ? { data: { id: 'r-ny', startet: '2026-12-11' } } : standard(k)));
  const u = await lagKilde(sb, lag).hentUtkast('p1');
  assert.equal(u.id, 'r-ny');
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

await test('levere: plan, prioriteringer, så levert_at på egen åpen runde', async () => {
  const sb = falskKlient((k) => (k.tabell === 'planer' && har(k, 'insert') ? { data: { id: 'plan1' } } : standard(k)));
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

await test('lagre 3 prioriteringer: plass 1–3, upsert på (plan_id, plass), maks 3', async () => {
  const sb = falskKlient((k) => standard(k));
  const kilde = lagKilde(sb, lag);
  await kilde.lagrePrioriteringer('plan1', ['C4:venstre', 'C4:hoyre', 'B4', 'D2']); // C4 to ganger = ett punkt
  const up = skriv(sb.logg).find((k) => har(k, 'upsert'));
  const [, rader, valg] = har(up, 'upsert');
  assert.equal(up.tabell, 'prioriteringer');
  assert.deepEqual(rader, [{ plan_id: 'plan1', plass: 1, punkt_id: 'C4' }, { plan_id: 'plan1', plass: 2, punkt_id: 'B4' }, { plan_id: 'plan1', plass: 3, punkt_id: 'D2' }]);
  assert.equal(valg.onConflict, 'plan_id,plass');
  await assert.rejects(kilde.lagrePrioriteringer('plan1', ['A1', 'B4', 'C4', 'D2']), /Maks 3/);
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

console.log(`\n${ok} tester ok${process.exitCode ? ', noen feilet' : ''}.`);
