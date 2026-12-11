// Demo av lagdelen fra 2.0 (økter, logg, høyde, mål, kalender, feed, samtaler, koder). Oppdiktet, ingen ekte navn.
// Datoene regnes fra i dag, så demoen alltid ser levende ut. Endringer lagres i localStorage på denne enheten.
import lag from 'virtual:lag';
import { osloTidspunkt, idagStr, mandagFor } from '../lag/hjelp.js';

const NOKKEL = 'lagappen-demo-lag-' + lag.id;
const DAG = 864e5;
const dato = (n) => new Date(Date.now() + n * DAG).toISOString().slice(0, 10);
const ts = (n, tid) => osloTidspunkt(dato(n), tid).toISOString();
const id = (p) => p + Math.random().toString(36).slice(2, 9);

function start() {
  const mandag = mandagFor(new Date()).toISOString().slice(0, 10);
  const plussDager = (d, n) => new Date(Date.parse(d) + n * DAG).toISOString().slice(0, 10);
  const okt = (n, kind, title, extra = {}) => ({ id: 'e' + (n + 50), kind, title, starts_at: ts(n, '17:30'), ends_at: ts(n, '19:00'), meet_at: ts(n, '17:15'),
    location: lag.sted || 'Hjemmebane', theme: null, why: null, details: null, opponent: null, period_id: 'P2', status: 'bekreftet', ...extra });
  return {
    perioder: [
      { id: 'P1', title: 'P1 – Grunnlag', start_date: plussDager(mandag, -70), end_date: plussDager(mandag, -15), focus: 'Førsteberøring og orientering' },
      { id: 'P2', title: 'P2 – Spill i rom', start_date: plussDager(mandag, -14), end_date: plussDager(mandag, 41), focus: 'Spille på tredjemann' },
      { id: 'P3', title: 'P3 – Kampform', start_date: plussDager(mandag, 42), end_date: plussDager(mandag, 110), focus: 'Omstilling' }
    ],
    hendelser: [
      okt(-6, 'trening', 'Fellestrening', { theme: 'Vendinger', details: 'Oppvarming 15 min\nØvelse 03 – rondo\nSpill 7 mot 7' }),
      okt(-3, 'trening', 'Fellestrening', { theme: 'Avslutninger' }),
      okt(-1, 'trening', 'Fellestrening', { theme: 'Spill på tredjemann', why: 'Vi taper ballen for raskt i midten.' }),
      okt(1, 'trening', 'Fellestrening', { theme: 'Pasning med svak fot' }),
      okt(3, 'fysisk', 'Fysisk trening'),
      okt(5, 'kamp', 'Treningskamp mot Testby', { opponent: 'Testby', starts_at: ts(5, '11:00'), ends_at: ts(5, '12:30'), meet_at: ts(5, '10:00'), location: 'Borte' }),
      okt(8, 'trening', 'Fellestrening', { status: 'avlyst', why: 'Stengt bane' }),
      okt(10, 'trening', 'Fellestrening')
    ],
    sider: {
      samtykke: { slug: 'samtykke', title: 'Samtykke', body: 'Vi lagrer **belastning**, **høyde** og **mål** for å tilpasse treningen. Bare spilleren og trenerne ser dette.\n\nDu kan trekke samtykket når som helst.' },
      utviklingsplan: { slug: 'utviklingsplan', title: 'Utviklingsplan', body: '## Slik jobber vi\nVi deler året i perioder med ett fokus hver.\n\n- Mye ball\n- Lite kø\n- Alle spiller like mye' },
      spillmodell: { slug: 'spillmodell', title: 'Spillmodell', body: '## Grunnformasjon\nVi spiller 4-3-3 med en sentral midtbane som snur spillet.\n\n## Med ball\nBred og dyp. Spill på tredjemann.\n\nhttps://youtu.be/demoVideo02\n\n## Uten ball\nPress samlet, vinn ballen høyt.\n\n## Felles språk\nVend, Hjem, Tid, Press\n\n## Tekniske standarder\n- Første touch bort fra press\n- Se over skulderen før mottak' },
      'sesong-bilder': { slug: 'sesong-bilder', title: 'Sesongen', body: JSON.stringify({ kapitler: [{ tittel: 'Høstcupen', tekst: 'Høydepunkter fra cupen. (Plassholder i demoen.)', elementer: [{ lenke: 'https://www.youtube.com/watch?v=demoVideo04', tittel: 'Målene fra finalen' }] }] }) },
      treningsbank: { slug: 'treningsbank', title: 'Treningsbank', body: '## Øvelse 01 – Pasning i firkant\n**Type:** Teknikk\n**Bane:** 10 x 10 m\n**Video:** https://www.youtube.com/watch?v=demoVideo03\nFire spillere slår pasninger rundt firkanten.\n\n- To touch\n- Bytt retning hvert minutt\n\n## Øvelse 03 – Rondo 4 mot 1\n**Type:** Spill\n**Bane:** 12 x 12 m\n**Video:** https://www.tiktok.com/@eksempel/video/7000000000000000002\nHold ballen i laget. Den som mister ballen går inn i midten.' }
    },
    programmer: [
      { id: 'pr1', category: 'ball', title: 'Venstrefot-programmet', minutes: 12, summary: 'Vegg og ball, tre runder.', purpose: 'Tørre å bruke svak fot i kamp.', body: '## Oppvarming\n- 2 min triksing\n\n## Vegg\n- 50 pasninger med venstre\n- 20 mottak med utsiden\n\n[3D: vending-utside | Se vendingen i 3D]', sort: 1 },
      { id: 'pr2', category: 'sprint', title: 'Sprintprogram 1', minutes: 20, summary: '10–30 meter.', purpose: 'Raskere de første stegene.', body: '- 4 x 10 m\n- 3 x 20 m\n- 2 x 30 m\n\nFull hvile mellom.', sort: 2 },
      { id: 'pr3', category: 'styrke', title: 'Kjernestyrke', minutes: 15, summary: 'Uten utstyr.', purpose: 'Stå bedre i duellene.', body: '- Planke 3 x 30 sek\n- Sideplanke 2 x 20 sek\n- Utfall 3 x 10', sort: 3 }
    ],
    inspirasjon: [
      { id: 'i1', url: 'https://www.youtube.com/watch?v=demoVideo01', title: 'Scanning før mottak', note: 'Se hvor ofte han ser seg rundt før ballen kommer. (Plassholder i demoen.)', image_id: null, route: null, created_at: ts(-2, '20:00') },
      { id: 'i3', url: 'https://www.tiktok.com/@eksempel/video/7000000000000000001', title: 'Vending på ett touch', note: 'Kort klipp til egentreningen. (Plassholder i demoen.)', image_id: null, route: null, created_at: ts(-3, '19:00') },
      { id: 'i2', url: null, title: 'Husk leggskinn lørdag', note: 'Oppmøte 10.00 ved klubbhuset.', image_id: 'demo-bilde', route: 'kalender', created_at: ts(-1, '18:00') }
    ],
    samtaler: [{ id: 'sa1', title: 'Spillersamtaler høst', details: '15 minutter med treneren om målene dine.', location: 'Klubbhuset', apen: true, created_at: ts(-5, '12:00') }],
    samtaleTider: [0, 1, 2, 3].map((i) => { const st = ts(6, '18:' + String(i * 15).padStart(2, '0')); return { id: 'st' + i, samtale_id: 'sa1', starts_at: st, ends_at: new Date(Date.parse(st) + 15 * 6e4).toISOString(), player_id: i === 1 ? 's9' : null }; }),
    samtaleSvar: [],
    samtykker: [{ player_id: 's7', parent_id: 'f1', version: '2026-11', accepted_at: ts(-30, '12:00'), withdrawn_at: null }],
    hoyder: [
      { id: 'h1', measured_on: dato(-40), height_cm: 166.5, created_at: ts(-40, '12:00') },
      { id: 'h2', measured_on: dato(-10), height_cm: 168.0, created_at: ts(-10, '12:00') }
    ],
    logger: [{ id: 'l1', player_id: 's7', event_id: 'e44', rpe: 6, minutes: 90, pain: 'nei', pain_where: null, good_1: 'Turte å bruke venstre', good_2: 'Mange skulderblikk', good_3: 'Snakket bakover', improve: 'Første touch', created_at: ts(-6, '20:00') }],
    mal: [{ id: 'g1', player_id: 's7', period_id: 'P2', goal: 'Slå 10 pasninger med venstre i hver kamp', how: '50 pasninger mot vegg etter trening', status: 'aktiv', reflection: null, coach_comment: 'Bra mål. Tell gjerne i kampene.', created_at: ts(-12, '12:00') }],
    kalender: [
      { id: 'k1', player_id: 's7', category: 'skole', title: 'Skole', weekdays: [1, 2, 3, 4, 5], on_date: null, starts: '08:30', ends: '14:30', note: null, created_by: 's7-profil' },
      { id: 'k2', player_id: 's7', category: 'sovn', title: 'Legge meg', weekdays: [1, 2, 3, 4, 7], on_date: null, starts: '22:15', ends: null, note: null, created_by: 's7-profil' }
    ],
    koder: [{ code: 'ABCDE12345', purpose: 'ny_konto', role: 'forelder', full_name: 'Forelder Eksempel', player_id: 's9', user_id: null, created_at: ts(-2, '12:00'), expires_at: ts(12, '12:00'), used_at: null }],
    soner: [
      { player_id: 's7', full_name: 'Ola Testesen', sone: 'grønn', hoyde_cm: 166.5, sist_malt: new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10), vekst_siste_mnd: 0.4, snitt_per_mnd_3: 0.4, maling_forfalt: true },
      { player_id: 's14', full_name: 'Emil Prøvesen', sone: 'gul', hoyde_cm: 171.0, sist_malt: new Date(Date.now() - 9 * 864e5).toISOString().slice(0, 10), vekst_siste_mnd: 1.0, snitt_per_mnd_3: 0.6, maling_forfalt: false },
      { player_id: 's9', full_name: 'Sander Eksempel', sone: 'mangler', hoyde_cm: null, sist_malt: null, vekst_siste_mnd: null, snitt_per_mnd_3: null, maling_forfalt: true }
    ]
  };
}

