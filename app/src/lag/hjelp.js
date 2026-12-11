// Hjelpefunksjoner og konstanter flyttet fra 2.0 (app.js) så 3.0 regner, formaterer og leser tekst likt.
// Rene funksjoner: ingen tilstand, ingen DOM. Endres de, må 2.0-oppførselen fortsatt stemme.
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';

const TZ = 'Europe/Oslo';
const DAGER = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const DAG_KORT = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const MND_KORT = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
const BRUKERNAVN_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const DAG_MS = 86400000;
const TID_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

const ROLLE_NAVN = { spiller: 'Spiller', forelder: 'Forelder', trener: 'Trener' };
const POSISJON_NAVN = { keeper: 'Keeper', back: 'Back', stopper: 'Stopper', midtbane: 'Midtbane', kant: 'Kant', spiss: 'Spiss' };
const SONE = {
  'rød': { klasse: 'sone-rod', navn: 'Rød', tiltak: 'Vurder å ta bort én økt, gjerne en hard ekstraøkt. Kort ned spilldelen og reduser hopp når totalbelastningen tilsier det. Ta som utgangspunkt ut den planlagte sprintbolken.' },
  'gul': { klasse: 'sone-gul', navn: 'Gul', tiltak: 'Kort ned spilldelen på én til to økter. Reduser sprintdrag og hopp, fra to hoppserier til én. Bruk rolig teknikk eller tilpasset styrke i stedet for deler av spillet.' },
  'grønn': { klasse: 'sone-gronn', navn: 'Grønn', tiltak: 'Følg lagets opplegg. Tilpass ved smerter eller høy totalbelastning, for eksempel mye trening på skolen.' },
  'mangler': { klasse: 'sone-mangler', navn: 'Mangler', tiltak: 'Trenger minst to målinger før sonen kan regnes ut.' }
};
const SONE_REKKEFOLGE = { 'rød': 0, 'gul': 1, 'mangler': 2, 'grønn': 3 };
const SPESIELLE_SEKSJONER = ['grunnformasjon', 'felles språk', 'tekniske standarder'];

/* Logg etter økt og utviklingsmål */
const LOGG_TYPER = ['trening', 'fysisk', 'kamp', 'cup'];
const LOGG_DAGER = 7;
const SMERTE_NAVN = { nei: 'Nei', litt: 'Litt', mye: 'Mye' };
const MAL_STATUS = {
  aktiv: { navn: 'Aktiv', klasse: '' },
  'nådd': { navn: 'Nådd', klasse: 'sone-gronn' },
  delvis: { navn: 'Delvis', klasse: 'sone-gul' },
  ikke_nådd: { navn: 'Ikke nådd', klasse: 'sone-mangler' }
};
const BRA_EKSEMPEL = ['F.eks. vant mange andreballer', 'F.eks. turte å bruke venstre', 'F.eks. snakket mye bakover'];

/* Min kalender */
const KAL_KATEGORI = {
  skole: { navn: 'Skole', klasse: 'kat-skole' },
  kroppsoving: { navn: 'Kroppsøving', klasse: 'kat-belastning' },
  trening: { navn: 'Annen trening', klasse: 'kat-belastning' },
  kamp: { navn: 'Kamp', klasse: 'kat-belastning' },
  mat: { navn: 'Måltid', klasse: 'kat-mat' },
  sovn: { navn: 'Søvn', klasse: 'kat-sovn' },
  annet: { navn: 'Annet', klasse: 'kat-annet' }
};
const BELASTNING_KAT = ['kroppsoving', 'trening', 'kamp'];
const UKEDAG_LANG = ['Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag', 'Søndag'];
const UKEDAG_KORT = ['Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør', 'Søn'];

/* Egentrening */
const PROGRAM_GRUPPER = [['ball', 'Med ball'], ['sprint', 'Sprint'], ['styrke', 'Styrke'], ['annet', 'Annet']];

/* 3D-demoer: en linje «[3D: id | Knappetekst]» i en programtekst blir en knapp. Innholdet ligger i
 * tabellen demos, motoren (demo3d.js) lastes først når noen åpner en demo. */
const DEMO_MOTOR = 'demo3d.js?v=e70520086b';
const DEMO_RE = /^\[3D:\s*([a-z0-9-]{2,60})\s*(?:\|\s*(.+?))?\]$/;

