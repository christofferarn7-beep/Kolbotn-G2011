// Demo-kilden: oppdiktede data, ingen nett. Endringer lagres i localStorage på denne enheten.
// Ingen ekte navn eller bilder.
import lag from 'virtual:lag';
import { allePunkter } from './punkter.js';
import { DEMO_SKJEMA, DEMO_NIVAER } from './demo-punkter.js';
import { idagStr } from '../util.js';
import { nullstillLag } from './demo-lag.js';

export * from './demo-lag.js';

const NOKKEL = 'lagappen-demo-' + lag.id;
const OMRADER = DEMO_SKJEMA.omrader;
const PUNKTER = allePunkter(OMRADER);

const SPILLERE = [
  { id: 's7', navn: 'Ola Testesen', nr: 7, posisjon: 'Sentral midtbane', fot: 'hoyre', bilde: null },
  { id: 's14', navn: 'Emil Prøvesen', nr: 14, posisjon: 'Back', fot: 'venstre', bilde: null },
  { id: 's9', navn: 'Sander Eksempel', nr: 9, posisjon: 'Spiss', fot: 'hoyre', bilde: null },
  { id: 's1', navn: 'Jonas Demo', nr: 1, posisjon: 'Keeper', fot: 'hoyre', bilde: null }
];

// Deterministiske nivåer så demoen ser lik ut hver gang.
function lagSvar(frø, justering = 0) {
  const svar = {};
  PUNKTER.forEach((pk, i) => {
    const v = 2 + ((i * 7 + frø) % 3) + justering;
    const na = Math.max(1, Math.min(5, v));
    svar[pk.kode] = pk.sider
      ? { hoyre: { na, mal: Math.min(5, na + 1) }, venstre: { na: Math.max(1, na - 1), mal: na } }
      : { na, mal: Math.min(5, na + 1) };
  });
  return svar;
}

function start() {
  const forrige = lagSvar(3, -1);
  const na = lagSvar(3, 0);
  na.B4 = { na: 3, mal: 4 }; forrige.B4 = { na: 2, mal: 3 };
  na.C4 = { hoyre: { na: 4, mal: 4 }, venstre: { na: 2, mal: 3 } };
  na.D2 = { na: 3, mal: 4 };
  return {
    rolle: 'spiller',
    runder: [
      { id: 'r1', navn: 'Vår 2026', levert: '2026-01-14', svar: forrige, rutiner: 0.58 },
      { id: 'r2', navn: 'Høst 2026', levert: '2026-08-20', svar: na, rutiner: 0.76 }
    ],
    utkast: null,
    prioriteringer: ['C4:venstre', 'B4', 'D2'],
    resultatmal: 'Spille fast på midten i laget og tørre å slå pasninger med venstre i kamp.',
    kommentarer: {
      evaluering: { tekst: 'Godt valg med venstrefoten. Ta 50 pasninger med venstre etter hver økt, så ser vi på det sammen i mars.', hvem: 'Kari, trener', dato: '2026-08-22' },
      plan: { tekst: 'Bra plan. Resultatmålet er konkret, og prioriteringene passer med det.', hvem: 'Kari, trener', dato: '2026-08-22' }
    },
    fokus: [
      { tekst: 'Legge meg før 22.30 dagen før trening', gjort: true },
      { tekst: 'Spise et ordentlig måltid etter økta', gjort: true },
      { tekst: 'Venstrefoten i friminuttet', gjort: false }
    ]
  };
}

let S;
try { S = JSON.parse(localStorage.getItem(NOKKEL)) || start(); } catch { S = start(); }
const lagre = () => { try { localStorage.setItem(NOKKEL, JSON.stringify(S)); } catch { /* privat modus */ } };

const ventLitt = () => new Promise((r) => setTimeout(r, 120)); // så «Lagrer…» rekker å vises
const punkt = (kode) => PUNKTER.find((x) => x.kode === kode);