let D;
try { D = JSON.parse(localStorage.getItem(NOKKEL)) || start(); } catch { D = start(); }
const lagre = () => { try { localStorage.setItem(NOKKEL, JSON.stringify(D)); } catch { /* privat modus */ } };
const vent = () => new Promise((r) => setTimeout(r, 120));
export function nullstillLag() { D = start(); lagre(); }

const SPILLERE = [['s7', 'Ola Testesen', 'midtbane'], ['s14', 'Emil Prøvesen', 'back'], ['s9', 'Sander Eksempel', 'spiss'], ['s1', 'Jonas Demo', 'keeper']]
  .map(([i, n, p]) => ({ id: i, full_name: n, position: p, active: true }));

export async function lastLag(meg) {
  const L = { perioder: D.perioder, hendelser: D.hendelser, sider: D.sider, programmer: D.programmer, inspirasjon: D.inspirasjon,
    samtaler: D.samtaler, samtaleSvar: D.samtaleSvar, samtaleFeil: false,
    samtaleTider: D.samtaleTider.map((t) => ({ id: t.id, samtale_id: t.samtale_id, starts_at: t.starts_at, ends_at: t.ends_at, ledig: !t.player_id, min: t.player_id === 's7' })) };
  if (meg.rolle === 'spiller') Object.assign(L, { samtykker: D.samtykker, hoyder: D.hoyder, logger: D.logger, mal: D.mal, kalender: D.kalender });
  if (meg.rolle === 'forelder') Object.assign(L, { barn: [SPILLERE[0]], samtykker: D.samtykker });
  if (meg.rolle === 'trener') {
    L.trener = {
      spillere: SPILLERE,
      profiler: [
        { id: 's7-profil', username: 'ola.t', full_name: 'Ola Testesen', role: 'spiller', player_id: 's7' },
        { id: 'f1', username: 'forelder.t', full_name: 'Forelder Testesen', role: 'forelder', player_id: null },
        { id: 't1', username: 'kari.trener', full_name: 'Kari Trener', role: 'trener', player_id: null }
      ],
      lenker: [{ parent_id: 'f1', player_id: 's7' }],
      samtykker: D.samtykker, koder: D.koder, soner: D.soner,
      logger: D.logger.concat([{ id: 'l2', player_id: 's14', event_id: 'e49', rpe: 8, minutes: 90, pain: 'litt', pain_where: 'Kne', good_1: 'Løp mye', good_2: 'Vant dueller', good_3: 'God innsats', improve: 'Pasninger', created_at: ts(-1, '20:30') }]),
      mal: D.mal, kalender: D.kalender, samtaleTider: D.samtaleTider
    };
  }
  return L;
}
export const glemLag = () => {};

