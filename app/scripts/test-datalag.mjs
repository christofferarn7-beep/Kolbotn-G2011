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

console.log(`\n${ok} tester ok${process.exitCode ? ', noen feilet' : ''}.`);