/* Lagets kalender: typer og status slik databasen tillater dem, og det en ny økt starter med. */
const HENDELSE_TYPE = { trening: 'Trening', kamp: 'Kamp', cup: 'Cup', fysisk: 'Fysisk', 'møte': 'Møte', fri: 'Fri', annet: 'Annet' };
const HENDELSE_STATUS = { bekreftet: 'Bekreftet', planlagt: 'Planlagt', avlyst: 'Avlyst' };
const STANDARD_TITTEL = { trening: 'Fellestrening', kamp: 'Kamp', cup: 'Cup', fysisk: 'Fysisk trening', 'møte': 'Møte', fri: 'Fri', annet: 'Aktivitet' };
const NY_OKT = { oppmote: '16:30', start: '16:45', slutt: '18:00', sted: '' };
const MAKS_UKER = 26;
const DATO_RE = /^\d{4}-\d{2}-\d{2}$/;

function mdInline(tekst) {
  return tekst
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*(?!\s)(.+?)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
}

/* Enkel markdown: ## og ### overskrifter, lister med - og avsnitt. Teksten escapes først. */
function md(tekst) {
  const linjer = esc(tekst || '').split('\n');
  let html = '';
  let iListe = false;
  let avsnitt = [];
  const skrivAvsnitt = () => {
    if (avsnitt.length) {
      html += '<p>' + mdInline(avsnitt.join(' ')) + '</p>';
      avsnitt = [];
    }
  };
  const lukkListe = () => {
    if (iListe) {
      html += '</ul>';
      iListe = false;
    }
  };
  /* Enkle tabeller: | a | b |, første rad er overskrift, skillelinjen med --- hoppes over. */
  let tabell = [];
  const skrivTabell = () => {
    if (!tabell.length) return;
    const [hode, ...rader] = tabell;
    html += '<div class="tabell"><table><thead><tr>' + hode.map((c) => '<th>' + mdInline(c) + '</th>').join('') + '</tr></thead>'
      + (rader.length ? '<tbody>' + rader.map((r) => '<tr>' + r.map((c) => '<td>' + mdInline(c) + '</td>').join('') + '</tr>').join('') + '</tbody>' : '')
      + '</table></div>';
    tabell = [];
  };
  for (const linje of linjer) {
    const t = linje.trim();
    if (t.length > 1 && t.startsWith('|') && t.endsWith('|')) {
      skrivAvsnitt();
      lukkListe();
      const celler = t.slice(1, -1).split('|').map((c) => c.trim());
      if (!celler.every((c) => /^:?-{3,}:?$/.test(c))) tabell.push(celler);
      continue;
    }
    skrivTabell();
    if (!t) {
      skrivAvsnitt();
      lukkListe();
      continue;
    }
    let m = t.match(DEMO_RE);
    if (m) {
      skrivAvsnitt();
      lukkListe();
      html += demoKnapp(m[1], m[2]);
      continue;
    }
    m = t.match(/^(#{2,3})\s+(.*)$/);
    if (m) {
      skrivAvsnitt();
      lukkListe();
      const tag = m[1].length === 2 ? 'h2' : 'h3';
      html += '<' + tag + '>' + mdInline(m[2]) + '</' + tag + '>';
      continue;
    }
    m = t.match(/^[-*]\s+(.*)$/);
    if (m) {
      skrivAvsnitt();
      if (!iListe) {
        html += '<ul>';
        iListe = true;
      }
      html += '<li>' + mdInline(m[1]) + '</li>';
      continue;
    }
    lukkListe();
    avsnitt.push(t);
  }
  skrivTabell();
  skrivAvsnitt();
  lukkListe();
  return html;
}

/* Knapp som åpner en 3D-demo. Teksten er allerede escapet av md(). */
function demoKnapp(id, tekst) {
  return '<button type="button" class="demo-knapp" data-handling="demo3d" data-id="' + esc(id) + '">'
    + '<span class="demo-ikon">' + ikon('spill') + '</span>'
    + '<span class="demo-tekst">' + mdInline(tekst || 'Se øvelsen i 3D') + '</span>'
    + '<span class="demo-merke">' + (id === 'fargerop' ? 'Lyd' : '3D') + '</span></button>';
}

/* Deler en markdown-tekst i seksjoner etter ## overskrifter. */
function seksjoner(tekst) {
  const deler = [];
  let naa = { tittel: '', linjer: [] };
  for (const linje of String(tekst || '').split('\n')) {
    const m = linje.match(/^##\s+(.*)$/);
    if (m) {
      deler.push(naa);
      naa = { tittel: m[1].trim(), linjer: [] };
    } else {
      naa.linjer.push(linje);
    }
  }
  deler.push(naa);
  return deler
    .map((d) => ({ tittel: d.tittel, tekst: d.linjer.join('\n').trim() }))
    .filter((d) => d.tittel || d.tekst);
}

function listepunkter(tekst) {
  return String(tekst || '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[-*]\s+/.test(l))
    .map((l) => l.replace(/^[-*]\s+/, ''));
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function stor(tekst) {
  return tekst ? tekst.charAt(0).toUpperCase() + tekst.slice(1) : tekst;
}

const OSLO_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

function osloDeler(dato) {
  const p = {};
  for (const del of OSLO_FMT.formatToParts(dato)) p[del.type] = del.value;
  return { aar: Number(p.year), mnd: Number(p.month), dag: Number(p.day), time: p.hour, min: p.minute };
}

function osloDatoStr(dato) {
  const o = osloDeler(dato);
  return o.aar + '-' + pad(o.mnd) + '-' + pad(o.dag);
}

function idagStr() {
  return osloDatoStr(new Date());
}

function datoFraStr(s) {
  return new Date(String(s).slice(0, 10) + 'T00:00:00Z');
}

/* Mandag (som UTC-midnatt) i uka et tidspunkt hører til, regnet i norsk tid. */
function mandagFor(dato) {
  const o = osloDeler(dato);
  const u = new Date(Date.UTC(o.aar, o.mnd - 1, o.dag));
  const dagNr = u.getUTCDay() || 7;
  u.setUTCDate(u.getUTCDate() - (dagNr - 1));
  return u;
}

function isoUke(u) {
  const d = new Date(Date.UTC(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()));
  const dagNr = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dagNr);
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - start) / DAG_MS + 1) / 7);
}

function ukeTekst(mandag) {
  const son = new Date(mandag.getTime() + 6 * DAG_MS);
  const a = mandag.getUTCDate();
  const am = mandag.getUTCMonth();
  const b = son.getUTCDate();
  const bm = son.getUTCMonth();
  return am === bm ? a + '.–' + b + '. ' + MND[am] : a + '. ' + MND[am] + '–' + b + '. ' + MND[bm];
}

function dagInfo(tidspunkt) {
  const o = osloDeler(new Date(tidspunkt));
  const ukedag = new Date(Date.UTC(o.aar, o.mnd - 1, o.dag)).getUTCDay();
  return {
    kort: DAG_KORT[ukedag],
    dato: pad(o.dag) + '.' + pad(o.mnd),
    lang: stor(DAGER[ukedag]) + ' ' + o.dag + '. ' + MND[o.mnd - 1]
  };
}

function klokke(tidspunkt) {
  const o = osloDeler(new Date(tidspunkt));
  return o.time + '.' + o.min;
}

function tidTekst(h) {
  return h.ends_at ? klokke(h.starts_at) + '–' + klokke(h.ends_at) : klokke(h.starts_at);
}

/* Dato og klokkeslett i norsk tid («2026-11-24», «16:45») til et tidspunkt, med sommer- og vintertid. */
function osloTidspunkt(datoStr, tid) {
  const [aar, mnd, dag] = datoStr.split('-').map(Number);
  const [time, min] = tid.split(':').map(Number);
  const onsket = Date.UTC(aar, mnd - 1, dag, time, min);
  let tidspunkt = onsket;
  for (let i = 0; i < 2; i++) {
    const o = osloDeler(new Date(tidspunkt));
    tidspunkt += onsket - Date.UTC(o.aar, o.mnd - 1, o.dag, Number(o.time), Number(o.min));
  }
  return new Date(tidspunkt);
}

/* Samme ukedag hver uke fra og med én dato til og med en annen. Stopper like over taket. */
function ukentligeDatoer(fra, til) {
  const datoer = [];
  for (let d = datoFraStr(fra); datoer.length <= MAKS_UKER; d = new Date(d.getTime() + 7 * DAG_MS)) {
    const s = d.toISOString().slice(0, 10);
    if (s > til) break;
    datoer.push(s);
  }
  return datoer;
}

/* Klokkeslett fra et skjema som «16:45», tomt som null. Ugyldig gir feilmeldingen. */
function tidVerdi(verdi, feilmelding) {
  const t = String(verdi == null ? '' : verdi).trim();
  if (!t) return null;
  if (!TID_RE.test(t)) throw new Error(feilmelding);
  return t.slice(0, 5);
}

function inputTid(tidspunkt) {
  return tidspunkt ? klokke(tidspunkt).replace('.', ':') : '';
}

function datoTekst(s) {
  const d = datoFraStr(s);
  return d.getUTCDate() + '. ' + MND[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
}

function datoUtenAar(s) {
  const d = datoFraStr(s);
  return d.getUTCDate() + '. ' + MND[d.getUTCMonth()];
}

function sisteDagIMnd(d) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}

function periodeTekst(p) {
  const s = datoFraStr(p.start_date);
  const e = datoFraStr(p.end_date);
  const helMnd = s.getUTCDate() === 1 && e.getUTCDate() === sisteDagIMnd(e)
    && s.getUTCMonth() === e.getUTCMonth() && s.getUTCFullYear() === e.getUTCFullYear();
  if (helMnd) return stor(MND[s.getUTCMonth()]) + ' ' + s.getUTCFullYear();
  if (s.getUTCFullYear() === e.getUTCFullYear()) {
    return s.getUTCDate() + '. ' + MND[s.getUTCMonth()] + '–' + e.getUTCDate() + '. ' + MND[e.getUTCMonth()] + ' ' + e.getUTCFullYear();
  }
  return datoTekst(p.start_date) + '–' + datoTekst(p.end_date);
}

function periodeKortTekst(p) {
  const s = datoFraStr(p.start_date);
  const e = datoFraStr(p.end_date);
  if (s.getUTCDate() === 1 && e.getUTCDate() === sisteDagIMnd(e) && s.getUTCMonth() === e.getUTCMonth()) {
    return MND_KORT[s.getUTCMonth()];
  }
  return s.getUTCDate() + '. ' + MND_KORT[s.getUTCMonth()] + '–' + e.getUTCDate() + '. ' + MND_KORT[e.getUTCMonth()];
}

function periodeMnd(p) {
  const s = datoFraStr(p.start_date).getUTCMonth();
  const e = datoFraStr(p.end_date).getUTCMonth();
  return s === e ? MND_KORT[s] : MND_KORT[s] + '–' + MND_KORT[e];
}

function periodeNavn(p) {
  const deler = String(p.title || '').split(' – ');
  if (deler.length > 1) return { kort: deler[0].trim(), navn: deler.slice(1).join(' – ').trim() };
  return { kort: p.id === 'SOMMER' ? 'Sommer' : p.id, navn: p.title || p.id };
}

function periodeFor(perioder, datoStr) {
  return perioder.find((p) => p.start_date <= datoStr && datoStr <= p.end_date)
    || perioder.find((p) => p.start_date > datoStr)
    || null;
}

/* Perioden en ny økt hører til. Mellom to perioder, som i jula, havner den i perioden før. */
function periodeIdFor(perioder, datoStr) {
  const inni = perioder.find((p) => p.start_date <= datoStr && datoStr <= p.end_date);
  if (inni) return inni.id;
  const tidligere = perioder.filter((p) => p.end_date < datoStr);
  const p = tidligere.length ? tidligere[tidligere.length - 1] : perioder.find((x) => x.start_date > datoStr);
  return p ? p.id : null;
}

function standardTittel(type, motstander) {
  if (type === 'kamp' && motstander) return 'Kamp mot ' + motstander;
  return STANDARD_TITTEL[type] || 'Aktivitet';
}

function sluttTid(h) {
  return new Date(h.ends_at || h.starts_at);
}

function tallFraTekst(tekst) {
  const t = String(tekst || '').trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d{2,3}(\.\d)?$/.test(t)) return NaN;
  return Number(t);
}