/** Snitt per område (A–D) og rutine-andel (E, 0–1 gjort om til 0–5). */
function verdier(runde) {
  const v = {};
  for (const o of OMRADER) {
    const tall = o.punkter.flatMap((pk) => {
      const s = runde.svar[pk.kode];
      if (!s) return [];
      return pk.sider ? [s.hoyre?.na, s.venstre?.na].filter(Boolean) : s.na ? [s.na] : [];
    });
    v[o.kode] = tall.length ? tall.reduce((a, b) => a + b, 0) / tall.length : 0;
  }
  v.E = (runde.rutiner || 0) * 5;
  return v;
}

function prioritet(nokkel) {
  const [kode, side] = nokkel.split(':');
  const pk = punkt(kode);
  const s = S.runder.at(-1)?.svar[kode];
  const verdi = side ? s?.[side] : s;
  const tiltak = { C4: '50 pasninger med venstre mot vegg etter hver økt.', B4: 'To blikk over skulderen før hver pasning i smålagsspill.', D2: 'Sprintprogram 1 to ganger i uka.' };
  return {
    kode, nokkel, side: side || null,
    navn: pk.navn + (side ? ', ' + side : ''),
    fra: verdi?.na ?? null, til: verdi?.mal ?? null,
    tiltak: tiltak[kode] || ''
  };
}

// ---------- Innlogging (demo: alltid innlogget) ----------
export const innlogget = async () => true;
export const loggInn = async () => {};
export const forsteGang = async () => {};
export const nyttPassord = async () => ({});
export const loggUt = async () => {};

export function settDemoRolle(rolle) { S.rolle = rolle; lagre(); }
export function nullstillDemo() { S = start(); lagre(); nullstillLag(); }

export async function hentMeg() {
  if (S.rolle === 'trener') return { id: 't1', brukernavn: 'kari.trener', rolle: 'trener', navn: 'Kari Trener', spiller: null };
  if (S.rolle === 'forelder') return { id: 'f1', brukernavn: 'forelder.t', rolle: 'forelder', navn: 'Forelder Testesen', spiller: SPILLERE[0] };
  return { id: 's7-profil', brukernavn: 'ola.t', rolle: 'spiller', navn: SPILLERE[0].navn, spiller: SPILLERE[0] };
}

export const hentOmrader = async () => OMRADER;
export const hentNivaer = async () => DEMO_NIVAER;
export const hentFritt = async () => DEMO_SKJEMA.fritt;
export const hentRutiner = async () => DEMO_SKJEMA.rutiner;

export async function hentKort(spillerId) {
  if (spillerId !== 's7') return { na: null, forrige: null }; // de andre demospillerne har ikke levert
  const [forrige, na] = [S.runder.at(-2), S.runder.at(-1)];
  const r = (x) => x && { id: x.id, navn: x.navn, levert: x.levert, verdier: verdier(x) };
  return { na: r(na), forrige: r(forrige) };
}

export async function hentPrioriteringer(spillerId) {
  if (spillerId !== 's7') return [];
  return S.prioriteringer.map(prioritet);
}

export const hentKommentar = async (spillerId, hva) => (spillerId === 's7' ? S.kommentarer[hva] || null : null);
export async function lagreKommentar(spillerId, hva, tekst) {
  await ventLitt();
  S.kommentarer[hva] = { tekst, hvem: 'Kari, trener', dato: idagStr() };
  lagre();
}

// Som i ekte modus: runden lages først ved første lagring, ikke når siden åpnes (id null = ingen runde ennå).
const nyttUtkast = () => ({ id: 'u' + Date.now(), navn: 'Vår 2027', svar: {}, prioriteringer: [...S.prioriteringer], resultatmal: S.resultatmal });
function sikreUtkast(utkastId) {
  if (!S.utkast) { S.utkast = nyttUtkast(); lagre(); }
  else if (utkastId && S.utkast.id !== utkastId) throw new Error('Fant ikke runden.');
  return S.utkast;
}