const erstatt = (liste, felt, verdi, rad) => liste.filter((x) => x[felt] !== verdi).concat([rad]);

export async function lagreHoyde(spillerId, d, cm) { await vent(); D.hoyder = erstatt(D.hoyder, 'measured_on', d, { id: id('h'), measured_on: d, height_cm: cm, created_at: new Date().toISOString() }).sort((a, b) => b.measured_on.localeCompare(a.measured_on)); lagre(); }
export async function slettHoyde(hid) { await vent(); D.hoyder = D.hoyder.filter((h) => h.id !== hid); lagre(); }
export async function lagreLogg(k) { await vent(); D.logger = erstatt(D.logger, 'event_id', k.event_id, { id: id('l'), created_at: new Date().toISOString(), ...k }); lagre(); }
export async function slettLogg(lid) { await vent(); D.logger = D.logger.filter((l) => l.id !== lid); lagre(); }
export async function lagreMal(mid, k) {
  await vent();
  if (mid) D.mal = D.mal.map((m) => (m.id === mid ? { ...m, ...k } : m));
  else D.mal = D.mal.concat([{ id: id('g'), player_id: k.player_id || 's7', status: 'aktiv', reflection: null, coach_comment: null, created_at: new Date().toISOString(), ...k }]);
  lagre();
}
export async function slettMal(mid) { await vent(); D.mal = D.mal.filter((m) => m.id !== mid); lagre(); }
export async function kommenterMal(mid, tekst) { await vent(); D.mal = D.mal.map((m) => (m.id === mid ? { ...m, coach_comment: tekst } : m)); lagre(); }
export async function lagreOppforing(oid, k, spillere) {
  await vent();
  if (oid) D.kalender = D.kalender.map((o) => (o.id === oid ? { ...o, ...k } : o));
  else D.kalender = D.kalender.concat((spillere || ['s7']).map((p) => ({ id: id('k'), player_id: p, created_by: spillere ? 't1' : 's7-profil', ...k })));
  lagre();
}
export async function slettOppforing(oid) { await vent(); D.kalender = D.kalender.filter((o) => o.id !== oid); lagre(); }
export async function lagreHendelse(hid, rader) {
  await vent();
  if (hid) D.hendelser = D.hendelser.map((h) => (h.id === hid ? { ...h, ...rader[0] } : h));
  else D.hendelser = D.hendelser.concat(rader.map((r) => ({ id: id('e'), ...r })));
  D.hendelser.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  lagre();
}
export async function slettHendelse(hid) { await vent(); D.hendelser = D.hendelser.filter((h) => h.id !== hid); lagre(); }
export async function delInspirasjon(k) { await vent(); D.inspirasjon = [{ id: id('i'), image_id: null, route: null, created_at: new Date().toISOString(), ...k }].concat(D.inspirasjon); lagre(); }
export async function slettInspirasjon(iid) { await vent(); D.inspirasjon = D.inspirasjon.filter((i) => i.id !== iid); lagre(); }
export const hentBilde = async () => null; // demo: plassholder i stedet for kryptert bilde
export async function giSamtykke(spillerId, forelderId, versjon) { await vent(); D.samtykker = [{ player_id: spillerId, parent_id: forelderId, version: versjon, accepted_at: new Date().toISOString(), withdrawn_at: null }]; lagre(); }
export async function trekkSamtykke() { await vent(); D.samtykker = D.samtykker.map((c) => ({ ...c, withdrawn_at: c.withdrawn_at || new Date().toISOString() })); lagre(); }
export async function bookSamtale(tid, spiller) {
  await vent();
  const t = D.samtaleTider.find((x) => x.id === tid);
  if (!t || t.player_id) throw new Error('Tiden er tatt. Velg en annen.');
  D.samtaleTider = D.samtaleTider.map((x) => (x.samtale_id === t.samtale_id && x.player_id === (spiller || 's7') ? { ...x, player_id: null } : x.id === tid ? { ...x, player_id: spiller || 's7' } : x));
  D.samtaleSvar = D.samtaleSvar.filter((s) => s.player_id !== (spiller || 's7'));
  lagre();
}
export async function avbestillSamtale(samtale) { await vent(); D.samtaleTider = D.samtaleTider.map((x) => (x.samtale_id === samtale && x.player_id === 's7' ? { ...x, player_id: null } : x)); lagre(); }
export async function samtaleAnnen(samtale, valg, merknad) {
  await avbestillSamtale(samtale);
  D.samtaleSvar = D.samtaleSvar.filter((s) => !(s.samtale_id === samtale && s.player_id === 's7')).concat([{ samtale_id: samtale, player_id: 's7', valg, merknad, created_at: new Date().toISOString() }]);
  lagre();
}
export async function settSamtaleApen(sid, apen) { await vent(); D.samtaler = D.samtaler.map((s) => (s.id === sid ? { ...s, apen } : s)); lagre(); }
export async function frigjorSamtaletid(tid) { await vent(); D.samtaleTider = D.samtaleTider.map((x) => (x.id === tid ? { ...x, player_id: null } : x)); lagre(); }
export async function fjernSamtaleSvar(samtale, spiller) { await vent(); D.samtaleSvar = D.samtaleSvar.filter((s) => !(s.samtale_id === samtale && s.player_id === spiller)); lagre(); }
export async function nyKode(k) {
  await vent();
  const rad = { code: Math.random().toString(36).slice(2, 12).toUpperCase().padEnd(10, 'X'), created_at: new Date().toISOString(), expires_at: new Date(Date.now() + 14 * DAG).toISOString(), used_at: null, full_name: null, player_id: null, user_id: null, role: null, ...k };
  D.koder = [rad].concat(D.koder); lagre();
  return rad;
}
export async function slettKode(kode) { await vent(); D.koder = D.koder.filter((k) => k.code !== kode); lagre(); }
export async function byttPassord() { await vent(); }
export async function hentDemo(did) { return { id: did, title: 'Vending med utsiden', spec: null }; }