const TALL_FMT = new Intl.NumberFormat('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function cm(verdi) {
  return TALL_FMT.format(Number(verdi));
}

function medFortegn(verdi) {
  const v = Number(verdi);
  return (v > 0 ? '+' : v < 0 ? '−' : '') + TALL_FMT.format(Math.abs(v));
}

function normalisertBrukernavn(s) {
  return String(s || '').trim().toLowerCase();
}

function normalisertKode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function visKode(kode) {
  return kode.slice(0, 5) + ' ' + kode.slice(5);
}

function sjekkPassord(a, b) {
  if (!a || a.length < 8) throw new Error('Passordet må ha minst 8 tegn.');
  if (a.length > 72) throw new Error('Passordet kan ha maks 72 tegn.');
  if (a !== b) throw new Error('Passordene er ikke like.');
}

function dagerSiden(datoStr) {
  return Math.round((datoFraStr(idagStr()) - datoFraStr(datoStr)) / DAG_MS);
}

function heltall(tekst) {
  const t = String(tekst == null ? '' : tekst).trim();
  return /^\d{1,3}$/.test(t) ? Number(t) : NaN;
}

function tekstFelt(verdi) {
  const t = String(verdi == null ? '' : verdi).trim();
  return t || null;
}

/* Parametre etter ? i adressen, for eksempel #/logg?okt=… */
function ruteParam(navn) {
  const i = location.hash.indexOf('?');
  if (i < 0) return '';
  return new URLSearchParams(location.hash.slice(i + 1)).get(navn) || '';
}