export async function hentUtkast() {
  const u = S.utkast || { ...nyttUtkast(), id: null };
  return { ...u, svar: { ...u.svar }, forrigeSvar: S.runder.at(-1)?.svar || {} };
}

export async function lagreSvar(utkastId, kode, svar) {
  await ventLitt();
  const u = sikreUtkast(utkastId);
  u.svar[kode] = svar;
  lagre();
  return u.id;
}

export async function leverRunde(utkastId, { prioriteringer, resultatmal }) {
  await ventLitt();
  sikreUtkast(utkastId);
  if (prioriteringer.length > 3) throw new Error('Maks 3 prioriteringer.');
  const forrige = S.runder.at(-1);
  S.runder.push({ id: 'r' + Date.now(), navn: S.utkast.navn, levert: idagStr(), svar: { ...forrige.svar, ...S.utkast.svar }, rutiner: forrige.rutiner });
  S.prioriteringer = prioriteringer;
  S.resultatmal = resultatmal;
  S.utkast = null;
  lagre();
}

export async function hentPlan(spillerId) {
  if (spillerId !== 's7') return null;
  return {
    periode: 'August 2026 til januar 2027',
    resultatmal: S.resultatmal,
    prioriteringer: S.prioriteringer.map(prioritet),
    fokus: S.fokus.map((f) => ({ ...f, mal: { planId: 'plan-demo', tekst: f.tekst } })),
    evalueringApner: '2027-01-31',
    evaluering: null
  };
}

export async function hentManeder() {
  const jobbe = [
    { tekst: '50 pasninger med venstre etter økta', kode: 'C4', under: 'Venstrefot-programmet, 12 min', gjort: true },
    { tekst: 'Skulderblikk i smålagsspill', kode: 'B4', under: 'Se demoen «Orientering»', gjort: true },
    { tekst: 'Sprintprogram 1, to ganger', kode: 'D2', under: '20 min, før lagtreningen', gjort: false }
  ];
  const ak = S.avkrysning || {};
  jobbe.forEach((j) => { j.mal = { maanedsplanId: 'm5', tekst: j.tekst }; if (j.tekst in ak) j.gjort = ak[j.tekst]; });
  const m = (nr, kort, navn, status, extra = {}) => ({ nr, kort, navn, status, hovedfokus: '', jobbeMed: [], aktiviteter: [], evaluering: null, ...extra });
  return [
    m(1, 'aug', 'August', 'ferdig', { evaluering: 'Kom i gang med programmet, men glemte venstrefoten i kamp.' }),
    m(2, 'sep', 'September', 'ferdig', { evaluering: 'Bedre. Brukte venstre i to kamper.' }),
    m(3, 'okt', 'Oktober', 'ferdig', { evaluering: 'Høstferie, mindre egentrening enn planlagt.' }),
    m(4, 'nov', 'November', 'ferdig', { evaluering: 'Kom i gang med venstrefoten, men glemte det i kamp. Desember: mer av det samme, også i kamp.' }),
    m(5, 'des', 'Desember', 'na', {
      hovedfokus: 'Venstrefoten i alle pasninger på trening, også når det går fort.',
      jobbeMed: jobbe,
      aktiviteter: [{ dato: '13. des', tekst: 'Treningskamp borte, oppmøte 10.00' }, { dato: '20. des', tekst: 'Juleferie, egentrening etter plan' }]
    }),
    m(6, 'jan', 'Januar', 'kommer')
  ];
}

export async function lagrePrioriteringer(planId, liste) {
  await ventLitt();
  if (liste.length > 3) throw new Error('Maks 3 prioriteringer.');
  S.prioriteringer = liste; lagre();
}

export const hentOmgivelser = async (spillerId) => (spillerId === 's7' ? S.omgivelser || null : null);
export async function lagreOmgivelser(rundeId, tekst, delt) {
  await ventLitt();
  const u = sikreUtkast(rundeId);
  S.omgivelser = { tekst, delt: !!delt }; lagre();
  return u.id;
}

export async function lagreAvkrysning(mal, gjort) {
  await ventLitt();
  if (mal.planId) S.fokus = S.fokus.map((f) => (f.tekst === mal.tekst ? { ...f, gjort } : f));
  else S.avkrysning = { ...S.avkrysning, [mal.tekst]: gjort };
  lagre();
}
export const lagreSpillerprofil = async () => { await ventLitt(); };

// Demoen viser faste måneder; lagring er bare en pause så skjemaet oppfører seg likt.
export const lagreManed = async () => { await ventLitt(); };

export const hentForslag = async () => [{ tittel: 'Vendinger med venstre', under: '3D-demo og øvelse, 8 min' }];

export async function hentIDag() {
  return {
    ikkeLogget: { tittel: 'Økta i går er ikke logget' },
    neste: { type: 'Trening i kveld', tid: '17.30–19.00', sted: lag.sted, info: 'Oppmøte 17.15, ta med vannflaske' },
    ukefokus: { kode: 'C4', tekst: 'Venstrefoten i alle pasninger på trening, også når det går fort.', lenke: 'Egentrening: venstrefot-programmet, 12 min' },
    beskjed: { tekst: 'Lørdag: treningskamp borte. Buss fra klubbhuset 09.15, husk leggskinn.', hvem: 'Kari, trener', dato: 'i går' },
    kommer: [{ tittel: 'Treningskamp, lørdag 11.00', under: 'Borte, oppmøte 10.00' }],
    lagstatus: { logget: 11, av: 16, varsler: ['2 spillere har meldt smerter', '1 spiller i rask vekst'] }
  };
}

export async function hentKalender(fra) {
  const d = (n) => { const x = new Date(fra + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  return [
    { id: 'k1', dato: d(0), tid: '16.00', tittel: 'Egentrening, sprint', under: 'Min kalender', type: 'egen' },
    { id: 'k2', dato: d(1), tid: '17.30', tittel: 'Trening', under: lag.sted, type: 'trening' },
    { id: 'k3', dato: d(3), tid: '17.30', tittel: 'Trening', under: 'Stengt bane', type: 'trening', avlyst: true },
    { id: 'k4', dato: d(3), tid: '18.00', tittel: 'Venstrefot, 12 min', under: 'Min kalender', type: 'egen' },
    { id: 'k5', dato: d(5), tid: '11.00', tittel: 'Treningskamp, borte', under: 'Oppmøte 10.00', type: 'kamp' }
  ];
}

export async function hentTrening() {
  return {
    demo: { id: 'vending-utside', tittel: 'Vending med utsiden', tekst: 'Ta imot på skrå, vend med utsiden av venstre, spill videre. 40 sek med stemme.' },
    tilPrioriteringer: [
      { kode: 'C4', tittel: 'Venstrefot-programmet', under: '12 min, vegg og ball, 3 demoer' },
      { kode: 'B4', tittel: 'Orientering før mottak', under: 'Spillmodellen, prinsipp 2', lenke: '#/trening/spillmodell' },
      { kode: 'D2', tittel: 'Sprintprogram 1', under: '20 min, 10–30 meter' }
    ]
  };
}

export async function hentMegData() {
  return {
    belastning: [['man', 30], ['tir', 90], ['ons', 0], ['tor', 25], ['fre', 0], ['lør', 120], ['søn', 0]].map(([dag, min]) => ({ dag, min })),
    hoyde: { cm: 168.5, dato: '3. desember', endring: '1,5 cm siste 3 måneder' },
    samtykke: S.rolle === 'forelder'
      ? { status: 'venter', tekst: 'Barnet har sagt ja. Venter på deg.' }
      : { status: 'venter', tekst: 'Du har sagt ja. Venter på forelder.' }
  };
}

export async function hentLaget() {
  return Promise.all(SPILLERE.map(async (s) => ({ spiller: s, prioriteringer: await hentPrioriteringer(s.id) })));
}

export const finnSpiller = async (id) => SPILLERE.find((s) => s.id === id) || null;