function minutterFor(h) {
  if (!h.ends_at) return 75;
  return Math.max(1, Math.round((new Date(h.ends_at) - new Date(h.starts_at)) / 60000));
}

/* Samme regel som i databasen: økta har startet, er ikke avlyst og sluttet for maks sju dager siden. */
function kanLogges(h) {
  const naa = Date.now();
  return LOGG_TYPER.includes(h.kind) && h.status !== 'avlyst'
    && new Date(h.starts_at).getTime() <= naa
    && sluttTid(h).getTime() >= naa - LOGG_DAGER * DAG_MS;
}

/* Perioder spillerne kan sette mål for: den som pågår (eller neste) og perioden etter. */
function apnePerioder(perioder) {
  const idag = idagStr();
  return perioder.filter((p) => p.end_date >= idag).slice(0, 2);
}

function periodeTittel(perioder, id) {
  const p = perioder.find((x) => x.id === id);
  if (!p) return id;
  const pn = periodeNavn(p);
  return pn.kort + ' – ' + pn.navn;
}

function belastning(l) {
  return l.rpe * l.minutes;
}

function snitt(tall) {
  return tall.length ? tall.reduce((a, b) => a + b, 0) / tall.length : 0;
}

function desimal(v) {
  return TALL_FMT.format(v);
}

function sideAdresse() {
  return location.origin + location.pathname;
}

function invitasjonTekst(kode, type, lagNavn) {
  if (type === 'passord') {
    return 'Hei! Her er en kode for å lage nytt passord på lagets app for ' + lagNavn + ': ' + kode
      + '\n\nGå til ' + sideAdresse() + ', trykk «Glemt passord?» og velg et nytt passord. Koden gjelder i 14 dager.';
  }
  return 'Hei! Her er koden din til lagets app for ' + lagNavn + ': ' + kode
    + '\n\nGå til ' + sideAdresse() + ', trykk «Første gang?» og lag ditt eget brukernavn og passord. Koden gjelder i 14 dager.';
}


export {
  TZ, DAGER, DAG_KORT, MND, MND_KORT, BRUKERNAVN_RE, DAG_MS, TID_RE, ROLLE_NAVN, POSISJON_NAVN, SONE, SONE_REKKEFOLGE, SPESIELLE_SEKSJONER, LOGG_TYPER, LOGG_DAGER, SMERTE_NAVN, MAL_STATUS, BRA_EKSEMPEL, KAL_KATEGORI, BELASTNING_KAT, UKEDAG_LANG, UKEDAG_KORT, PROGRAM_GRUPPER, DEMO_MOTOR, DEMO_RE, HENDELSE_TYPE, HENDELSE_STATUS, STANDARD_TITTEL, NY_OKT, MAKS_UKER, DATO_RE, mdInline, md, demoKnapp, seksjoner, listepunkter, pad, stor, OSLO_FMT, osloDeler, osloDatoStr, idagStr, datoFraStr, mandagFor, isoUke, ukeTekst, dagInfo, klokke, tidTekst, osloTidspunkt, ukentligeDatoer, tidVerdi, inputTid, datoTekst, datoUtenAar, sisteDagIMnd, periodeTekst, periodeKortTekst, periodeMnd, periodeNavn, periodeFor, periodeIdFor, standardTittel, sluttTid, tallFraTekst, TALL_FMT, cm, medFortegn, normalisertBrukernavn, normalisertKode, visKode, sjekkPassord, dagerSiden, heltall, tekstFelt, ruteParam, minutterFor, kanLogges, apnePerioder, periodeTittel, belastning, snitt, desimal, sideAdresse, invitasjonTekst
};
