'use strict';

/*
 * Kolbotn G2011 – lagets nettside for TG1.
 * Ren JavaScript uten eksterne biblioteker. Innlogging og data ligger hos Supabase (EU).
 * Tilgang styres i databasen: spillere ser seg selv og felles innhold, foreldre ser felles
 * innhold og gir samtykke, trenerne ser og endrer alt.
 */

const KONFIG = {
  url: 'https://vuptixwhbeykgchasafj.supabase.co',
  nokkel: 'sb_publishable_vPkmCpoGKglwHVimm5V_1A_QSqpE_SP',
  epostDomene: 'brukere.kolbotn-g2011.invalid',
  samtykkeVersjon: '2026-11',
  lagring: 'kolbotn-g2011-okt'
};

const TZ = 'Europe/Oslo';
const DAGER = ['søndag', 'mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag'];
const DAG_KORT = ['Søn', 'Man', 'Tir', 'Ons', 'Tor', 'Fre', 'Lør'];
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const MND_KORT = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];
const BRUKERNAVN_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const DAG_MS = 86400000;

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
const NY_OKT = { oppmote: '16:30', start: '16:45', slutt: '18:00', sted: 'Sofiemyr kunstgress' };
const MAKS_UKER = 26;
const DATO_RE = /^\d{4}-\d{2}-\d{2}$/;
const TID_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

const IKON = {
  hus: ikon('<path d="M3.5 10.5 12 3.8l8.5 6.7"/><path d="M5.5 9.2v10c0 .7.6 1.3 1.3 1.3H10v-5.8h4v5.8h3.2c.7 0 1.3-.6 1.3-1.3v-10"/>'),
  kalender: ikon('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="8" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="16" cy="14" r="1.1" fill="currentColor" stroke="none"/><circle cx="8" cy="17.4" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="17.4" r="1.1" fill="currentColor" stroke="none"/>'),
  uke: ikon('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><rect x="6.5" y="13" width="11" height="4" rx="1.3" fill="currentColor" stroke="none"/>'),
  person: ikon('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1.3-3.7 4.2-5.7 7.5-5.7s6.2 2 7.5 5.7"/>'),
  meny: ikon('<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>'),
  tavle: ikon('<rect x="5" y="4.5" width="14" height="16.5" rx="2.5"/><path d="M9 4.5v-1h6v1M9 10h6M9 13.8h6M9 17.5h3.5"/>'),
  klokke: ikon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  sted: ikon('<path d="M12 21s-6.5-6-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 15 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.4"/>'),
  tema: ikon('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>'),
  hvorfor: ikon('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1.1.9-1.1 1.6v.6"/><circle cx="12" cy="16.9" r="1" fill="currentColor" stroke="none"/>'),
  motstander: ikon('<path d="M12 3.2l7 3v5.1c0 4.8-3.4 8.2-7 9.5-3.6-1.3-7-4.7-7-9.5V6.2z"/>'),
  info: ikon('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r="1" fill="currentColor" stroke="none"/>'),
  sjekk: ikon('<path d="M5 12.5l4.5 4.5L19 7.5" stroke-width="2.4"/>'),
  spill: ikon('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>'),
  ball: ikon('<circle cx="12" cy="12" r="8.5"/><path d="M12 8.3l3.1 2.2-1.2 3.7h-3.8l-1.2-3.7z"/><path d="M12 3.5v4.8M15.1 10.5l4.4-1.5M13.9 14.2l2.7 3.8M10.1 14.2 7.4 18M8.9 10.5 4.5 9"/>'),
  lyn: ikon('<path d="M13.4 2.8 5.6 13.3h6l-1 7.9 7.8-10.6h-6z"/>'),
  vekt: ikon('<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>'),
  balanse: ikon('<path d="M4 16h16"/><path d="M9.2 16a2.8 2.8 0 0 0 5.6 0"/><path d="M12 13V8.2"/><path d="M8.2 10.4 12 8.2l3.8 2.2"/><circle cx="12" cy="5.2" r="1.7"/>'),
  liste: ikon('<path d="M9 6.5h11M9 12h11M9 17.5h11"/><circle cx="4.8" cy="6.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.8" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.8" cy="17.5" r="1.1" fill="currentColor" stroke="none"/>'),
  bane: ikon('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 4.5v15"/><circle cx="12" cy="12" r="3"/><path d="M3.5 9h3v6h-3M20.5 9h-3v6h3"/>'),
  lyspaere: ikon('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.1v.1h5v-.1c0-.8.4-1.5 1.1-2.1A6 6 0 0 0 12 3z"/>'),
  pokal: ikon('<path d="M7.5 4.5h9v4.2a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6.5H5a2.5 2.5 0 0 0 2.6 3.4M16.5 6.5H19a2.5 2.5 0 0 1-2.6 3.4"/><path d="M12 13.2v3.3M9.3 16.5h5.4l.6 4H8.7z"/>'),
  linjal: ikon('<rect x="8" y="2.8" width="8" height="18.4" rx="1.6"/><path d="M8 6.5h3M8 10h4.5M8 13.5h3M8 17h4.5"/>'),
  pil: ikon('<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>'),
  pluss: ikon('<path d="M12 5.5v13M5.5 12h13"/>'),
  blyant: ikon('<path d="M4.5 19.5l1-4.5L15.8 4.7a1.7 1.7 0 0 1 2.4 0l1.1 1.1a1.7 1.7 0 0 1 0 2.4L9 18.5z"/><path d="M13.8 6.7l3.5 3.5"/>'),
  samtale: ikon('<path d="M5 19V7.2A2.7 2.7 0 0 1 7.7 4.5h8.6A2.7 2.7 0 0 1 19 7.2v6.1a2.7 2.7 0 0 1-2.7 2.7H8.5z"/><path d="M9 9.5h6M9 12.5h3.5"/>')
};

/* ---------- Hjelpefunksjoner ---------- */

function esc(verdi) {
  return String(verdi == null ? '' : verdi)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
    + '<span class="demo-ikon">' + IKON.spill + '</span>'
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
function apnePerioder() {
  const idag = idagStr();
  return S.perioder.filter((p) => p.end_date >= idag).slice(0, 2);
}

function periodeTittel(id) {
  const p = S.perioder.find((x) => x.id === id);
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

function invitasjonTekst(kode, type) {
  if (type === 'passord') {
    return 'Hei! Her er en kode for å lage nytt passord på lagets nettside for Kolbotn G2011: ' + kode
      + '\n\nGå til ' + sideAdresse() + ', trykk «Glemt passord?» og velg et nytt passord. Koden gjelder i 14 dager.';
  }
  return 'Hei! Her er koden din til lagets nettside for Kolbotn G2011: ' + kode
    + '\n\nGå til ' + sideAdresse() + ', trykk «Første gang?» og lag ditt eget brukernavn og passord. Koden gjelder i 14 dager.';
}

/* ---------- Supabase ---------- */

class ApiFeil extends Error {
  constructor(melding, status, kode) {
    super(melding);
    this.status = status;
    this.kode = kode;
  }
}

const api = {
  okt: null,

  hentLagret() {
    try {
      this.okt = JSON.parse(localStorage.getItem(KONFIG.lagring));
    } catch (e) {
      this.okt = null;
    }
    return this.okt;
  },

  settOkt(okt) {
    this.okt = okt;
    try {
      if (okt) localStorage.setItem(KONFIG.lagring, JSON.stringify(okt));
      else localStorage.removeItem(KONFIG.lagring);
    } catch (e) {
      /* privat modus: økta varer til siden lukkes */
    }
  },

  async auth(sti, kropp, token) {
    const hoder = { apikey: KONFIG.nokkel, 'Content-Type': 'application/json' };
    if (token) hoder.Authorization = 'Bearer ' + token;
    const svar = await fetch(KONFIG.url + '/auth/v1/' + sti, { method: 'POST', headers: hoder, body: JSON.stringify(kropp || {}) });
    const data = await svar.json().catch(() => ({}));
    if (!svar.ok) throw new ApiFeil(data.msg || data.error_description || data.message || 'Innloggingen feilet.', svar.status, data.error_code);
    return data;
  },

  lagOkt(data) {
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      utloper: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      bruker: data.user ? data.user.id : this.okt && this.okt.bruker
    };
  },

  async loggInn(brukernavn, passord) {
    const data = await this.auth('token?grant_type=password', {
      email: brukernavn + '@' + KONFIG.epostDomene,
      password: passord
    });
    this.settOkt(this.lagOkt(data));
  },

  async fornye() {
    if (!this.okt || !this.okt.refresh_token) throw new ApiFeil('Du er logget ut.', 401);
    try {
      const data = await this.auth('token?grant_type=refresh_token', { refresh_token: this.okt.refresh_token });
      this.settOkt(this.lagOkt(data));
    } catch (e) {
      if (e instanceof ApiFeil) {
        this.settOkt(null);
        throw new ApiFeil('Du er logget ut. Logg inn på nytt.', 401);
      }
      throw e;
    }
  },

  async token() {
    if (!this.okt) throw new ApiFeil('Du er logget ut.', 401);
    if (this.okt.utloper - 60 < Date.now() / 1000) await this.fornye();
    return this.okt.access_token;
  },

  async loggUt() {
    const token = this.okt && this.okt.access_token;
    this.settOkt(null);
    if (!token) return;
    try {
      await fetch(KONFIG.url + '/auth/v1/logout', { method: 'POST', headers: { apikey: KONFIG.nokkel, Authorization: 'Bearer ' + token } });
    } catch (e) {
      /* ingen nett: økta er uansett slettet lokalt */
    }
  },

  async rest(sti, valg) {
    const v = valg || {};
    const kjor = async () => {
      const hoder = { apikey: KONFIG.nokkel, Authorization: 'Bearer ' + (await this.token()), 'Content-Type': 'application/json' };
      if (v.prefer) hoder.Prefer = v.prefer;
      return fetch(KONFIG.url + '/rest/v1/' + sti, {
        method: v.metode || 'GET',
        headers: hoder,
        body: v.kropp === undefined ? undefined : JSON.stringify(v.kropp)
      });
    };
    let svar = await kjor();
    if (svar.status === 401) {
      await this.fornye();
      svar = await kjor();
    }
    if (svar.status === 204) return null;
    const tekst = await svar.text();
    let data = null;
    if (tekst) {
      try {
        data = JSON.parse(tekst);
      } catch (e) {
        data = null;
      }
    }
    if (!svar.ok) throw new ApiFeil((data && (data.message || data.msg)) || 'Feil fra databasen.', svar.status, data && data.code);
    return data;
  },

  async brukerOppdater(kropp) {
    const svar = await fetch(KONFIG.url + '/auth/v1/user', {
      method: 'PUT',
      headers: { apikey: KONFIG.nokkel, Authorization: 'Bearer ' + (await this.token()), 'Content-Type': 'application/json' },
      body: JSON.stringify(kropp)
    });
    const data = await svar.json().catch(() => ({}));
    if (!svar.ok) throw new ApiFeil(data.msg || 'Kunne ikke lagre.', svar.status, data.error_code);
    return data;
  },

  async funksjon(navn, kropp) {
    const svar = await fetch(KONFIG.url + '/functions/v1/' + navn, {
      method: 'POST',
      headers: { apikey: KONFIG.nokkel, 'Content-Type': 'application/json' },
      body: JSON.stringify(kropp)
    });
    const data = await svar.json().catch(() => ({}));
    if (!svar.ok || !data.ok) throw new ApiFeil(data.feil || 'Noe gikk galt. Prøv igjen.', svar.status);
    return data;
  }
};

function feiltekst(feil) {
  if (feil instanceof ApiFeil) {
    if (feil.kode === 'invalid_credentials') return 'Feil brukernavn eller passord.';
    if (feil.kode === 'weak_password') return 'Passordet er for svakt. Velg et lengre passord.';
    if (feil.kode === 'same_password') return 'Det nye passordet må være forskjellig fra det gamle.';
    if (feil.kode === '42501' || /row-level security/i.test(feil.message)) return 'Du har ikke tilgang til å gjøre dette.';
    if (feil.status === 401) return 'Du er logget ut. Logg inn på nytt.';
    return feil.message;
  }
  if (feil instanceof TypeError) return 'Fikk ikke kontakt med serveren. Sjekk nettet og prøv igjen.';
  return (feil && feil.message) || 'Noe gikk galt.';
}

/* ---------- Tilstand og lasting ---------- */

const S = {
  profil: null,
  perioder: [],
  hendelser: [],
  sider: {},
  spiller: null,
  samtykker: [],
  hoyder: [],
  logger: [],
  mal: [],
  kalender: [],
  programmer: [],
  inspirasjon: [],
  barn: [],
  samtaler: [],
  samtaleTider: [],
  samtaleSvar: [],
  samtaleFeil: false,
  trener: null,
  lastFeil: ''
};

const UI = {
  periode: null,
  fase: null,
  kodeResultat: null,
  melding: '',
  forrigeRute: null,
  forrigeHash: '',
  forrigeFane: '',
  visSom: null,
  ekte: null,
  programFilter: 'alle',
  ovelseFilter: 'alle',
  formasjon: null,
  faseSpilt: null,
  pille: null,
  animert: {},
  animerListe: false,
  tent: false
};

function nullstill() {
  S.profil = null;
  S.perioder = [];
  S.hendelser = [];
  S.sider = {};
  S.spiller = null;
  S.samtykker = [];
  S.hoyder = [];
  S.logger = [];
  S.mal = [];
  S.kalender = [];
  S.programmer = [];
  S.inspirasjon = [];
  S.barn = [];
  S.samtaler = [];
  S.samtaleTider = [];
  S.samtaleSvar = [];
  S.samtaleFeil = false;
  S.trener = null;
  S.lastFeil = '';
  UI.periode = null;
  UI.fase = null;
  UI.kodeResultat = null;
  UI.melding = '';
  UI.visSom = null;
  UI.ekte = null;
  UI.programFilter = 'alle';
  UI.ovelseFilter = 'alle';
  UI.formasjon = null;
  UI.faseSpilt = null;
  UI.animert = {};
}

async function lastAlt() {
  S.lastFeil = '';
  const uid = api.okt.bruker;
  const profiler = await api.rest('profiles?select=id,username,full_name,role,player_id&id=eq.' + encodeURIComponent(uid));
  S.profil = (profiler && profiler[0]) || null;
  if (!S.profil) return;
  const [perioder, hendelser, sider, programmer, inspirasjon] = await Promise.all([
    api.rest('periods?select=*&order=start_date.asc'),
    api.rest('events?select=*&order=starts_at.asc'),
    api.rest('pages?select=slug,title,body,audience,sort&order=sort.asc'),
    api.rest('programs?select=*&order=sort.asc'),
    api.rest('inspiration?select=*&order=created_at.desc&limit=200')
  ]);
  S.perioder = perioder || [];
  S.hendelser = hendelser || [];
  S.programmer = programmer || [];
  S.inspirasjon = inspirasjon || [];
  S.sider = {};
  for (const side of sider || []) S.sider[side.slug] = side;
  /* Samtaletidene hentes samtidig. Feiler de, virker resten av siden likevel. */
  const samtaler = hentSamtaler().then(() => null, (feil) => feil);
  if (S.profil.role === 'spiller') await lastSpiller();
  if (S.profil.role === 'forelder') await lastForelder();
  if (S.profil.role === 'trener') await lastTrener();
  const samtaleFeil = await samtaler;
  if (samtaleFeil) {
    if (samtaleFeil instanceof ApiFeil && samtaleFeil.status === 401) throw samtaleFeil;
    S.samtaleFeil = true;
  }
}

/* Runder, ledige tider (uten navn) og egne svar. Treneren får i tillegg hvem som har hvilken tid. */
async function hentSamtaler() {
  const [runder, tider, svar] = await Promise.all([
    api.rest('samtaler?select=*&order=created_at.desc'),
    api.rest('rpc/samtale_tider_status', { metode: 'POST', kropp: {} }),
    api.rest('samtale_svar?select=*')
  ]);
  S.samtaler = runder || [];
  S.samtaleTider = tider || [];
  S.samtaleSvar = svar || [];
  S.samtaleFeil = false;
}

async function lastSamtaler() {
  const trener = erTrener() && !UI.visSom && S.trener;
  await Promise.all([
    hentSamtaler(),
    trener ? api.rest('samtale_tider?select=*&order=starts_at.asc').then((rader) => { S.trener.samtaleTider = rader || []; }) : null
  ]);
}

async function lastSpiller() {
  const pid = encodeURIComponent(S.profil.player_id);
  const [spillere, samtykker, hoyder, logger, mal, kalender] = await Promise.all([
    api.rest('players?select=id,full_name,position&id=eq.' + pid),
    api.rest('consents?select=player_id,version,accepted_at,withdrawn_at&player_id=eq.' + pid),
    api.rest('heights?select=id,measured_on,height_cm,created_at&player_id=eq.' + pid + '&order=measured_on.desc&limit=24'),
    api.rest('session_logs?select=*&player_id=eq.' + pid + '&order=created_at.desc&limit=100'),
    api.rest('goals?select=*&player_id=eq.' + pid + '&order=created_at.asc'),
    api.rest('personal_entries?select=*&player_id=eq.' + pid + '&order=starts.asc')
  ]);
  S.spiller = (spillere && spillere[0]) || null;
  S.samtykker = samtykker || [];
  S.hoyder = hoyder || [];
  S.logger = logger || [];
  S.mal = mal || [];
  S.kalender = kalender || [];
}

async function lastForelder() {
  const uid = encodeURIComponent(S.profil.id);
  const [lenker, samtykker] = await Promise.all([
    api.rest('parent_links?select=player_id,players(id,full_name)&parent_id=eq.' + uid),
    api.rest('consents?select=player_id,version,accepted_at,withdrawn_at&parent_id=eq.' + uid)
  ]);
  S.barn = (lenker || []).map((l) => l.players).filter(Boolean);
  S.samtykker = samtykker || [];
}

async function lastTrener() {
  const fra = new Date(Date.now() - 120 * DAG_MS).toISOString();
  const [spillere, profiler, lenker, samtykker, koder, soner, logger, mal, kalender, samtaleTider] = await Promise.all([
    api.rest('players?select=id,full_name,position,active&order=full_name.asc'),
    api.rest('profiles?select=id,username,full_name,role,player_id&order=full_name.asc'),
    api.rest('parent_links?select=parent_id,player_id'),
    api.rest('consents?select=player_id,parent_id,version,accepted_at,withdrawn_at'),
    api.rest('invites?select=code,purpose,role,full_name,player_id,user_id,created_at,expires_at,used_at&order=created_at.desc&limit=300'),
    api.rest('vekstsoner?select=*'),
    api.rest('session_logs?select=*&created_at=gte.' + encodeURIComponent(fra) + '&order=created_at.desc&limit=5000'),
    api.rest('goals?select=*&order=created_at.asc'),
    api.rest('personal_entries?select=*&order=starts.asc&limit=5000'),
    api.rest('samtale_tider?select=*&order=starts_at.asc').catch((feil) => {
      if (feil instanceof ApiFeil && feil.status === 401) throw feil;
      return [];
    })
  ]);
  S.trener = {
    spillere: spillere || [],
    profiler: profiler || [],
    lenker: lenker || [],
    samtykker: samtykker || [],
    koder: koder || [],
    soner: soner || [],
    logger: logger || [],
    mal: mal || [],
    kalender: kalender || [],
    samtaleTider: samtaleTider || []
  };
}

function harSamtykke(spillerId) {
  return S.samtykker.some((c) => c.player_id === spillerId && !c.withdrawn_at);
}

/* Ekte trener. I forhåndsvisningen er profilen byttet ut, så trenerknappene forsvinner der. */
function erTrener() {
  return Boolean(S.profil) && S.profil.role === 'trener';
}

/* ---------- Visninger: innlogging ---------- */

function skjemafeil() {
  return '<p class="skjemafeil" role="alert" hidden></p>';
}

function inngang(innhold) {
  return '<div class="inngang">' + inngangLys()
    + '<div class="inngang-innhold"><div class="inngang-merke"><img src="img/kolbotn-logo.png" alt="Kolbotn IL" width="64" height="77">'
    + stripeteller(Array.from({ length: 13 }, (_, i) => (i % 2 ? 'fram' : 'pa')), '', false) + '</div>'
    + innhold + '</div></div>';
}

function visInnlogging() {
  return inngang(
    '<div class="overskrift"><h1>Kolbotn G2011</h1><p class="dempet">Lagets side for TG1</p></div>'
    + (UI.melding ? '<p class="varsel ok" role="status">' + esc(UI.melding) + '</p>' : '')
    + '<form class="skjema" data-skjema="logg-inn" novalidate>'
    + '<div class="felt"><label for="bn">Brukernavn</label><input id="bn" name="brukernavn" autocomplete="username" autocapitalize="none" spellcheck="false" required></div>'
    + '<div class="felt"><label for="pw">Passord</label><input id="pw" name="passord" type="password" autocomplete="current-password" required></div>'
    + skjemafeil()
    + '<button class="knapp" type="submit">Logg inn</button></form>'
    + '<div class="lenker"><a class="lenkeknapp" href="#/forste-gang">Første gang? Bruk koden fra treneren</a>'
    + '<a class="lenkeknapp" href="#/nytt-passord">Glemt passord?</a></div>'
    + '<p class="dempet liten sentrert">Bare for spillere, foreldre og trenere i TG1</p>'
  );
}

function visForsteGang() {
  return inngang(
    '<div class="overskrift"><h1>Første gang</h1><p class="dempet">Bruk koden du har fått fra treneren, og lag ditt eget brukernavn og passord.</p></div>'
    + '<form class="skjema" data-skjema="forste-gang" novalidate>'
    + '<div class="felt"><label for="kode">Kode fra treneren</label><input id="kode" name="kode" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required></div>'
    + '<div class="felt"><label for="nybn">Velg brukernavn</label><input id="nybn" name="brukernavn" autocomplete="username" autocapitalize="none" spellcheck="false" required>'
    + '<span class="hjelp">3–30 tegn: små bokstaver, tall, punktum eller bindestrek. For eksempel ola.n</span></div>'
    + '<div class="felt"><label for="nypw">Velg passord</label><input id="nypw" name="passord" type="password" autocomplete="new-password" required>'
    + '<span class="hjelp">Minst 8 tegn.</span></div>'
    + '<div class="felt"><label for="nypw2">Gjenta passord</label><input id="nypw2" name="passord2" type="password" autocomplete="new-password" required></div>'
    + skjemafeil()
    + '<button class="knapp" type="submit">Lag konto</button></form>'
    + '<div class="lenker"><a class="lenkeknapp" href="#/">Tilbake til innlogging</a></div>'
  );
}

function visNyttPassord() {
  return inngang(
    '<div class="overskrift"><h1>Nytt passord</h1><p class="dempet">Be treneren om en kode for nytt passord, og velg et nytt passord her.</p></div>'
    + '<form class="skjema" data-skjema="nytt-passord" novalidate>'
    + '<div class="felt"><label for="pkode">Kode fra treneren</label><input id="pkode" name="kode" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" required></div>'
    + '<div class="felt"><label for="ppw">Nytt passord</label><input id="ppw" name="passord" type="password" autocomplete="new-password" required>'
    + '<span class="hjelp">Minst 8 tegn.</span></div>'
    + '<div class="felt"><label for="ppw2">Gjenta passord</label><input id="ppw2" name="passord2" type="password" autocomplete="new-password" required></div>'
    + skjemafeil()
    + '<button class="knapp" type="submit">Lagre passord</button></form>'
    + '<div class="lenker"><a class="lenkeknapp" href="#/">Tilbake til innlogging</a></div>'
  );
}

function visUtenProfil() {
  return inngang(
    '<div class="overskrift"><h1>Fant ikke profilen</h1><p class="dempet">Kontoen din er ikke koblet til laget. Ta kontakt med treneren.</p></div>'
    + '<button class="knapp sekundar" type="button" data-handling="logg-ut">Logg ut</button>'
  );
}

function visLastFeil() {
  return inngang(
    '<div class="overskrift"><h1>Noe gikk galt</h1><p class="dempet">' + esc(S.lastFeil) + '</p></div>'
    + '<button class="knapp" type="button" data-handling="prov-igjen">Prøv igjen</button>'
    + '<button class="knapp sekundar" type="button" data-handling="logg-ut">Logg ut</button>'
  );
}

/* ---------- Visninger: rammen ---------- */

/* Undersider markerer fanen de hører til. */
const FANE_FOR = {
  plan: 'mer', spillmodell: 'mer', egentrening: 'mer', treningsbank: 'mer', sesong: 'mer', inspirasjon: 'hjem',
  logg: 'meg', mal: 'meg', okt: 'trener', spiller: 'trener', oppforing: 'kalender', hendelse: 'kalender'
};

function faneFor(aktiv) {
  if (aktiv === 'oppforing' && S.profil.role === 'trener') return ruteParam('fra') === 'kalender' ? 'kalender' : 'trener';
  if (aktiv === 'mal' && S.profil.role === 'trener') return 'trener';
  if (aktiv === 'samtale') return S.profil.role === 'trener' ? 'trener' : 'hjem';
  return FANE_FOR[aktiv] || aktiv;
}

/* ---------- Rammen ---------- */
function ramme(aktiv, innhold) {
  const faner = [
    ['hjem', 'Hjem', IKON.hus],
    ['uke', 'Denne uka', IKON.uke],
    ['kalender', 'Kalender', IKON.kalender],
    S.profil.role === 'trener' ? ['trener', 'Trener', IKON.tavle] : ['meg', 'Meg', IKON.person],
    ['mer', 'Mer', IKON.meny]
  ];
  const fane = faneFor(aktiv);
  const meny = faner.map(([rute, navn, ikonSvg]) => '<a class="fane" href="#/' + rute + '"'
    + (rute === fane ? ' aria-current="page"' : '') + '>' + ikonSvg + esc(navn) + '</a>').join('');
  const melding = UI.melding ? '<p class="varsel ok" role="status">' + esc(UI.melding) + '</p>' : '';
  return '<header class="topp"><a class="merke" href="#/hjem" aria-label="Kolbotn G2011, til Hjem">'
    + '<img src="img/kolbotn-logo.png" alt="" width="24" height="29"><span class="merke-tekst"><b>Kolbotn</b><small>G2011 · TG1</small></span></a>'
    + '<a class="profilknapp' + (aktiv === 'meg' ? ' aktiv' : '') + '" href="#/meg" aria-label="Min side"><span>' + esc(initialer(S.profil.full_name)) + '</span></a></header>'
    + visningsBanner()
    + '<main class="innhold" id="innhold">' + melding + innhold + '</main>'
    + '<nav class="fanebar' + (faner.length === 5 ? ' fem' : '') + '" aria-label="Hovedmeny"><span class="fane-pille" aria-hidden="true"></span>' + meny + '</nav>';
}

function merkelapp(h) {
  if (h.status === 'planlagt') return '<span class="merkelapp planlagt">Planlagt</span>';
  if (h.status === 'avlyst') return '<span class="merkelapp avlyst">Avlyst</span>';
  return '';
}

function faktaRad(ikon, etikett, innhold) {
  return '<div class="fakta-rad">' + ikon + '<div><span class="etikett">' + esc(etikett) + '</span>' + innhold + '</div></div>';
}

function hendelseFakta(h) {
  const rader = [];
  if (h.meet_at) rader.push(faktaRad(IKON.klokke, 'Oppmøte', '<span>' + esc(klokke(h.meet_at)) + '</span>'));
  if (h.location) rader.push(faktaRad(IKON.sted, 'Sted', '<span>' + esc(h.location) + '</span>'));
  if (h.opponent) rader.push(faktaRad(IKON.motstander, 'Motstander', '<span>' + esc(h.opponent) + '</span>'));
  if (h.theme) rader.push(faktaRad(IKON.tema, 'Tema', '<span>' + esc(h.theme) + '</span>'));
  if (h.why) rader.push(faktaRad(IKON.hvorfor, 'Hvorfor', '<span>' + esc(h.why) + '</span>'));
  if (h.details) rader.push(faktaRad(IKON.info, 'Opplegg', '<div class="tekst-md">' + oppleggHtml(h.details) + '</div>'));
  return rader;
}

/* ---------- Denne uka ---------- */

/* ---------- Denne uka ---------- */
function visUke() {
  const naa = new Date();
  const kommende = S.hendelser.filter((h) => sluttTid(h) >= naa);
  const neste = kommende.find((h) => h.status !== 'avlyst');
  const ref = neste ? new Date(neste.starts_at) : naa;
  const mandag = mandagFor(ref);
  const sammeUke = mandag.getTime() === mandagFor(naa).getTime();
  const ukas = S.hendelser.filter((h) => mandagFor(new Date(h.starts_at)).getTime() === mandag.getTime());
  const resten = ukas.filter((h) => h !== neste && sluttTid(h) >= naa);
  const periode = periodeFor(S.perioder, osloDatoStr(ref));
  const kamp = kommende.find((h) => (h.kind === 'kamp' || h.kind === 'cup') && h.status !== 'avlyst');
  let html = '<header class="sidehode"><h1>' + (sammeUke ? 'Denne uka' : 'Neste uke') + '</h1>'
    + '<p class="sidehode-meta">Uke ' + isoUke(mandag) + ' · ' + esc(ukeTekst(mandag)) + '</p></header>'
    + ukestripe(mandag)
    + tavle(neste, true)
    + samtaleKort();
  if (personligVisning()) html += loggPaaminnelse() + hoydePaaminnelse();
  if (resten.length) {
    html += '<section class="uke"><h2>' + (sammeUke ? 'Resten av uka' : 'Resten av den uka') + '</h2>'
      + '<div class="liste">' + resten.map(hendelseRad).join('') + '</div></section>';
  }
  if (periode) html += periodeKort(periode, true);
  if (kamp && kamp !== neste) {
    html += '<section class="kort"><h2>Neste kamp</h2><p><strong>' + esc(kamp.title) + '</strong></p>'
      + '<p class="dempet">' + esc(dagInfo(kamp.starts_at).lang + ' · ' + tidTekst(kamp)) + (kamp.location ? ' · ' + esc(kamp.location) : '') + '</p></section>';
  } else if (!kamp) {
    html += '<section class="kort tomt"><p><strong>Ingen kamper lagt inn ennå</strong></p><p class="dempet liten">Kampene kommer her når terminlista er klar.</p></section>';
  }
  return html;
}

function hendelseRad(h) {
  const d = dagInfo(h.starts_at);
  const avlyst = h.status === 'avlyst';
  const idag = osloDatoStr(new Date(h.starts_at)) === idagStr();
  const topp = '<div class="dato-blokk' + (idag ? ' idag' : '') + '"><span class="dag">' + esc(d.kort) + '</span><span class="dato">' + esc(d.dato) + '</span></div>'
    + '<div class="rad-tekst"><span class="navn' + (avlyst ? ' avlyst-tekst' : '') + '">' + esc(h.title) + '</span>'
    + '<span class="under">' + esc(tidTekst(h)) + (h.location ? ' · ' + esc(h.location) : '') + (avlyst && h.why ? ' · ' + esc(h.why) : '') + '</span></div>'
    + merkelapp(h);
  const fakta = hendelseFakta(h);
  if (erTrener()) fakta.push(endreLenke(h));
  if (!fakta.length) return '<div class="rad">' + topp + '</div>';
  return '<details><summary class="rad">' + topp + '</summary><div class="detaljer">' + fakta.join('') + '</div></details>';
}

function endreLenke(h) {
  return '<a class="lenkeknapp endre" href="#/hendelse?id=' + esc(encodeURIComponent(h.id)) + '">Endre, avlys eller slett</a>';
}

function loggFor(eventId) {
  return S.logger.find((l) => l.event_id === eventId) || null;
}

/* Økter spilleren kan logge nå, nyeste først. */
function loggbareOkter() {
  return S.hendelser.filter(kanLogges).sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at));
}

function loggPaaminnelse() {
  const ulogget = loggbareOkter().filter((h) => !loggFor(h.id));
  if (!ulogget.length) return '';
  const h = ulogget[0];
  const flere = ulogget.length - 1;
  return '<section class="kort uthevet"><div class="kort-topp"><h2>Logg økta</h2><span class="merkelapp lys">1 minutt</span></div>'
    + '<p><strong>Hvordan var økta ' + esc(dagInfo(h.starts_at).lang.toLowerCase()) + '?</strong></p>'
    + '<p class="dempet liten">Belastning fra 1 til 10, tre ting som var bra og én ting å bli bedre på.</p>'
    + '<a class="knapp" href="#/logg?okt=' + esc(encodeURIComponent(h.id)) + '">' + IKON.blyant + 'Logg økta</a>'
    + (flere ? '<p class="dempet liten">Du har ' + flere + (flere === 1 ? ' økt' : ' økter') + ' til som ikke er logget. Se «Meg».</p>' : '')
    + '</section>';
}

function hoydePaaminnelse() {
  const siste = S.hoyder[0];
  if (siste && dagerSiden(siste.measured_on) < 30) return '';
  return '<section class="kort"><div class="kort-topp"><h2>Tid for å måle høyden</h2><span class="merkelapp planlagt">Hver måned</span></div>'
    + '<p class="dempet liten">' + (siste ? 'Siste måling var ' + esc(datoUtenAar(siste.measured_on)) + '.' : 'Du har ikke lagt inn høyden ennå.') + '</p>'
    + '<a class="knapp sekundar liten-knapp" href="#/meg">' + IKON.linjal + 'Legg inn høyde</a></section>';
}

/* ---------- Kalender ---------- */

/* ---------- Kalender ---------- */
function visKalender() {
  if (S.profil.role === 'spiller' && ruteParam('vis') === 'min') {
    return '<header class="sidehode"><h1>Kalender</h1><p class="sidehode-meta">Din uke: lagets økter og det du har lagt inn selv</p></header>'
      + kalenderValg() + visMinKalender();
  }
  let html = '<header class="sidehode"><h1>Kalender</h1><p class="sidehode-meta">Treninger, kamper og periodene i årshjulet</p></header>'
    + kalenderValg() + kalenderVerktoy(false);
  if (!S.perioder.length) return html + '<section class="kort tomt"><p>Ingen perioder lagt inn ennå.</p></section>';
  const standard = periodeFor(S.perioder, idagStr()) || S.perioder[S.perioder.length - 1];
  const valgt = S.perioder.find((p) => p.id === UI.periode) || standard;
  UI.periode = valgt.id;
  const idag = idagStr();

  html += '<section class="uke" aria-label="Årshjulet"><h2>Årshjulet</h2><div class="chips">'
    + S.perioder.map((p) => '<button type="button" class="chip periode' + (p.start_date <= idag && idag <= p.end_date ? ' naa' : '') + '" data-handling="periode" data-id="' + esc(p.id) + '" aria-pressed="' + (p.id === valgt.id) + '">'
      + '<b>' + esc(periodeNavn(p).kort) + '</b><span>' + esc(periodeMnd(p)) + '</span></button>').join('')
    + '</div></section>';

  html += periodeKort(valgt, false).replace('</section>', '<a class="lenkeknapp" href="#/plan">Les utviklingsplanen</a></section>');

  const hendelser = S.hendelser.filter((h) => {
    const dag = osloDatoStr(new Date(h.starts_at));
    return h.period_id === valgt.id || (dag >= valgt.start_date && dag <= valgt.end_date);
  });
  if (!hendelser.length) {
    return html + '<section class="kort tomt"><p><strong>Ingen aktiviteter lagt inn ennå</strong></p><p class="dempet liten">'
      + (erTrener() ? 'Trykk «Ny økt for laget» øverst for å legge inn.' : 'Treninger og kamper kommer her når tidene er klare.') + '</p></section>';
  }
  const uker = new Map();
  for (const h of hendelser) {
    const m = mandagFor(new Date(h.starts_at));
    const nokkel = m.toISOString().slice(0, 10);
    if (!uker.has(nokkel)) uker.set(nokkel, { mandag: m, liste: [] });
    uker.get(nokkel).liste.push(h);
  }
  for (const uke of uker.values()) {
    html += '<section class="uke"><div class="ukehode"><h3>Uke ' + isoUke(uke.mandag) + '</h3><span>' + esc(ukeTekst(uke.mandag)) + '</span></div>'
      + '<div class="liste">' + uke.liste.map(hendelseRad).join('') + '</div></section>';
  }
  return html;
}

/* ---------- Spillmodell ---------- */

function visSpillmodell() {
  const side = S.sider.spillmodell;
  let html = '<header class="sidehode"><h1>Spillmodell</h1><p class="sidehode-meta">Slik spiller Kolbotn G2011</p></header>'
    + bannerbilde('spillmodell');
  if (!side) return html + '<section class="kort tomt"><p>Spillmodellen er ikke lagt inn ennå.</p></section>';
  const deler = seksjoner(side.body);
  const finn = (navn) => deler.find((d) => d.tittel.toLowerCase() === navn);
  const grunn = finn('grunnformasjon');
  const sprak = finn('felles språk');
  const standarder = finn('tekniske standarder');
  const faser = deler.filter((d) => d.tittel && !SPESIELLE_SEKSJONER.includes(d.tittel.toLowerCase()));
  const valgt = faser.find((f) => f.tittel === UI.fase) || faser[0];
  const T = tavler();
  const form = T.formasjoner[UI.formasjon] && T.ider.includes(UI.formasjon) ? UI.formasjon : T.basis;

  if (form) {
    html += '<section class="kort brett-kort"><div class="kort-topp"><h2>Grunnformasjon</h2>'
      + (T.ider.length > 1
        ? '<div class="formasjonsvalg" role="group" aria-label="Formasjon">'
          + T.ider.map((id) => '<button type="button" data-handling="formasjon" data-id="' + esc(id) + '" aria-pressed="' + (id === form) + '">' + esc(T.formasjoner[id].navn || id) + '</button>').join('')
          + '</div>'
        : '')
      + '</div>' + formasjonsbrett(form)
      + (grunn ? '<div class="tekst-md">' + md(grunn.tekst) + '</div>' : '') + '</section>';
  } else if (grunn) {
    html += '<section class="kort"><h2>Grunnformasjon</h2><div class="tekst-md">' + md(grunn.tekst) + '</div></section>';
  }

  if (valgt) {
    const fase = T.basis ? T.faser[valgt.tittel.toLowerCase()] : null;
    html += '<section class="uke"><h2>Prinsipper</h2><div class="chips" role="group" aria-label="Velg fase">'
      + faser.map((f) => '<button type="button" class="chip" data-handling="fase" data-navn="' + esc(f.tittel) + '" aria-pressed="' + (f === valgt) + '">' + esc(f.tittel) + '</button>').join('')
      + '</div><div class="kort fase-kort" data-fase="' + esc(valgt.tittel.toLowerCase()) + '"><h3>' + esc(valgt.tittel) + '</h3>'
      + (fase
        ? faseBrett(valgt.tittel, fase)
          + '<p class="fase-forklaring"><span><svg viewBox="0 0 26 10" aria-hidden="true"><path d="M1 5h24" stroke="#fff" stroke-width="2" stroke-dasharray="4 3"/></svg>Pasning</span>'
          + '<span><svg viewBox="0 0 26 10" aria-hidden="true"><path d="M1 5h20" stroke="#7CC4FF" stroke-width="2.5"/><path d="M20 1l5 4-5 4z" fill="#7CC4FF"/></svg>Løp</span>'
          + '<span><svg viewBox="0 0 26 10" aria-hidden="true"><circle cx="13" cy="5" r="4.5" fill="rgba(169,188,208,.3)" stroke="rgba(169,188,208,.7)"/></svg>Motstander</span></p>'
        : '')
      + '<div class="tekst-md">' + md(valgt.tekst) + '</div>'
      + (fase ? '<button type="button" class="lenkeknapp" data-handling="spill-fase">' + IKON.spill + 'Spill av igjen</button>' : '')
      + '</div></section>';
  }

  if (sprak) {
    const ord = sprak.tekst.split(/[·\n,]/).map((o) => o.trim()).filter(Boolean);
    html += '<section class="uke"><h2>Felles språk</h2><p class="dempet liten">Ordene trenerne bruker på feltet</p>'
      + '<div class="ordvegg">' + ord.map((o) => '<span>' + esc(o) + '</span>').join('') + '</div></section>';
  }

  if (standarder) {
    const punkter = listepunkter(standarder.tekst);
    html += '<section class="uke"><h2>Tekniske standarder</h2><div class="kort">'
      + (punkter.length
        ? '<ul class="sjekkliste">' + punkter.map((p) => '<li>' + IKON.sjekk + '<span>' + mdInline(esc(p)) + '</span></li>').join('') + '</ul>'
        : '<div class="tekst-md">' + md(standarder.tekst) + '</div>')
      + '</div></section>';
  }

  html += '<a class="knapp sekundar" href="#/plan">Utviklingsplan 2027</a>';
  return html;
}

/* ---------- Utviklingsplan ---------- */

/* ---------- Utviklingsplan ---------- */
function visPlan() {
  const side = S.sider.utviklingsplan;
  let html = '<header class="sidehode"><h1>' + esc(side ? side.title : 'Utviklingsplan') + '</h1><p class="sidehode-meta">Felles for laget</p></header>';
  if (side && side.body) html += '<section class="kort"><div class="tekst-md">' + md(side.body) + '</div></section>';
  if (S.perioder.length) {
    const idag = idagStr();
    html += '<section class="uke"><h2>Årshjulet</h2><ol class="tidslinje">' + S.perioder.map((p) => {
      const pn = periodeNavn(p);
      const naa = p.start_date <= idag && idag <= p.end_date;
      const ferdig = p.end_date < idag;
      let dager = '';
      if (naa) {
        const totalt = Math.round((datoFraStr(p.end_date) - datoFraStr(p.start_date)) / DAG_MS) + 1;
        const gaatt = Math.round((datoFraStr(idag) - datoFraStr(p.start_date)) / DAG_MS) + 1;
        dager = stripeteller(Array.from({ length: totalt }, (_, i) => (i + 1 < gaatt ? 'pa' : i + 1 === gaatt ? 'naa' : 'fram')), 'Dag ' + gaatt + ' av ' + totalt, true)
          + '<small>Dag ' + gaatt + ' av ' + totalt + '</small>';
      }
      return '<li class="' + (naa ? 'naa' : ferdig ? 'ferdig' : '') + '"><span class="tl-merke">' + esc(pn.kort) + '</span>'
        + '<div class="tl-tekst"><b>' + esc(pn.navn) + '</b><small>' + esc(periodeTekst(p)) + '</small>'
        + (p.focus ? '<span>' + esc(p.focus) + '</span>' : '') + dager + '</div></li>';
    }).join('') + '</ol></section>';
  }
  return html;
}

/* ---------- Meg ---------- */

function visMeg() {
  const p = S.profil;
  let html;
  if (p.role === 'spiller') {
    const pos = S.spiller && POSISJON_NAVN[S.spiller.position];
    html = '<section class="spillerkort"><div class="drakt" aria-hidden="true"><span>' + esc(initialer(p.full_name)) + '</span></div>'
      + '<div class="spillerkort-tekst"><h1>' + esc(p.full_name) + '</h1>'
      + '<p class="sidehode-meta">' + esc([pos, 'TG1', p.username].filter(Boolean).join(' · ')) + '</p></div></section>'
      + megSpiller();
  } else {
    html = '<header class="sidehode"><h1>' + esc(p.full_name) + '</h1>'
      + '<p class="sidehode-meta">' + esc((ROLLE_NAVN[p.role] || p.role) + ' · ' + p.username) + '</p></header>';
    if (p.role === 'forelder') html += megForelder();
  }
  html += '<details class="kort konto"><summary><span class="forklaring-banner"><span class="forklaring-ikon">' + IKON.person + '</span>'
    + '<span class="forklaring-tittel"><b>Bytt passord</b><small>Brukernavn: ' + esc(p.username) + '</small></span><span class="forklaring-pil" aria-hidden="true"></span></span></summary>'
    + '<form class="skjema konto-skjema" data-skjema="bytt-passord" novalidate>'
    + '<div class="felt"><label for="bpw">Nytt passord</label><input id="bpw" name="passord" type="password" autocomplete="new-password" required><span class="hjelp">Minst 8 tegn.</span></div>'
    + '<div class="felt"><label for="bpw2">Gjenta passord</label><input id="bpw2" name="passord2" type="password" autocomplete="new-password" required></div>'
    + skjemafeil()
    + '<button class="knapp sekundar" type="submit">Lagre passord</button></form></details>'
    + '<button class="knapp sekundar" type="button" data-handling="logg-ut">Logg ut</button>';
  return html;
}

function megSpiller() {
  if (!harSamtykke(S.profil.player_id)) {
    return megMal() + '<section class="kort tomt"><h2>Logg og høyde</h2><p>Foresatte må gi samtykke før du kan logge økter og legge inn høyden.</p>'
      + '<p class="dempet liten">Be dem logge inn med koden de har fått fra treneren, og godkjenne under «Meg».</p></section>';
  }
  return megPeriode() + megBelastning() + megMal() + megOkter() + megHoyde();
}

/* Én blokk per mål. Spilleren og treneren ser det samme, treneren kan i tillegg kommentere. */
function malBlokk(m, lenke, kommentarSkjema) {
  const st = MAL_STATUS[m.status] || MAL_STATUS.aktiv;
  return '<div class="mal">'
    + '<div class="mal-topp"><p class="mal-tekst">' + esc(m.goal) + '</p>'
    + '<span class="merkelapp ' + st.klasse + '">' + esc(st.navn) + '</span></div>'
    + (m.how ? '<p class="liten"><span class="dempet">Slik:</span> ' + esc(m.how) + '</p>' : '')
    + (m.reflection ? '<p class="liten"><span class="dempet">Hvordan det gikk:</span> ' + esc(m.reflection) + '</p>' : '')
    + (m.coach_comment && !kommentarSkjema ? '<p class="trenerkommentar"><strong>Trener:</strong> ' + esc(m.coach_comment) + '</p>' : '')
    + (kommentarSkjema
      ? '<form class="skjema kommentar" data-skjema="trenerkommentar" novalidate><input type="hidden" name="id" value="' + esc(m.id) + '">'
        + '<div class="felt"><label for="k-' + esc(m.id) + '">Kommentar fra trener</label>'
        + '<textarea id="k-' + esc(m.id) + '" name="kommentar" maxlength="400" rows="2">' + esc(m.coach_comment || '') + '</textarea></div>'
        + skjemafeil() + '<button class="knapp sekundar liten-knapp" type="submit">Lagre kommentar</button></form>'
      : '')
    + (lenke ? '<a class="lenkeknapp" href="' + esc(lenke) + '">Endre</a>' : '')
    + '</div>';
}

function megMal() {
  const apne = apnePerioder();
  let html = '<section class="uke"><h2>Mine mål</h2>';
  if (!apne.length) {
    html += '<section class="kort tomt"><p class="dempet">Ingen periode å sette mål for akkurat nå.</p></section>';
  }
  apne.forEach((p, i) => {
    const mal = S.mal.filter((m) => m.period_id === p.id);
    const snart = (datoFraStr(p.start_date) - datoFraStr(idagStr())) / DAG_MS <= 10;
    if (i > 0 && !mal.length && !snart) return;
    const pn = periodeNavn(p);
    html += '<div class="kort"><h3>' + esc(pn.kort + ' · ' + pn.navn) + '</h3>'
      + '<p class="sidehode-meta">' + esc(periodeKortTekst(p)) + (p.focus ? ' · Fokus: ' + esc(p.focus) : '') + '</p>'
      + (mal.length
        ? mal.map((m) => malBlokk(m, '#/mal?id=' + encodeURIComponent(m.id), false)).join('')
        : '<p>Ingen mål ennå. Velg én til tre ting du vil bli bedre på i perioden.</p>')
      + (mal.length < 3 ? '<a class="knapp liten-knapp" href="#/mal?periode=' + esc(encodeURIComponent(p.id)) + '">Nytt mål</a>' : '')
      + '</div>';
  });
  const tidligere = S.mal.filter((m) => !apne.some((p) => p.id === m.period_id));
  if (tidligere.length) {
    const perioder = [...new Set(tidligere.map((m) => m.period_id))];
    html += '<details class="kort"' + (perioder.some(kanEvaluere) ? ' open' : '') + '><summary class="lenkeknapp">Tidligere mål (' + tidligere.length + ')</summary>'
      + perioder.map((id) => '<p class="overlinje">' + esc(periodeTittel(id)) + '</p>'
        + (kanEvaluere(id) ? '<p class="dempet liten">Perioden er over. Gi hvert mål en status og skriv kort hvordan det gikk.</p>' : '')
        + tidligere.filter((m) => m.period_id === id)
          .map((m) => malBlokk(m, kanEvaluere(id) ? '#/mal?id=' + encodeURIComponent(m.id) : null, false)).join('')).join('')
      + '</details>';
  }
  return html + '</section>';
}

/* Spillere kan gi status og skrive hvordan det gikk i to uker etter at perioden er over. */
function kanEvaluere(periodeId) {
  const p = S.perioder.find((x) => x.id === periodeId);
  return Boolean(p) && dagerSiden(p.end_date) <= 14;
}

function megOkter() {
  const naa = Date.now();
  const okter = S.hendelser
    .filter((h) => LOGG_TYPER.includes(h.kind) && h.status !== 'avlyst' && new Date(h.starts_at).getTime() <= naa
      && sluttTid(h).getTime() >= naa - 28 * DAG_MS)
    .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
    .slice(0, 10);
  let html = '<section class="uke"><h2>Mine økter</h2>';
  if (!okter.length) {
    const neste = S.hendelser.find((h) => LOGG_TYPER.includes(h.kind) && h.status !== 'avlyst' && new Date(h.starts_at).getTime() > naa);
    return html + '<section class="kort tomt"><p>Etter hver økt logger du belastning og tre ting som var bra her.</p>'
      + (neste ? '<p class="dempet liten">Neste økt: ' + esc(dagInfo(neste.starts_at).lang.toLowerCase()) + '.</p>' : '')
      + '</section></section>';
  }
  html += '<div class="liste">' + okter.map((h) => {
    const d = dagInfo(h.starts_at);
    const l = loggFor(h.id);
    const under = l
      ? l.minutes + ' min' + (l.pain !== 'nei' ? ' · ' + SMERTE_NAVN[l.pain].toLowerCase() + ' smerter' : '')
      : (kanLogges(h) ? 'Ikke logget ennå' : 'Ikke logget, fristen er ute');
    const hoyre = l
      ? '<span class="rpe-tall rpe-' + Math.min(10, Math.max(1, Math.round(l.rpe))) + '" aria-label="Belastning ' + l.rpe + ' av 10">' + l.rpe + '</span>'
      : '';
    const handling = kanLogges(h)
      ? '<a class="lenkeknapp" href="#/logg?okt=' + esc(encodeURIComponent(h.id)) + '">' + (l ? 'Endre' : 'Logg') + '</a>'
      : '';
    return '<div class="rad"><div class="dato-blokk"><span class="dag">' + esc(d.kort) + '</span><span class="dato">' + esc(d.dato) + '</span></div>'
      + '<div class="rad-tekst"><span class="navn">' + esc(h.title) + '</span><span class="under">' + esc(under) + '</span></div>'
      + hoyre + handling + '</div>';
  }).join('') + '</div>';
  return html + '</section>';
}

function megHoyde() {
  const siste = S.hoyder[0];
  const forrige = S.hoyder[1];
  let html = '<section class="kort"><div class="kort-topp"><h2>Høyde</h2>'
    + (siste && dagerSiden(siste.measured_on) < 30 ? '' : '<span class="merkelapp planlagt">Tid for måling</span>') + '</div>';
  if (siste) {
    html += '<div class="hoyde-topp"><p class="hoyde-tall">' + esc(cm(siste.height_cm)) + '<small>cm</small></p>'
      + (forrige ? '<p class="hoyde-endring">' + esc(medFortegn(siste.height_cm - forrige.height_cm)) + ' cm siden ' + esc(datoUtenAar(forrige.measured_on)) + '</p>' : '') + '</div>'
      + '<p class="dempet liten">Målt ' + esc(datoTekst(siste.measured_on)) + '</p>';
    if (S.hoyder.length >= 2) html += hoydeGraf(S.hoyder.slice(0, 8).reverse());
  }
  html += '<p class="dempet liten">Mål stående høyde hjemme én gang i måneden, uten sko, med samme utstyr og omtrent samme tid på dagen.</p>'
    + '<form class="skjema" data-skjema="hoyde" novalidate><div class="to-kol">'
    + '<div class="felt"><label for="hcm">Høyde i cm</label><input id="hcm" name="cm" inputmode="decimal" placeholder="f.eks. 176,5" autocomplete="off" required></div>'
    + '<div class="felt"><label for="hdato">Dato</label><input id="hdato" name="dato" type="date" value="' + esc(idagStr()) + '" max="' + esc(idagStr()) + '" required></div>'
    + '</div>' + skjemafeil()
    + '<button class="knapp" type="submit">' + IKON.linjal + 'Lagre høyde</button></form></section>';
  if (S.hoyder.length) {
    html += '<details class="kort"><summary class="lenkeknapp">Tidligere målinger (' + S.hoyder.length + ')</summary><div class="liste">'
      + S.hoyder.slice(0, 8).map((h, i) => {
        const neste = S.hoyder[i + 1];
        const kanSlette = Date.now() - new Date(h.created_at).getTime() < 7 * DAG_MS;
        return '<div class="rad"><div class="rad-tekst"><span class="navn">' + esc(cm(h.height_cm)) + ' cm</span>'
          + '<span class="under">' + esc(datoTekst(h.measured_on)) + (neste ? ' · ' + esc(medFortegn(h.height_cm - neste.height_cm)) + ' cm' : '') + '</span></div>'
          + (kanSlette ? '<button type="button" class="lenkeknapp" data-handling="slett-hoyde" data-id="' + esc(h.id) + '">Slett</button>' : '')
          + '</div>';
      }).join('')
      + '</div></details>';
  }
  return html;
}

function megForelder() {
  if (!S.barn.length) {
    return '<section class="kort tomt"><p>Kontoen din er ikke koblet til en spiller ennå. Ta kontakt med treneren.</p></section>';
  }
  const tekst = S.sider.samtykke ? md(S.sider.samtykke.body) : '<p>Samtykketeksten er ikke lagt inn ennå.</p>';
  return S.barn.map((b) => {
    const aktive = S.samtykker.filter((c) => c.player_id === b.id && !c.withdrawn_at);
    const gitt = aktive[0];
    const status = gitt
      ? '<span class="merkelapp sone-gronn">Samtykke gitt ' + esc(datoUtenAar(osloDatoStr(new Date(gitt.accepted_at)))) + '</span>'
      : '<span class="merkelapp planlagt">Ikke gitt</span>';
    const knapp = gitt
      ? '<button type="button" class="knapp sekundar" data-handling="samtykke-trekk" data-spiller="' + esc(b.id) + '">Trekk samtykket</button>'
      : '<button type="button" class="knapp" data-handling="samtykke-gi" data-spiller="' + esc(b.id) + '">Jeg samtykker</button>';
    return '<section class="kort"><div class="kort-topp"><h2>Samtykke for ' + esc(b.full_name.split(' ')[0]) + '</h2>' + status + '</div>'
      + '<p class="dempet liten">' + esc(b.full_name) + '</p>'
      + '<details><summary class="lenkeknapp">Les hva samtykket gjelder</summary><div class="tekst-md">' + tekst + '</div></details>'
      + knapp + '</section>';
  }).join('');
}

/* ---------- Hjem og Mer ---------- */

/* ---------- Hjem ---------- */
function appForklaring() {
  const hjemskjerm = ['Tips', 'Legg siden til på Hjem-skjermen, så funker den som en app. På iPhone: Del-knappen i Safari, deretter «Legg til på Hjem-skjerm».'];
  const punkter = {
    spiller: [
      ['Hjem', 'Neste økt øverst, og det trenerne deler: videoer, innlegg og artikler.'],
      ['Denne uka', 'Hele uka med oppmøte og opplegg. Etter økta logger du hvor hard den var, tre ting som var bra og én ting å bli bedre på.'],
      ['Kalender', 'Lagets kalender, og Min kalender der du legger inn skole, annen trening, måltider og når du legger deg.'],
      ['Meg', 'Målene dine, øktene du har logget, belastningen din og høyden din. Bare du og trenerne ser dette.'],
      ['Mer', 'Egentrening med 3D-demoer, treningsbanken, spillmodellen, utviklingsplanen og sesongen 2026.'],
      hjemskjerm
    ],
    forelder: [
      ['Hjem', 'Neste økt, og videoer, innlegg og artikler trenerne deler med laget.'],
      ['Denne uka og Kalender', 'Treninger, kamper og periodene i årshjulet.'],
      ['Meg', 'Her gir eller trekker du samtykke for gutten din.'],
      ['Mer', 'Egentrening, treningsbanken, spillmodellen, utviklingsplanen og sesongen 2026.'],
      hjemskjerm
    ],
    trener: [
      ['Hjem', 'Det du deler under «Del noe nytt», havner øverst i feeden. Lim inn lenker fra TikTok, Instagram, YouTube, Vimeo eller en artikkel.'],
      ['Denne uka og Kalender', 'Det samme som spillerne ser.'],
      ['Trener', 'Koder, logg fra øktene, annen belastning i dag, spillerne med mål og ukeplan, og vekstsoner.'],
      ['Mer', 'Egentrening, treningsbank, spillmodell, utviklingsplan, sesongen 2026 og Meg.'],
      ['Forhåndsvisning', 'På Trener-fanen kan du se siden slik spillerne og foreldrene ser den.']
    ]
  }[S.profil.role] || [];
  return '<details class="kort forklaring"><summary><span class="forklaring-banner"><span class="forklaring-ikon">' + IKON.lyspaere + '</span>'
    + '<span class="forklaring-tittel"><b>Slik bruker du appen</b><small>Trykk for en rask forklaring</small></span>'
    + '<span class="forklaring-pil" aria-hidden="true"></span></span></summary>'
    + '<ul class="forklaring-liste">' + punkter.map(([navn, tekst]) => '<li><strong>' + esc(navn) + '</strong><span>' + esc(tekst) + '</span></li>').join('') + '</ul></details>';
}

function delSkjema() {
  return '<details class="kort del"' + (S.inspirasjon.length ? '' : ' open') + '><summary class="lenkeknapp">Del noe nytt</summary>'
    + '<form class="skjema" data-skjema="inspirasjon" novalidate>'
    + '<div class="felt"><label for="iurl">Lenke</label><input id="iurl" name="url" type="url" inputmode="url" autocomplete="off" placeholder="https://"></div>'
    + '<div class="felt"><label for="ititt">Tittel</label><input id="ititt" name="tittel" maxlength="140" autocomplete="off" placeholder="F.eks. Scanning før mottak"></div>'
    + '<div class="felt"><label for="inotat">Hvorfor er dette verdt å se?</label><textarea id="inotat" name="notat" maxlength="500" rows="3" placeholder="F.eks. Se hvor ofte han ser seg rundt før ballen kommer."></textarea></div>'
    + skjemafeil() + '<button class="knapp" type="submit">Del med laget</button></form></details>';
}

/* Hjem er feeden med det trenerne deler, med neste økt og forklaringen på appen øverst. */
function visHjem() {
  const fornavn = String(S.profil.full_name || '').trim().split(/\s+/)[0] || '';
  const p = periodeFor(S.perioder, idagStr());
  const iDag = p && p.start_date <= idagStr() && idagStr() <= p.end_date;
  const meta = dagInfo(new Date().toISOString()).lang + (iDag ? ' · ' + periodeNavn(p).kort + ' ' + periodeNavn(p).navn : '');
  let html = '<header class="sidehode hjem-hode"><h1>' + (fornavn ? 'Hei, ' + esc(fornavn) : 'Hjem') + '</h1>'
    + '<p class="sidehode-meta">' + esc(meta) + '</p></header>'
    + tavle(nesteOkt(), false)
    + samtaleKort();
  if (personligVisning()) html += loggPaaminnelse();
  html += appForklaring();
  html += '<section class="uke feed-seksjon"><h2>Fra trenerne</h2>';
  if (S.profil.role === 'trener') html += delSkjema();
  html += S.inspirasjon.length
    ? '<div class="feed">' + S.inspirasjon.map(feedKort).join('') + '</div>'
    : '<section class="kort tomt"><p>Her kommer videoer, innlegg og artikler trenerne deler med laget.</p></section>';
  return html + '</section>';
}

function visMer() {
  const ovelserN = ovelser().length;
  const demoer = new Set();
  for (const p of S.programmer) {
    for (const linje of String(p.body || '').split('\n')) {
      const m = linje.trim().match(DEMO_RE);
      if (m && m[1] !== 'fargerop') demoer.add(m[1]);
    }
  }
  const rader = [
    ['egentrening', 'Egentrening', S.programmer.length + ' programmer' + (demoer.size ? ' · ' + demoer.size + ' øvelser i 3D' : ''), MENY_FIGUR.egentrening],
    ['treningsbank', 'Treningsbank', (ovelserN ? ovelserN + ' øvelser' : 'Øvelsene') + ' vi bruker på trening', MENY_FIGUR.treningsbank],
    ['spillmodell', 'Spillmodell', 'Formasjonen og prinsippene våre med og uten ball', MENY_FIGUR.spillmodell],
    ['plan', 'Utviklingsplan 2027', 'Årshjulet fra P4 til sommeren', MENY_FIGUR.plan],
    ['sesong', 'Sesongen 2026', 'Seriegull, gull i OBOS Cup og fire pallplasser til', MENY_FIGUR.sesong]
  ];
  if (S.profil.role !== 'trener' && aktiveSamtaler().length) rader.splice(2, 0, ['samtale', 'Spillersamtale', 'Book tid eller se tiden din', MENY_FIGUR.samtale]);
  if (S.profil.role === 'trener') rader.push(['meg', 'Meg', 'Brukernavn, passord og logg ut', MENY_FIGUR.meg]);
  return '<header class="sidehode"><h1>Mer</h1></header><nav class="meny-liste" aria-label="Mer">'
    + rader.map(([rute, navn, tekst, figur]) => '<a class="meny-rad" href="#/' + rute + '"><span class="meny-figur">' + figur + '</span>'
      + '<span class="meny-tekst"><b>' + esc(navn) + '</b><span>' + esc(tekst) + '</span></span><span class="chevron" aria-hidden="true"></span></a>').join('')
    + '</nav>';
}

/* ---------- Spillersamtaler ---------- */

/*
 * Treneren har en runde med faste tider (samtaler og samtale_tider). Spillerne booker selv,
 * først til mølla, eller svarer at de heller vil ha annen dag eller telefon (samtale_svar).
 * Spillere og foreldre får bare vite om en tid er ledig og hvilken som er deres
 * (samtale_tider_status i databasen). Bare treneren ser hvem som har hvilken tid.
 * Spillerne kan ikke booke før treneren har åpnet påmeldingen.
 */
const SAMTALE_VALG = { annen_dag: 'Annen dag', telefon: 'Telefon eller video', annet: 'Annet' };

function tiderFor(runde, kilde) {
  return (kilde || S.samtaleTider).filter((t) => t.samtale_id === runde.id)
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
}

/* Runder med minst én tid som ikke er passert, den første først. */
function aktiveSamtaler() {
  const naa = Date.now();
  return S.samtaler
    .filter((r) => tiderFor(r).some((t) => new Date(t.ends_at).getTime() > naa))
    .sort((a, b) => new Date(tiderFor(a)[0].starts_at) - new Date(tiderFor(b)[0].starts_at));
}

function samtaleDag(runde) {
  const tider = tiderFor(runde);
  return tider.length ? dagInfo(tider[0].starts_at).lang : '';
}

function samtaleSted(runde) {
  return runde.location ? ' · ' + runde.location : '';
}

/* Spillerens egen tid og svar i en runde. For en forelder: barnets. */
function mittSamtaleSvar(runde) {
  return {
    tid: tiderFor(runde).find((t) => t.min) || null,
    svar: S.samtaleSvar.find((s) => s.samtale_id === runde.id) || null
  };
}

/* Setter inn pauser der det er et hull mellom to tider. */
function tiderMedPauser(tider) {
  const ut = [];
  tider.forEach((t, i) => {
    const forrige = tider[i - 1];
    if (forrige && new Date(t.starts_at) > new Date(forrige.ends_at)) {
      ut.push({ pause: true, starts_at: forrige.ends_at, ends_at: t.starts_at });
    }
    ut.push(t);
  });
  return ut;
}

/* Kort på Hjem og Denne uka: book tid, eller tiden du har. */
function samtaleKort() {
  const rolle = S.profil.role;
  if (rolle !== 'spiller' && rolle !== 'forelder') return '';
  return aktiveSamtaler().map((r) => {
    const { tid, svar } = mittSamtaleSvar(r);
    if (tid) {
      return '<section class="kort uthevet"><p class="overlinje">' + esc(r.title) + '</p>'
        + '<p><strong>' + (rolle === 'spiller' ? 'Din tid: ' : 'Tiden til gutten din: ')
        + esc(dagInfo(tid.starts_at).lang.toLowerCase() + ' kl. ' + tidTekst(tid)) + '</strong></p>'
        + (r.location ? '<p class="dempet liten">' + esc(r.location) + '</p>' : '')
        + '<a class="lenkeknapp" href="#/samtale">' + (rolle === 'spiller' && r.apen ? 'Se eller bytt tid' : 'Se samtalen') + '</a></section>';
    }
    if (svar) {
      return '<section class="kort"><p class="overlinje">' + esc(r.title) + '</p>'
        + '<p><strong>' + (rolle === 'spiller' ? 'Du har svart: ' : 'Svar: ') + esc(SAMTALE_VALG[svar.valg] || svar.valg) + '</strong></p>'
        + '<p class="dempet liten">Treneren tar kontakt for å avtale.</p>'
        + '<a class="lenkeknapp" href="#/samtale">Se samtalen</a></section>';
    }
    if (!r.apen || rolle !== 'spiller') return '';
    const tider = tiderFor(r);
    const ledige = tider.filter((t) => t.ledig).length;
    return '<section class="kort uthevet"><p class="overlinje">' + esc(r.title) + '</p>'
      + '<p><strong>Book tid til samtalen</strong></p>'
      + '<p class="dempet liten">' + esc(samtaleDag(r) + samtaleSted(r)) + '. '
      + (ledige ? ledige + ' av ' + tider.length + ' tider er ledige. Først til mølla.' : 'Alle tidene er tatt. Si fra hva som passer.') + '</p>'
      + '<a class="knapp liten-knapp" href="#/samtale">' + (ledige ? 'Book tid' : 'Svar her') + '</a></section>';
  }).join('');
}

function visSamtale() {
  if (S.profil.role === 'trener') return visSamtaleTrener();
  const forelder = S.profil.role === 'forelder';
  const html = '<header class="sidehode"><h1>' + (forelder ? 'Samtale med treneren' : 'Book tid') + '</h1><p class="sidehode-meta">Spillersamtale</p></header>';
  if (S.samtaleFeil) return html + '<section class="kort tomt"><p>Fikk ikke hentet tidene. Last siden på nytt.</p></section>';
  const runder = aktiveSamtaler();
  if (!runder.length) return html + '<section class="kort tomt"><p>Det er ingen samtaler å booke akkurat nå.</p></section>';
  return html + runder.map(forelder ? samtaleForelder : samtaleSpiller).join('');
}

function samtaleInfo(r) {
  return '<section class="kort"><h2>' + esc(r.title) + '</h2>'
    + '<p class="sidehode-meta">' + esc(samtaleDag(r) + samtaleSted(r)) + '</p>'
    + (r.details ? '<p>' + esc(r.details) + '</p>' : '') + '</section>';
}

function samtaleSpiller(r) {
  const { tid, svar } = mittSamtaleSvar(r);
  /* I forhåndsvisningen ser treneren hvordan det blir når påmeldingen er åpen. */
  const apen = r.apen || Boolean(UI.visSom);
  const tider = tiderFor(r);
  const ledige = tider.filter((t) => t.ledig).length;
  let html = samtaleInfo(r);
  if (UI.visSom && !r.apen) html += '<p class="varsel ok">Påmeldingen er stengt. Slik ser det ut for spillerne når du har åpnet den.</p>';
  if (tid) {
    html += '<section class="kort uthevet"><p class="overlinje">Din tid</p>'
      + '<p class="tid-stor">' + esc(tidTekst(tid)) + '</p>'
      + '<p><strong>' + esc(dagInfo(tid.starts_at).lang) + '</strong>' + esc(samtaleSted(r)) + '</p>'
      + (apen
        ? '<p class="dempet liten">Vil du bytte, trykker du på en annen ledig tid under.</p>'
          + '<button type="button" class="lenkeknapp" data-handling="avbestill-samtale" data-samtale="' + esc(r.id) + '">Gi fra meg tiden</button>'
        : '<p class="dempet liten">Må du endre noe, send en melding til treneren.</p>')
      + '</section>';
  } else if (svar) {
    html += '<section class="kort uthevet"><p class="overlinje">Ditt svar</p>'
      + '<p><strong>' + esc(SAMTALE_VALG[svar.valg] || svar.valg) + '</strong></p>'
      + (svar.merknad ? '<p>' + esc(svar.merknad) + '</p>' : '')
      + '<p class="dempet liten">Treneren tar kontakt for å avtale.'
      + (apen && ledige ? ' Vil du heller ha en av tidene ' + esc(samtaleDag(r).toLowerCase()) + ', velger du en ledig tid under.' : '') + '</p></section>';
  }
  if (!apen) {
    if (!tid && !svar) {
      html += '<section class="kort tomt"><p><strong>Påmeldingen åpner snart</strong></p>'
        + '<p class="dempet liten">Du får beskjed i Hoopit når du kan booke.</p></section>';
    }
    return html;
  }
  html += '<section class="uke"><div class="ukehode"><h2>Velg tid</h2><span>'
    + (ledige ? ledige + ' av ' + tider.length + ' ledige' : 'Alle er tatt') + '</span></div>'
    + '<div class="liste">' + tiderMedPauser(tider).map(samtaleRad).join('') + '</div>'
    + (ledige ? '<p class="dempet liten">Først til mølla. Tar noen tiden rett før deg, får du beskjed og kan velge en annen.</p>' : '')
    + '</section>';
  const skjema = samtaleAnnenSkjema(r, svar, tid);
  html += tid || svar
    ? '<details class="kort del"><summary class="lenkeknapp">' + (tid ? 'Passer det ikke likevel?' : 'Endre svaret') + '</summary>' + skjema + '</details>'
    : '<section class="kort"><h2>Passer ikke?</h2><p class="dempet liten">'
      + (ledige ? 'Passer ingen av tidene' : 'Er alle tidene tatt') + '? Si hva som passer, så avtaler treneren med deg.</p>' + skjema + '</section>';
  return html;
}

function samtaleRad(t) {
  const tid = '<span class="tid">' + esc(tidTekst(t)) + '</span>';
  if (t.pause) return '<div class="rad samtale-tid pause">' + tid + '<span class="rad-tekst"><span class="under">Pause</span></span></div>';
  if (t.min) {
    return '<div class="rad samtale-tid min">' + tid + '<span class="rad-tekst"><span class="navn">Din tid</span></span>'
      + '<span class="merkelapp sone-gronn">Booket</span></div>';
  }
  if (!t.ledig) return '<div class="rad samtale-tid tatt">' + tid + '<span class="rad-tekst"><span class="under">Opptatt</span></span></div>';
  return '<button type="button" class="rad samtale-tid ledig" data-handling="book-samtale" data-id="' + esc(t.id) + '">' + tid
    + '<span class="rad-tekst"><span class="under">Ledig</span></span><span class="merkelapp velg">Book</span></button>';
}

function samtaleAnnenSkjema(r, svar, tid) {
  const id = 'smerknad-' + r.id;
  return '<form class="skjema" data-skjema="samtale-annen" novalidate><input type="hidden" name="samtale" value="' + esc(r.id) + '">'
    + '<fieldset class="felt"><legend>Hva passer best?</legend><div class="valg-rad">' + valgknapper('valg', SAMTALE_VALG, svar ? svar.valg : '') + '</div></fieldset>'
    + '<div class="felt"><label for="' + esc(id) + '">Når passer det? (valgfritt)</label><input id="' + esc(id) + '" name="merknad" maxlength="300" autocomplete="off"'
    + ' placeholder="F.eks. tirsdag etter trening" value="' + esc(svar && svar.merknad ? svar.merknad : '') + '"></div>'
    + (tid ? '<p class="dempet liten">Da gir du fra deg tiden ' + esc(tidTekst(tid)) + '.</p>' : '')
    + skjemafeil() + '<button class="knapp sekundar" type="submit">Send svar</button></form>';
}

function samtaleForelder(r) {
  const mine = tiderFor(r).filter((t) => t.min);
  const svar = S.samtaleSvar.filter((s) => s.samtale_id === r.id);
  let html = samtaleInfo(r);
  if (mine.length) {
    html += '<section class="kort uthevet"><p class="overlinje">Tiden til gutten din</p>'
      + mine.map((t) => '<p class="tid-stor">' + esc(tidTekst(t)) + '</p><p><strong>' + esc(dagInfo(t.starts_at).lang) + '</strong>' + esc(samtaleSted(r)) + '</p>').join('')
      + '</section>';
  } else if (svar.length) {
    html += '<section class="kort"><p class="overlinje">Gutten din har svart</p>'
      + svar.map((s) => '<p><strong>' + esc(SAMTALE_VALG[s.valg] || s.valg) + '</strong>' + (s.merknad ? ': ' + esc(s.merknad) : '') + '</p>').join('')
      + '<p class="dempet liten">Treneren tar kontakt for å avtale.</p></section>';
  } else {
    html += '<section class="kort tomt"><p>' + (r.apen
      ? 'Gutten din har ikke booket tid ennå. Spillerne booker selv i appen.'
      : 'Påmeldingen er ikke åpnet ennå. Spillerne booker selv i appen når den åpner.') + '</p></section>';
  }
  return html;
}

/* Treneren: hvem som har booket, hvem som har valgt annen løsning, og hvem som ikke har svart. */
function samtaleTall(r) {
  const t = S.trener;
  const tider = tiderFor(r, t.samtaleTider || []);
  const svar = S.samtaleSvar.filter((s) => s.samtale_id === r.id);
  const medTid = new Set(tider.filter((x) => x.player_id).map((x) => x.player_id));
  const medSvar = new Set(svar.map((s) => s.player_id));
  const aktive = t.spillere.filter((s) => s.active);
  return {
    tider,
    svar,
    medTid,
    medSvar,
    aktive,
    ikkeSvart: aktive.filter((s) => !medTid.has(s.id) && !medSvar.has(s.id))
  };
}

function samtaleTrenerKort() {
  if (!S.trener) return '';
  return aktiveSamtaler().map((r) => {
    const n = samtaleTall(r);
    return '<section class="kort uthevet"><div class="kort-topp"><p class="overlinje">' + esc(r.title) + '</p>'
      + (r.apen ? '<span class="merkelapp sone-gronn">Åpen</span>' : '<span class="merkelapp">Stengt</span>') + '</div>'
      + '<p><strong>' + esc(samtaleDag(r)) + ': ' + n.medTid.size + ' av ' + n.tider.length + ' tider booket</strong></p>'
      + '<p class="dempet liten">' + n.svar.length + ' annen løsning · ' + n.ikkeSvart.length + ' har ikke svart</p>'
      + '<a class="knapp liten-knapp" href="#/samtale">' + (r.apen ? 'Se oversikten' : 'Åpne påmeldingen') + '</a></section>';
  }).join('');
}

/* Fornavn, med forbokstav i etternavnet når flere har samme fornavn. */
function kortNavn(id, aktive) {
  const s = aktive.find((x) => x.id === id);
  if (!s) return spillerNavn(id);
  const deler = s.full_name.trim().split(/\s+/);
  const like = aktive.filter((x) => x.full_name.trim().split(/\s+/)[0] === deler[0]).length;
  return like > 1 && deler.length > 1 ? deler[0] + ' ' + deler[deler.length - 1].charAt(0) + '.' : deler[0];
}

function samtaleTimeplanTekst(r, n) {
  const sted = r.location ? ', ' + r.location.charAt(0).toLowerCase() + r.location.slice(1) : '';
  const linjer = ['Timeplan for samtalene ' + samtaleDag(r).toLowerCase() + sted + ':', ''];
  tiderMedPauser(n.tider).forEach((x) => {
    linjer.push(tidTekst(x) + '  ' + (x.pause ? 'Pause' : x.player_id ? kortNavn(x.player_id, n.aktive) : 'Ledig'));
  });
  linjer.push('', 'Har du ikke fått tid, tar jeg kontakt for å avtale.');
  return linjer.join('\n');
}

function visSamtaleTrener() {
  let html = '<div class="overskrift"><p class="overlinje">Bare for trenere</p><h1>Spillersamtaler</h1></div>';
  if (!S.trener) return html + '<section class="kort tomt"><p>Laster …</p></section>';
  if (S.samtaleFeil) return html + '<section class="kort tomt"><p>Fikk ikke hentet samtalene. Last siden på nytt.</p></section>';
  const runder = aktiveSamtaler();
  if (!runder.length) return html + '<section class="kort tomt"><p>Ingen kommende samtaler.</p></section>';
  return html + runder.map(samtaleTrener).join('');
}

function samtaleTrener(r) {
  const n = samtaleTall(r);
  let html = '<section class="kort"><div class="kort-topp"><p class="overlinje">' + esc(samtaleDag(r) + samtaleSted(r)) + '</p>'
    + (r.apen ? '<span class="merkelapp sone-gronn">Åpen</span>' : '<span class="merkelapp">Stengt</span>') + '</div>'
    + '<h2>' + esc(r.title) + '</h2>'
    + '<p class="dempet liten">' + (r.apen
      ? 'Spillerne kan booke, bytte og svare nå.'
      : 'Spillerne ser «Påmeldingen åpner snart» til du åpner. Åpne når du sender meldingen i Hoopit.') + '</p>'
    + '<button type="button" class="knapp' + (r.apen ? ' sekundar' : '') + '" data-handling="samtale-apen" data-id="' + esc(r.id) + '" data-apen="' + (r.apen ? 'nei' : 'ja') + '">'
    + (r.apen ? 'Steng påmeldingen' : 'Åpne påmeldingen') + '</button></section>';

  html += '<div class="tall-rad"><div><b>' + n.medTid.size + '/' + n.tider.length + '</b><span>har booket</span></div>'
    + '<div><b>' + n.svar.length + '</b><span>annen løsning</span></div>'
    + '<div><b>' + n.ikkeSvart.length + '</b><span>ikke svart</span></div></div>';

  html += '<section class="uke"><h2>Timeplan</h2><div class="liste">' + tiderMedPauser(n.tider).map((x) => {
    const tid = '<span class="tid">' + esc(tidTekst(x)) + '</span>';
    if (x.pause) return '<div class="rad samtale-tid pause">' + tid + '<span class="rad-tekst"><span class="under">Pause</span></span></div>';
    if (!x.player_id) return '<div class="rad samtale-tid tom">' + tid + '<span class="rad-tekst"><span class="under">Ledig</span></span></div>';
    return '<div class="rad samtale-tid">' + tid + '<span class="rad-tekst"><span class="navn">' + esc(spillerNavn(x.player_id)) + '</span></span>'
      + '<button type="button" class="lenkeknapp" data-handling="samtale-frigjor" data-id="' + esc(x.id) + '">Frigjør</button></div>';
  }).join('') + '</div></section>';

  const kandidater = n.aktive.filter((s) => !n.medTid.has(s.id));
  const ledige = n.tider.filter((x) => !x.player_id);
  if (kandidater.length && ledige.length) {
    html += '<section class="kort"><h2>Sett inn en spiller</h2>'
      + '<p class="dempet liten">For eksempel en som har ringt deg. Virker også når påmeldingen er stengt.</p>'
      + '<form class="skjema" data-skjema="samtale-sett-inn" novalidate>'
      + '<div class="felt"><label for="sispiller">Spiller</label><select id="sispiller" name="spiller"><option value="">Velg spiller</option>'
      + kandidater.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.full_name) + (n.medSvar.has(s.id) ? ' (annen løsning)' : '') + '</option>').join('')
      + '</select></div>'
      + '<div class="felt"><label for="sitid">Tid</label><select id="sitid" name="tid"><option value="">Velg tid</option>'
      + ledige.map((x) => '<option value="' + esc(x.id) + '">' + esc(tidTekst(x)) + '</option>').join('')
      + '</select></div>'
      + skjemafeil() + '<button class="knapp sekundar" type="submit">Sett inn</button></form></section>';
  }

  const svar = n.svar.slice().sort((a, b) => spillerNavn(a.player_id).localeCompare(spillerNavn(b.player_id), 'nb'));
  html += '<section class="uke"><h2>Annen løsning</h2>' + (svar.length
    ? '<div class="liste">' + svar.map((s) => '<div class="rad"><div class="rad-tekst"><span class="navn">' + esc(spillerNavn(s.player_id)) + '</span>'
      + '<span class="under">' + esc((SAMTALE_VALG[s.valg] || s.valg) + (s.merknad ? ': ' + s.merknad : '')) + '</span></div>'
      + '<button type="button" class="lenkeknapp" data-handling="samtale-fjern-svar" data-samtale="' + esc(r.id) + '" data-spiller="' + esc(s.player_id) + '">Fjern</button></div>').join('') + '</div>'
    : '<section class="kort tomt"><p class="dempet">Ingen har valgt annen løsning.</p></section>') + '</section>';

  html += '<section class="uke"><h2>Ikke svart</h2>' + (n.ikkeSvart.length
    ? '<div class="liste">' + n.ikkeSvart.map((s) => '<div class="rad"><div class="rad-tekst"><span class="navn">' + esc(s.full_name) + '</span></div></div>').join('') + '</div>'
    : '<section class="kort tomt"><p class="dempet">Alle har svart.</p></section>') + '</section>';

  const tekstId = 'stekst-' + r.id;
  html += '<section class="kort"><h2>Timeplan til Hoopit</h2>'
    + '<div class="felt"><label for="' + esc(tekstId) + '">Kopier og lim inn i Hoopit</label><textarea id="' + esc(tekstId) + '" readonly rows="8">'
    + esc(samtaleTimeplanTekst(r, n)) + '</textarea></div>'
    + '<button type="button" class="knapp sekundar" data-handling="kopier" data-kilde="' + esc(tekstId) + '">Kopier timeplanen</button></section>';
  return html;
}

/* Kjører en endring, henter tidene på nytt uansett utfall, og viser resultatet øverst. */
async function samtaleHandling(arbeid, takk) {
  await utfor(async () => {
    let feil = null;
    try {
      await arbeid();
    } catch (e) {
      if (e instanceof ApiFeil && e.status === 401) throw e;
      feil = e;
    }
    await lastSamtaler();
    UI.melding = feil ? '' : takk;
    tegn();
    window.scrollTo(0, 0);
    if (feil) alertFeil(feiltekst(feil));
  });
}

async function bookSamtale(el) {
  const t = S.samtaleTider.find((x) => x.id === el.dataset.id);
  if (!t || !t.ledig) return;
  const har = S.samtaleTider.find((x) => x.samtale_id === t.samtale_id && x.min);
  if (har && !window.confirm('Bytte fra ' + tidTekst(har) + ' til ' + tidTekst(t) + '?')) return;
  const takk = 'Du har fått ' + dagInfo(t.starts_at).lang.toLowerCase() + ' kl. ' + tidTekst(t) + '. Vi ses!';
  if (UI.visSom) {
    S.samtaleTider = S.samtaleTider.map((x) => {
      if (x.id === t.id) return Object.assign({}, x, { ledig: false, min: true });
      if (x.samtale_id === t.samtale_id && x.min) return Object.assign({}, x, { ledig: true, min: false });
      return x;
    });
    S.samtaleSvar = S.samtaleSvar.filter((s) => s.samtale_id !== t.samtale_id);
    UI.melding = 'Forhåndsvisning: tiden er ikke booket.';
    tegn();
    window.scrollTo(0, 0);
    return;
  }
  el.disabled = true;
  await samtaleHandling(() => api.rest('rpc/book_samtaletid', { metode: 'POST', kropp: { p_tid: t.id } }), takk);
}

/* ---------- Egentrening ---------- */

function visEgentrening() {
  const id = ruteParam('id');
  if (id) return visProgram(id);
  let html = '<header class="sidehode"><h1>Egentrening</h1><p class="sidehode-meta">Opplegg du kan gjøre alene eller med en makker. Trykk på et program for hele økta.</p></header>';
  if (!S.programmer.length) return html + '<section class="kort tomt"><p>Programmene kommer her.</p></section>';
  const grupper = PROGRAM_GRUPPER.filter(([k]) => S.programmer.some((p) => p.category === k));
  const valgt = grupper.some(([k]) => k === UI.programFilter) ? UI.programFilter : 'alle';
  html += '<div class="chips" role="group" aria-label="Vis programmer">'
    + filterChip('program', 'alle', 'Alle', S.programmer.length, valgt)
    + grupper.map(([k, navn]) => filterChip('program', k, navn, S.programmer.filter((p) => p.category === k).length, valgt)).join('') + '</div>';
  for (const [kat, navn] of grupper) {
    if (valgt !== 'alle' && valgt !== kat) continue;
    html += '<section class="uke"><h2>' + esc(navn) + '</h2><div class="programliste">'
      + S.programmer.filter((p) => p.category === kat).map(programBoks).join('') + '</div></section>';
  }
  return html;
}

function visProgram(id) {
  const p = S.programmer.find((x) => x.id === id);
  if (!p) return '<header class="sidehode"><h1>Fant ikke programmet</h1></header><a class="knapp sekundar" href="#/egentrening">Til egentrening</a>';
  const gruppe = (PROGRAM_GRUPPER.find(([k]) => k === p.category) || [null, 'Annet'])[1];
  const antall = antallDemoer(p.body);
  const brikker = [];
  if (p.minutes) brikker.push('<span class="info-brikke">' + IKON.klokke + p.minutes + ' min</span>');
  brikker.push('<span class="info-brikke">' + esc(gruppe) + '</span>');
  if (antall) brikker.push('<span class="info-brikke lys">' + IKON.spill + antall + (antall === 1 ? ' øvelse' : ' øvelser') + ' i 3D</span>');
  return '<header class="program-hode">' + katMerke(p.category, true) + '<h1>' + esc(p.title) + '</h1>'
    + '<div class="info-brikker">' + brikker.join('') + '</div>'
    + (p.summary ? '<p class="sidehode-meta">' + esc(p.summary) + '</p>' : '') + '</header>'
    + (p.purpose ? '<section class="kort tips"><h2>Hensikt</h2><p>' + esc(p.purpose) + '</p></section>' : '')
    + '<section class="kort tekst-md program">' + md(p.body) + '</section>'
    + '<a class="knapp sekundar" href="#/egentrening">Alle programmer</a>';
}

/* ---------- 3D-demoer ---------- */

const DEMO = { motor: null, spec: {}, aapen: null };

function lastDemoMotor() {
  if (window.Demo3D) return Promise.resolve();
  if (!DEMO.motor) {
    DEMO.motor = new Promise((ok, feil) => {
      const s = document.createElement('script');
      s.src = DEMO_MOTOR;
      s.onload = () => ok();
      s.onerror = () => {
        DEMO.motor = null;
        s.remove();
        feil(new Error('Fikk ikke lastet 3D-visningen. Sjekk nettet og prøv igjen.'));
      };
      document.head.appendChild(s);
    });
  }
  return DEMO.motor;
}

/* Åpner demoen over siden. Tilbake-knappen på mobilen lukker den (egen historikk-oppføring). */
async function apneDemo(id, knapp) {
  if (DEMO.aapen || !id) return;
  const feil = knapp && knapp.nextElementSibling && knapp.nextElementSibling.classList.contains('demo-feil') ? knapp.nextElementSibling : null;
  if (feil) feil.remove();
  if (knapp) knapp.disabled = true;
  try {
    if (!DEMO.spec[id]) {
      const rader = await api.rest('demos?select=id,title,spec&id=eq.' + encodeURIComponent(id));
      if (!rader || !rader[0]) throw new Error('Fant ikke demoen.');
      DEMO.spec[id] = rader[0].spec;
    }
    await lastDemoMotor();
  } catch (e) {
    if (knapp) {
      knapp.disabled = false;
      const p = document.createElement('p');
      p.className = 'varsel feil demo-feil';
      p.textContent = feiltekst(e);
      knapp.after(p);
    }
    return;
  }
  if (knapp) knapp.disabled = false;
  const lag = document.createElement('div');
  lag.className = 'demo-lag';
  lag.setAttribute('role', 'dialog');
  lag.setAttribute('aria-modal', 'true');
  lag.setAttribute('aria-label', DEMO.spec[id].title || 'Øvelse');
  const indre = document.createElement('div');
  indre.className = 'demo-lag-indre';
  lag.appendChild(indre);
  document.body.appendChild(lag);
  document.body.classList.add('demo-apen');
  DEMO.aapen = { lag, spiller: null };
  history.pushState({ demo: id }, '', location.href);
  DEMO.aapen.spiller = window.Demo3D.vis(indre, DEMO.spec[id], { lukk: () => history.back() });
}

function lukkDemo() {
  const a = DEMO.aapen;
  if (!a) return;
  DEMO.aapen = null;
  try {
    if (a.spiller && a.spiller.stopp) a.spiller.stopp();
  } catch (e) {
    /* lukkes uansett */
  }
  a.lag.remove();
  document.body.classList.remove('demo-apen');
}

/* ---------- Treningsbank ---------- */

/*
 * Øvelsene ligger i pages med slug treningsbank, som markdown med én ## per øvelse:
 * «## Øvelse 07 – 1v1 feilvendt». Linjene **Type:**, **Bane:**, **Video:** og **Lenke:**
 * blir overlinje, undertekst og knapp. Første avsnitt («Vi trener …») blir ingressen.
 * I «Opplegg» på en økt blir «Øvelse 07» en lenke til øvelsen.
 */
const OVELSE_META = /^\*\*(Type|Bane|Video|Lenke):\*\*\s*(.+)$/i;

function ovelser() {
  const side = S.sider && S.sider.treningsbank;
  if (!side || !side.body) return [];
  const liste = [];
  for (const d of seksjoner(side.body)) {
    const m = d.tittel.match(/^Øvelse\s+(\d{1,3})\s*[–-]\s*(.+)$/i);
    if (!m) continue;
    const meta = {};
    const rest = [];
    for (const linje of d.tekst.split('\n')) {
      const t = linje.trim().match(OVELSE_META);
      if (t) meta[t[1].toLowerCase()] = t[2].trim();
      else rest.push(linje);
    }
    const tekst = rest.join('\n').trim();
    const forste = (tekst.split(/\n\s*\n/)[0] || '').trim();
    const ingress = forste && !/^[-*|#]/.test(forste) ? forste : '';
    liste.push({
      nr: m[1].padStart(2, '0'), navn: m[2].trim(), type: meta.type || '', bane: meta.bane || '',
      video: meta.video || '', lenke: meta.lenke || '', ingress,
      tekst: ingress ? tekst.slice(forste.length).trim() : tekst
    });
  }
  return liste.sort((a, b) => Number(a.nr) - Number(b.nr));
}

/* ---------- Treningsbank ---------- */
function visTreningsbank() {
  const liste = ovelser();
  const nr = ruteParam('nr');
  if (nr) return visOvelse(liste, nr);
  let html = '<header class="sidehode"><h1>Treningsbank</h1><p class="sidehode-meta">Øvelsene vi bruker på trening. Trykk på en øvelse for å se hvordan den gjøres.</p></header>';
  if (!liste.length) return html + '<section class="kort tomt"><p>Øvelsene kommer her.</p></section>';
  const typer = [...new Set(liste.map((o) => o.type).filter(Boolean))];
  const valgt = typer.includes(UI.ovelseFilter) ? UI.ovelseFilter : 'alle';
  if (typer.length > 1) {
    html += '<div class="chips" role="group" aria-label="Vis øvelser">'
      + filterChip('ovelse', 'alle', 'Alle', liste.length, valgt)
      + typer.map((t) => filterChip('ovelse', t, t, liste.filter((o) => o.type === t).length, valgt)).join('') + '</div>';
  }
  const vist = valgt === 'alle' ? liste : liste.filter((o) => o.type === valgt);
  return html + '<div class="ovelse-liste">' + vist.map((o) => '<a class="ovelse-rad" href="#/treningsbank?nr=' + esc(o.nr) + '">'
    + '<span class="ovelse-nr" aria-hidden="true">' + esc(o.nr) + '</span>'
    + '<span class="ovelse-tekst"><b><span class="skjult">Øvelse ' + esc(o.nr) + ': </span>' + esc(o.navn) + '</b>'
    + '<span>' + (o.type ? '<em>' + esc(o.type) + '</em>' + (o.ingress || o.bane ? ' · ' : '') : '') + esc((o.ingress || o.bane || '').replace(/\s*\n\s*/g, ' ')) + '</span></span>'
    + '<span class="chevron" aria-hidden="true"></span></a>').join('') + '</div>';
}

function visOvelse(liste, nr) {
  const o = liste.find((x) => x.nr === String(nr).padStart(2, '0'));
  if (!o) return '<header class="sidehode"><h1>Fant ikke øvelsen</h1></header><a class="knapp sekundar" href="#/treningsbank">Til treningsbanken</a>';
  const url = (o.video || o.lenke).match(/https?:\/\/[^\s)<>"]+/);
  const brikker = [];
  if (o.type) brikker.push('<span class="info-brikke">' + esc(o.type) + '</span>');
  if (o.bane) brikker.push('<span class="info-brikke">' + IKON.bane + esc(o.bane) + '</span>');
  return '<header class="ovelse-hode"><span class="ovelse-nr" aria-hidden="true">' + esc(o.nr) + '</span>'
    + '<h1><span class="skjult">Øvelse ' + esc(o.nr) + ': </span>' + esc(o.navn) + '</h1>'
    + (brikker.length ? '<div class="info-brikker">' + brikker.join('') + '</div>' : '') + '</header>'
    + (o.ingress ? '<section class="kort tips"><h2>Dette trener vi</h2><p>' + mdInline(esc(o.ingress.replace(/\s*\n\s*/g, ' '))) + '</p></section>' : '')
    + (o.tekst ? '<section class="kort tekst-md program">' + tenkPa(md(o.tekst)) + '</section>' : '')
    + (url ? '<a class="knapp" href="' + esc(url[0]) + '" target="_blank" rel="noopener noreferrer">' + IKON.spill + (o.video ? 'Se videoen' : 'Åpne lenken') + '</a>' : '')
    + '<a class="knapp sekundar" href="#/treningsbank">Alle øvelser</a>';
}

/* «Øvelse 07» i opplegget blir en lenke til øvelsen, når den finnes i treningsbanken. */
function lenkOvelser(html) {
  const finnes = new Set(ovelser().map((o) => o.nr));
  if (!finnes.size) return html;
  return html.replace(/(Øvelse) (\d{2})\b/gi, (hel, ord, n) => (finnes.has(n) ? '<a href="#/treningsbank?nr=' + n + '">' + hel + '</a>' : hel));
}

/* Opplegget skrives ofte med én del per linje. Er det ikke markdown, blir hver linje et eget punkt. */
function oppleggHtml(tekst) {
  const linjer = String(tekst || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const erMarkdown = linjer.some((l) => /^([-*]\s|#{2,3}\s|\|)/.test(l));
  const html = erMarkdown || linjer.length < 2 ? md(tekst) : '<ul>' + linjer.map((l) => '<li>' + mdInline(esc(l)) + '</li>').join('') + '</ul>';
  return lenkOvelser(html);
}

/* ---------- Feed: det trenerne deler ---------- */

/* Kilde, knappetekst og innebygd spiller for en delt lenke. Spilleren lastes først når noen trykker på videoen. */
function kildeFor(url) {
  let u = null;
  try {
    u = new URL(url);
  } catch (e) {
    return { navn: 'Lenke', type: 'lenke', handling: 'lenken', bilde: null, innbygg: null, format: '' };
  }
  const vert = u.hostname.replace(/^(www|m)\./, '');
  const sti = u.pathname;
  if (vert === 'youtu.be' || vert.endsWith('youtube.com')) {
    const treff = sti.match(/^\/(?:shorts|embed|live)\/([\w-]+)/);
    const id = vert === 'youtu.be' ? sti.slice(1).split('/')[0] : (u.searchParams.get('v') || (treff && treff[1]) || '');
    const gyldig = /^[\w-]{6,20}$/.test(id);
    return {
      navn: 'YouTube', type: 'youtube', handling: 'videoen',
      bilde: gyldig ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : null,
      innbygg: gyldig ? 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0' : null,
      format: sti.startsWith('/shorts/') ? 'staaende' : 'bred'
    };
  }
  if (vert.endsWith('vimeo.com')) {
    const m = sti.match(/^\/(?:video\/)?(\d+)(?:\/([0-9a-f]{6,}))?/);
    const h = (m && m[2]) || u.searchParams.get('h') || '';
    return {
      navn: 'Vimeo', type: 'vimeo', handling: 'videoen', bilde: null,
      innbygg: m ? 'https://player.vimeo.com/video/' + m[1] + '?autoplay=1&dnt=1' + (/^[0-9a-f]+$/.test(h) ? '&h=' + h : '') : null,
      format: 'bred'
    };
  }
  if (vert.endsWith('tiktok.com')) {
    const m = sti.match(/\/video\/(\d+)/);
    return {
      navn: 'TikTok', type: 'tiktok', handling: 'videoen', bilde: null,
      innbygg: m ? 'https://www.tiktok.com/player/v1/' + m[1] + '?autoplay=1&rel=0' : null,
      format: 'staaende'
    };
  }
  if (vert.endsWith('instagram.com')) {
    const m = sti.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)/);
    const type = m ? (m[1].startsWith('reel') ? 'reel' : m[1]) : '';
    return {
      navn: 'Instagram', type: 'instagram', handling: 'innlegget', bilde: null,
      innbygg: m ? 'https://www.instagram.com/' + type + '/' + m[2] + '/embed/captioned/' : null,
      format: type === 'p' ? 'insta' : 'staaende'
    };
  }
  return { navn: vert, type: 'artikkel', handling: 'lenken', bilde: null, innbygg: null, format: '' };
}

function erVideo(k) {
  return ['youtube', 'vimeo', 'tiktok', 'instagram'].includes(k.type);
}

function feedHode(kilde, tidspunkt) {
  return '<header class="feed-hode"><img src="img/kolbotn-logo.png" alt="" width="26" height="32">'
    + '<span><b>Trenerne i TG1</b><span>' + esc(kilde + ' · ' + datoUtenAar(osloDatoStr(new Date(tidspunkt)))) + '</span></span></header>';
}

/* Sider en beskjed i feeden kan lenke til. Samme mønster som i databasen. */
const RUTE_RE = /^[a-z]+(\?[a-z0-9=&_.-]+)?$/;
const RUTE_NAVN = { egentrening: 'Egentrening', treningsbank: 'Treningsbank', kalender: 'Kalender', uke: 'Denne uka', spillmodell: 'Spillmodell', plan: 'Utviklingsplan 2027', mer: 'Mer', meg: 'Meg', samtale: 'Spillersamtale', sesong: 'Sesongen 2026' };

/* Beskjed fra trenerne: bilde, tekst og en knapp til en side i appen. */
function beskjedKort(i) {
  const rute = i.route && RUTE_RE.test(i.route) && RUTE_NAVN[i.route.split('?')[0]] ? i.route : '';
  const handlinger = S.profil.role === 'trener'
    ? '<div class="feed-handlinger"><button type="button" class="lenkeknapp" data-handling="slett-inspirasjon" data-id="' + esc(i.id) + '">Slett</button></div>' : '';
  return '<article class="feed-kort beskjed">' + feedHode('Beskjed', i.created_at)
    + (i.image_id ? '<div class="feed-media foto"><img data-bilde="' + esc(i.image_id) + '" alt=""></div>' : '')
    + '<div class="feed-tekst"><h3>' + esc(i.title) + '</h3>' + (i.note ? '<p>' + esc(i.note) + '</p>' : '') + '</div>'
    + (rute ? '<a class="feed-lenke" href="#/' + esc(rute) + '"><span>I appen</span><span>Gå til ' + esc(RUTE_NAVN[rute.split('?')[0]]) + ' ›</span></a>' : '')
    + handlinger + '</article>';
}

/*
 * Bilder i feeden ligger kryptert i img/feed/ i det offentlige repoet. Nøkkelen ligger i tabellen
 * media, som bare innloggede medlemmer kan lese. Nettleseren dekrypterer bildet og viser det som blob.
 */
const BILDER = new Map();

function b64TilBytes(b64) {
  const s = atob(b64);
  const ut = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) ut[i] = s.charCodeAt(i);
  return ut;
}

async function dekrypterBilde(id) {
  const rader = await api.rest('media?id=eq.' + encodeURIComponent(id) + '&select=id,path,mime,nokkel,iv,alt');
  const m = rader && rader[0];
  if (!m || !/^img\/feed\/[a-z0-9]{16,64}\.bin$/.test(m.path) || !/^(image\/(jpeg|png|webp)|video\/mp4)$/.test(m.mime)) return null;
  const svar = await fetch(m.path);
  if (!svar.ok) return null;
  const nokkel = await crypto.subtle.importKey('raw', b64TilBytes(m.nokkel), 'AES-GCM', false, ['decrypt']);
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64TilBytes(m.iv) }, nokkel, await svar.arrayBuffer());
  return { url: URL.createObjectURL(new Blob([data], { type: m.mime })), alt: m.alt || '' };
}

function hentBilde(id) {
  if (!BILDER.has(id)) BILDER.set(id, dekrypterBilde(id).catch(() => null));
  return BILDER.get(id);
}

/* Fyller inn bildene etter at siden er tegnet. */
function visBilder() {
  document.querySelectorAll('img[data-bilde]').forEach((img) => {
    const boks = img.closest('.feed-media');
    hentBilde(img.dataset.bilde).then((b) => {
      if (b) {
        const flis = img.closest('.galleri-flis');
        img.alt = flis ? '' : b.alt;
        img.src = b.url;
        img.classList.add('lastet');
        if (flis) flis.setAttribute('aria-label', (flis.classList.contains('video') ? 'Spill av: ' : 'Vis: ') + b.alt);
        if (boks) boks.classList.add('lastet');
      } else if (boks) {
        boks.classList.add('feil');
      }
    });
  });
}

/* Ett kort i feeden. Videoer spilles i kortet, artikler får et lenkekort, beskjeder har bilde og knapp. */
function feedKort(i) {
  if (!i.url) return beskjedKort(i);
  const k = kildeFor(i.url);
  const lenke = ' href="' + esc(i.url) + '" target="_blank" rel="noopener noreferrer"';
  const plakat = (k.bilde ? '<img src="' + esc(k.bilde) + '" alt="" loading="lazy">'
    : '<span class="feed-plakat"><span>' + esc(i.title) + '</span></span>')
    + '<span class="spill" aria-hidden="true"></span>';
  let media = '';
  if (k.innbygg) {
    media = '<button type="button" class="feed-media ' + esc(k.type + ' ' + k.format) + '" data-handling="spill" data-id="' + esc(i.id) + '" aria-label="Spill av: ' + esc(i.title) + '">' + plakat + '</button>';
  } else if (erVideo(k)) {
    media = '<a class="feed-media ' + esc(k.type + ' ' + (k.format || 'bred')) + '"' + lenke + ' aria-label="Åpne i ' + esc(k.navn) + '">' + plakat + '</a>';
  }
  const handlinger = [];
  if (erVideo(k)) handlinger.push('<a class="lenkeknapp"' + lenke + '>Åpne i ' + esc(k.navn) + '</a>');
  if (S.profil.role === 'trener') handlinger.push('<button type="button" class="lenkeknapp" data-handling="slett-inspirasjon" data-id="' + esc(i.id) + '">Slett</button>');
  return '<article class="feed-kort">' + feedHode(k.navn, i.created_at)
    + media
    + '<div class="feed-tekst"><h3>' + esc(i.title) + '</h3>' + (i.note ? '<p>' + esc(i.note) + '</p>' : '') + '</div>'
    + (erVideo(k) ? '' : '<a class="feed-lenke"' + lenke + '><span>' + esc(k.navn) + '</span><span>Les ' + (k.type === 'artikkel' ? 'artikkelen' : 'mer') + ' ›</span></a>')
    + (handlinger.length ? '<div class="feed-handlinger">' + handlinger.join('') + '</div>' : '')
    + '</article>';
}

/* ---------- Min kalender ---------- */

function tidKort(t) {
  return t ? String(t).slice(0, 5).replace(':', '.') : '';
}

function tidInput(t) {
  return t ? String(t).slice(0, 5) : '';
}

function ukeFraParam() {
  const p = ruteParam('uke');
  return mandagFor(/^\d{4}-\d{2}-\d{2}$/.test(p) ? datoFraStr(p) : new Date());
}

function ukeNavigasjon(mandag, lenke) {
  const forrige = new Date(mandag.getTime() - 7 * DAG_MS).toISOString().slice(0, 10);
  const neste = new Date(mandag.getTime() + 7 * DAG_MS).toISOString().slice(0, 10);
  return '<div class="ukenav"><a class="ukepil" href="' + esc(lenke + forrige) + '" aria-label="Forrige uke">‹</a>'
    + '<p><strong>Uke ' + isoUke(mandag) + '</strong><span>' + esc(ukeTekst(mandag)) + '</span></p>'
    + '<a class="ukepil" href="' + esc(lenke + neste) + '" aria-label="Neste uke">›</a></div>';
}

/* Ukeplan med lagets økter og spillerens egne oppføringer, dag for dag. */
/* For spilleren: lagt inn av noen andre enn ham selv, altså en trener. Treneren kan endre alt. */
function lagtInnAvTrener(o) {
  return S.profil.role === 'spiller' && Boolean(o.created_by) && o.created_by !== S.profil.id;
}

function ukeplan(mandag, oppforinger, redigerbar) {
  const idag = idagStr();
  let html = '<div class="ukeplan">';
  for (let i = 0; i < 7; i++) {
    const dag = new Date(mandag.getTime() + i * DAG_MS);
    const datoStr = dag.toISOString().slice(0, 10);
    const poster = [];
    for (const h of S.hendelser) {
      if (h.status === 'avlyst' || osloDatoStr(new Date(h.starts_at)) !== datoStr) continue;
      poster.push({ sort: klokke(h.starts_at), tid: tidTekst(h), navn: h.title, under: h.location || '', klasse: 'kat-lag' });
    }
    for (const o of oppforinger) {
      if (!((o.weekdays && o.weekdays.includes(i + 1)) || o.on_date === datoStr)) continue;
      const kat = KAL_KATEGORI[o.category] || KAL_KATEGORI.annet;
      const fraTrener = lagtInnAvTrener(o);
      poster.push({
        sort: tidKort(o.starts),
        tid: tidKort(o.starts) + (o.ends ? '–' + tidKort(o.ends) : ''),
        navn: o.title || kat.navn,
        under: [fraTrener ? 'Fra treneren' : '', o.title ? kat.navn : '', o.note || ''].filter(Boolean).join(' · '),
        klasse: kat.klasse,
        id: fraTrener ? null : o.id,
        fast: Boolean(o.weekdays)
      });
    }
    poster.sort((a, b) => a.sort.localeCompare(b.sort));
    html += '<section class="dagblokk' + (datoStr === idag ? ' idag' : '') + '"><h3>' + esc(UKEDAG_LANG[i])
      + ' <span>' + pad(dag.getUTCDate()) + '.' + pad(dag.getUTCMonth() + 1) + (datoStr === idag ? ' · i dag' : '') + '</span></h3>';
    html += poster.length
      ? '<ul class="dagliste">' + poster.map((p) => {
        const inni = '<span class="tid">' + esc(p.tid) + '</span><span class="post-tekst"><span class="post-navn">' + esc(p.navn) + '</span>'
          + (p.under ? '<span class="post-under">' + esc(p.under) + '</span>' : '') + '</span>'
          + (p.fast ? '<span class="fast" aria-label="Hver uke">↻</span>' : '');
        return '<li class="post ' + p.klasse + '">'
          + (redigerbar && p.id ? '<a href="#/oppforing?id=' + esc(encodeURIComponent(p.id)) + '">' + inni + '</a>' : '<div>' + inni + '</div>') + '</li>';
      }).join('') + '</ul>'
      : '<p class="dempet liten">Ingenting lagt inn</p>';
    html += '</section>';
  }
  return html + '</div>';
}

/* Trenernes knapper for kalenderen, øverst på Kalender og på trenersiden. */
function kalenderVerktoy(medTittel) {
  if (!erTrener()) return '';
  return '<section class="kort verktoy">' + (medTittel ? '<h2>Kalender</h2>' : '')
    + '<a class="knapp liten-knapp" href="#/hendelse">+ Ny økt for laget</a>'
    + '<a class="knapp sekundar liten-knapp" href="#/oppforing' + (medTittel ? '' : '?fra=kalender') + '">For enkeltspillere</a>'
    + '<p class="dempet liten">Ny økt vises for alle spillerne. «Enkeltspillere» er for det som bare gjelder noen, som JR1-trening, og havner i Min kalender til dem du velger. '
    + (medTittel ? 'Under Kalender kan du trykke på en økt for å endre, avlyse eller slette den.' : 'Trykk på en økt i lista for å endre, avlyse eller slette den.') + '</p></section>';
}

function kalenderValg() {
  if (S.profil.role !== 'spiller') return '';
  const min = ruteParam('vis') === 'min';
  return '<nav class="segment" aria-label="Velg kalender"><a href="#/kalender"' + (min ? '' : ' aria-current="page"') + '>Laget</a>'
    + '<a href="#/kalender?vis=min"' + (min ? ' aria-current="page"' : '') + '>Min kalender</a></nav>';
}

function utenSamtykkeKalender() {
  return '<section class="kort tomt"><p>Foresatte må gi samtykke før du kan bruke Min kalender.</p>'
    + '<p class="dempet liten">Be dem logge inn med koden de har fått fra treneren, og godkjenne under «Meg».</p></section>';
}

function visMinKalender() {
  if (!harSamtykke(S.profil.player_id)) return utenSamtykkeKalender();
  const mandag = ukeFraParam();
  let html = '';
  if (!S.kalender.length) {
    html += '<section class="kort tips"><p class="overlinje">Kom i gang</p>'
      + '<p>Legg inn det som er fast hver uke: skole, kroppsøving, annen trening, måltider og når du legger deg.</p>'
      + '<p class="dempet liten">Treneren ser kalenderen din og kan tilpasse treningen. Foreldre ser den ikke.</p></section>';
  }
  html += '<a class="knapp" href="#/oppforing">Legg til</a>'
    + ukeNavigasjon(mandag, '#/kalender?vis=min&uke=')
    + ukeplan(mandag, S.kalender, true);
  if (S.kalender.length) {
    html += '<p class="dempet liten">Trykk på noe du har lagt inn for å endre det. ↻ betyr at det gjentas hver uke. Det som er merket «Fra treneren», endrer treneren. Treneren ser kalenderen din, foreldre gjør det ikke.</p>';
  }
  return html;
}

function visOppforing() {
  const trener = S.profil.role === 'trener';
  const kilde = trener ? ((S.trener && S.trener.kalender) || []) : S.kalender;
  const id = ruteParam('id');
  const o = id ? kilde.find((x) => x.id === id) : null;
  const valgt = o ? [o.player_id] : (trener ? ruteParam('spiller').split(',').filter(Boolean) : []);
  const fraKalender = trener && ruteParam('fra') === 'kalender';
  const tilbake = !trener ? '#/kalender?vis=min'
    : (valgt.length === 1 ? '#/spiller?id=' + encodeURIComponent(valgt[0]) : (fraKalender ? '#/kalender' : '#/trener'));
  let html = '<div class="overskrift"><p class="overlinje">' + (trener ? 'Spillernes kalender' : 'Min kalender') + '</p>'
    + '<h1>' + (o ? 'Endre' : 'Legg til') + '</h1>'
    + (trener && o ? '<p class="dempet">' + esc(spillerNavn(o.player_id)) + '</p>' : '') + '</div>';
  if (id && !o) {
    return html + '<section class="kort tomt"><p>Fant ikke det som er lagt inn.</p></section><a class="knapp sekundar" href="' + esc(tilbake) + '">Tilbake</a>';
  }
  if (o && lagtInnAvTrener(o)) {
    return html + '<section class="kort tomt"><p>Dette er lagt inn av treneren. Si fra til treneren hvis noe er feil.</p></section>'
      + '<a class="knapp sekundar" href="' + esc(tilbake) + '">Tilbake</a>';
  }
  if (!trener && !harSamtykke(S.profil.player_id)) return html + utenSamtykkeKalender();
  const v = o || { category: trener ? 'trening' : 'skole', weekdays: null, on_date: null, starts: '', ends: '', title: '', note: '' };
  const dager = v.weekdays || [];
  html += '<form class="skjema" data-skjema="oppforing" novalidate><input type="hidden" name="id" value="' + esc(v.id || '') + '">'
    + '<input type="hidden" name="spiller" value="' + esc(o ? o.player_id : '') + '">'
    + (fraKalender ? '<input type="hidden" name="fra" value="kalender">' : '');
  if (trener && !o) {
    const spillere = S.trener.spillere.filter((x) => x.active).sort((a, b) => a.full_name.localeCompare(b.full_name, 'nb'));
    html += '<section class="kort"><fieldset class="felt"><legend>Hvem gjelder det?</legend><div class="spillervalg">'
      + spillere.map((x) => '<label class="sjekkrad"><input type="checkbox" name="sp-' + esc(x.id) + '" value="1"'
        + (valgt.includes(x.id) ? ' checked' : '') + '><span>' + esc(x.full_name) + '</span></label>').join('')
      + '</div></fieldset><p class="dempet liten">Det du legger inn, vises som «Fra treneren» i Min kalender til spillerne du velger. De kan ikke endre det selv.</p></section>';
  }
  html += '<section class="kort"><fieldset class="felt"><legend>Hva gjelder det?</legend><div class="valg-rad kategorier">'
    + Object.entries(KAL_KATEGORI).map(([k, kat]) => '<label class="valg"><input type="radio" name="kat" value="' + k + '"'
      + (v.category === k ? ' checked' : '') + '><span>' + esc(kat.navn) + '</span></label>').join('')
    + '</div></fieldset>'
    + '<div class="felt"><label for="onavn">Navn (valgfritt)</label><input id="onavn" name="navn" maxlength="60" autocomplete="off" placeholder="'
    + (trener ? 'F.eks. JR1-trening' : 'F.eks. Hospitering med G16') + '" value="' + esc(v.title || '') + '"></div>'
    + '</section><section class="kort">'
    + '<fieldset class="felt"><legend>Hver uke</legend><div class="valg-rad ukedager">'
    + UKEDAG_KORT.map((d, i) => '<label class="valg"><input type="checkbox" name="dag' + (i + 1) + '" value="1"'
      + (dager.includes(i + 1) ? ' checked' : '') + '><span>' + d + '</span></label>').join('')
    + '</div></fieldset>'
    + '<div class="felt"><label for="odato">Eller én bestemt dag</label><input id="odato" name="dato" type="date" value="' + esc(v.on_date || '') + '"></div>'
    + '<div class="to-kol"><div class="felt"><label for="ofra">Fra</label><input id="ofra" name="fra" type="time" value="' + esc(tidInput(v.starts)) + '"></div>'
    + '<div class="felt"><label for="otil">Til (valgfritt)</label><input id="otil" name="til" type="time" value="' + esc(tidInput(v.ends)) + '"></div></div>'
    + (trener ? '' : '<p class="dempet liten">Søvn: «Fra» er når du legger deg, og «Til» er når du står opp.</p>')
    + '<div class="felt"><label for="onotat">Notat (valgfritt)</label><input id="onotat" name="notat" maxlength="200" autocomplete="off" value="' + esc(v.note || '') + '"></div>'
    + '</section>' + skjemafeil() + '<button class="knapp" type="submit">Lagre</button></form>';
  if (o) html += '<button type="button" class="lenkeknapp" data-handling="slett-oppforing" data-id="' + esc(o.id) + '">Slett fra kalenderen</button>';
  return html + '<a class="lenkeknapp" href="' + esc(tilbake) + '">Avbryt</a>';
}

/* ---------- Lagets kalender: ny økt og endre økt (trenere) ---------- */

function hendelseVerdier(h) {
  if (!h) {
    const dato = ruteParam('dato');
    return {
      type: 'trening', navn: '', dato: DATO_RE.test(dato) ? dato : '',
      oppmote: NY_OKT.oppmote, start: NY_OKT.start, slutt: NY_OKT.slutt, sted: NY_OKT.sted,
      motstander: '', tema: '', hvorfor: '', opplegg: '', status: 'bekreftet'
    };
  }
  return {
    type: h.kind, navn: h.title || '', dato: osloDatoStr(new Date(h.starts_at)),
    oppmote: inputTid(h.meet_at), start: inputTid(h.starts_at), slutt: inputTid(h.ends_at), sted: h.location || '',
    motstander: h.opponent || '', tema: h.theme || '', hvorfor: h.why || '', opplegg: h.details || '', status: h.status || 'bekreftet'
  };
}

function valgknapper(navn, valg, valgt) {
  return Object.entries(valg).map(([k, tekst]) => '<label class="valg"><input type="radio" name="' + navn + '" value="' + esc(k) + '"'
    + (k === valgt ? ' checked' : '') + '><span>' + esc(tekst) + '</span></label>').join('');
}

function visHendelse() {
  const id = ruteParam('id');
  const h = id ? S.hendelser.find((x) => x.id === id) : null;
  let html = '<div class="overskrift"><p class="overlinje">Lagets kalender</p><h1>' + (id ? 'Endre økt' : 'Ny økt') + '</h1>'
    + (h ? '<p class="dempet">' + esc(dagInfo(h.starts_at).lang + ' · ' + tidTekst(h) + ' · ' + h.title) + '</p>'
      : (id ? '' : '<p class="dempet">Vises med en gang for alle spillerne under Kalender og Denne uka.</p>')) + '</div>';
  if (id && !h) {
    return html + '<section class="kort tomt"><p>Fant ikke økta. Den kan være slettet.</p></section>'
      + '<a class="knapp sekundar" href="#/kalender">Tilbake til kalenderen</a>';
  }
  const v = hendelseVerdier(h);
  html += '<form class="skjema" data-skjema="hendelse" novalidate><input type="hidden" name="id" value="' + esc(h ? h.id : '') + '">'
    + '<section class="kort"><fieldset class="felt"><legend>Hva slags</legend><div class="valg-rad">' + valgknapper('type', HENDELSE_TYPE, v.type) + '</div></fieldset>'
    + '<div class="felt"><label for="hnavn">Navn (valgfritt)</label><input id="hnavn" name="navn" maxlength="80" autocomplete="off" placeholder="Fellestrening" value="' + esc(v.navn) + '">'
    + '<p class="hjelp">Tomt blir «Fellestrening», «Kamp mot …» og så videre.</p></div>'
    + '<div class="felt"><label for="hmot">Motstander (kamp)</label><input id="hmot" name="motstander" maxlength="80" autocomplete="off" value="' + esc(v.motstander) + '"></div></section>'
    + '<section class="kort"><div class="felt"><label for="hdato">Dato</label><input id="hdato" name="dato" type="date" required value="' + esc(v.dato) + '"></div>'
    + '<div class="tre-kol">'
    + '<div class="felt"><label for="hoppmote">Oppmøte</label><input id="hoppmote" name="oppmote" type="time" value="' + esc(v.oppmote) + '"></div>'
    + '<div class="felt"><label for="hstart">Start</label><input id="hstart" name="start" type="time" required value="' + esc(v.start) + '"></div>'
    + '<div class="felt"><label for="hslutt">Slutt</label><input id="hslutt" name="slutt" type="time" value="' + esc(v.slutt) + '"></div></div>'
    + '<div class="felt"><label for="hsted">Sted</label><input id="hsted" name="sted" maxlength="80" autocomplete="off" value="' + esc(v.sted) + '"></div>'
    + (h ? '' : '<div class="felt"><label for="hgjenta">Gjenta hver uke til og med (valgfritt)</label><input id="hgjenta" name="gjenta" type="date">'
      + '<p class="hjelp">Samme ukedag og tid hver uke, maks ' + MAKS_UKER + ' uker. Hver økt kan endres for seg etterpå.</p></div>')
    + '</section>'
    + '<section class="kort"><div class="felt"><label for="htema">Tema (valgfritt)</label><input id="htema" name="tema" maxlength="120" autocomplete="off" placeholder="F.eks. Vende opp mellom linjene" value="' + esc(v.tema) + '"></div>'
    + '<div class="felt"><label for="hhvorfor">Hvorfor (valgfritt)</label><input id="hhvorfor" name="hvorfor" maxlength="200" autocomplete="off" value="' + esc(v.hvorfor) + '"></div>'
    + '<div class="felt"><label for="hopplegg">Opplegg (valgfritt)</label><textarea id="hopplegg" name="opplegg" maxlength="4000" placeholder="F.eks. dobbelrondo, possession og småbanespill">' + esc(v.opplegg) + '</textarea>'
    + '<p class="hjelp">Spillerne ser tema, hvorfor og opplegg når de trykker på økta.</p></div></section>'
    + '<section class="kort"><fieldset class="felt"><legend>Status</legend><div class="valg-rad">' + valgknapper('status', HENDELSE_STATUS, v.status) + '</div></fieldset>'
    + '<p class="dempet liten">Planlagt betyr at den ikke er bekreftet ennå. Avlyst blir stående med strek over, og den kan ikke logges.</p></section>'
    + skjemafeil() + '<button class="knapp" type="submit">' + (h ? 'Lagre endringer' : 'Legg inn') + '</button></form>';
  if (h) {
    const logget = S.trener ? S.trener.logger.filter((l) => l.event_id === h.id).length : 0;
    html += logget
      ? '<p class="dempet liten">' + logget + (logget === 1 ? ' spiller har' : ' spillere har') + ' logget denne økta, så den kan ikke slettes. Velg «Avlyst» hvis den ikke blir noe av.</p>'
        + '<a class="lenkeknapp" href="#/okt?id=' + esc(encodeURIComponent(h.id)) + '">Se loggene</a>'
      : '<button type="button" class="lenkeknapp" data-handling="slett-hendelse" data-id="' + esc(h.id) + '">Slett økta</button>';
  }
  return html + '<a class="lenkeknapp" href="#/kalender">Avbryt</a>';
}

/* ---------- Logg etter økt ---------- */

function visLogg() {
  const h = S.hendelser.find((x) => x.id === ruteParam('okt'));
  let html = '<header class="sidehode"><h1>' + (h ? 'Logg økta' : 'Fant ikke økta') + '</h1>'
    + (h ? '<p class="sidehode-meta">' + esc(dagInfo(h.starts_at).lang + ' · ' + h.title + ' · ' + tidTekst(h)) + '</p>' : '') + '</header>';
  if (!h) return html + '<a class="knapp sekundar" href="#/meg">Til mine økter</a>';
  if (!harSamtykke(S.profil.player_id)) {
    return html + '<section class="kort tomt"><p>Foresatte må gi samtykke før du kan logge økter.</p>'
      + '<p class="dempet liten">Be dem logge inn med koden de har fått fra treneren, og godkjenne under «Meg».</p></section>';
  }
  const logg = loggFor(h.id);
  if (!kanLogges(h)) {
    const grunn = h.status === 'avlyst' ? 'Økta er avlyst.'
      : new Date(h.starts_at).getTime() > Date.now() ? 'Du kan logge økta når den har startet.'
        : 'Det er mer enn ' + LOGG_DAGER + ' dager siden økta, så den kan ikke logges lenger.';
    return html + '<section class="kort tomt"><p>' + esc(grunn) + '</p></section>'
      + '<a class="knapp sekundar" href="#/meg">Til mine økter</a>';
  }
  const v = logg || {};
  const rpe = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => '<label class="valg"><input type="radio" name="rpe" value="' + n + '"'
    + (v.rpe === n ? ' checked' : '') + '><span>' + n + '</span></label>').join('');
  const smerte = ['nei', 'litt', 'mye'].map((s) => '<label class="valg"><input type="radio" name="smerte" value="' + s + '"'
    + ((v.pain || 'nei') === s ? ' checked' : '') + '><span>' + SMERTE_NAVN[s] + '</span></label>').join('');
  const bra = [1, 2, 3].map((i) => '<div class="felt nummerert"><label for="lbra' + i + '">' + i + '.</label>'
    + '<input id="lbra' + i + '" name="bra' + i + '" maxlength="120" autocomplete="off" placeholder="' + esc(BRA_EKSEMPEL[i - 1]) + '" value="' + esc(v['good_' + i] || '') + '"></div>').join('');
  html += '<form class="skjema" data-skjema="logg" novalidate>'
    + '<input type="hidden" name="okt" value="' + esc(h.id) + '">'
    + '<section class="kort"><fieldset class="felt"><legend>Hvor hard var økta for deg?</legend>'
    + '<div class="rpe">' + rpe + '</div>'
    + '<p class="skala"><span>1 veldig lett</span><span>5 hard</span><span>10 maks</span></p></fieldset>'
    + '<div class="to-kol">'
    + '<div class="felt"><label for="lmin">Minutter du var med</label><input id="lmin" name="minutter" inputmode="numeric" maxlength="3" value="' + esc(v.minutes || minutterFor(h)) + '"></div>'
    + '<fieldset class="felt"><legend>Smerter etter økta?</legend><div class="valg-rad">' + smerte + '</div></fieldset>'
    + '</div>'
    + '<div class="felt"><label for="lhvor">Hvor har du vondt? (hvis du har smerter)</label><input id="lhvor" name="hvor" maxlength="80" autocomplete="off" placeholder="F.eks. kneet" value="' + esc(v.pain_where || '') + '"></div>'
    + '</section>'
    + '<section class="kort"><h2>Tre ting som var bra</h2>' + bra
    + '<h2>Én ting å bli bedre på</h2>'
    + '<div class="felt"><label class="skjult" for="lbedre">Én ting å bli bedre på</label><input id="lbedre" name="bedre" maxlength="160" autocomplete="off" placeholder="F.eks. raskere i posisjon etter balltap" value="' + esc(v.improve || '') + '"></div>'
    + '</section>'
    + skjemafeil()
    + '<button class="knapp" type="submit">' + (logg ? 'Lagre endringer' : 'Lagre loggen') + '</button></form>';
  if (logg && Date.now() - new Date(logg.created_at).getTime() < LOGG_DAGER * DAG_MS) {
    html += '<button type="button" class="lenkeknapp" data-handling="slett-logg" data-id="' + esc(logg.id) + '">Slett loggen</button>';
  }
  return html;
}

/* ---------- Utviklingsmål ---------- */

function visMal() {
  const trener = S.profil.role === 'trener';
  const kilde = trener ? (S.trener ? S.trener.mal : []) : S.mal;
  const id = ruteParam('id');
  const m = id ? kilde.find((x) => x.id === id) : null;
  const spillerId = m ? m.player_id : (trener ? ruteParam('spiller') : S.profil.player_id);
  const apne = apnePerioder();
  const periodeId = m ? m.period_id : (ruteParam('periode') || (apne[0] && apne[0].id) || '');
  const periode = S.perioder.find((p) => p.id === periodeId);
  const tilbake = trener ? '#/spiller?id=' + encodeURIComponent(spillerId) : '#/meg';
  let html = '<div class="overskrift"><p class="overlinje">' + esc(periode ? periodeTittel(periode.id) : 'Utviklingsmål') + '</p>'
    + '<h1>' + (m ? 'Endre mål' : 'Nytt mål') + '</h1>'
    + (trener ? '<p class="dempet">' + esc(spillerNavn(spillerId)) + '</p>' : '') + '</div>';
  if ((id && !m) || !periode || (trener && !spillerId)) {
    return html + '<section class="kort tomt"><p>Fant ikke målet eller perioden.</p></section><a class="knapp sekundar" href="' + esc(tilbake) + '">Tilbake</a>';
  }
  const aapen = apne.some((p) => p.id === periode.id);
  if (!trener && !m && !aapen) {
    return html + '<section class="kort tomt"><p>Perioden er over. Du kan sette mål for perioden nå og den neste.</p></section>'
      + '<a class="knapp sekundar" href="#/meg">Tilbake</a>';
  }
  if (!trener && m && !aapen && !kanEvaluere(periode.id)) {
    return html + '<section class="kort">' + malBlokk(m, null, false) + '</section>'
      + '<p class="dempet liten">Perioden er over, så målet kan ikke endres lenger.</p><a class="knapp sekundar" href="#/meg">Tilbake</a>';
  }
  if (!m && kilde.filter((x) => x.player_id === spillerId && x.period_id === periode.id).length >= 3) {
    return html + '<section class="kort tomt"><p>Det er allerede tre mål i denne perioden. Endre eller slett et av dem først.</p></section>'
      + '<a class="knapp sekundar" href="' + esc(tilbake) + '">Tilbake</a>';
  }
  if (periode.focus) {
    html += '<section class="kort tips"><p class="overlinje">Periodens fokus</p><p>' + esc(periode.focus) + '</p>'
      + '<p class="dempet liten">Et godt mål er noe treneren kan se på trening og i kamp. For eksempel: «Bruke svak fot i pasningsøvelser og småbanespill».</p></section>';
  }
  const v = m || {};
  html += '<form class="skjema" data-skjema="mal" novalidate>'
    + '<input type="hidden" name="id" value="' + esc(v.id || '') + '">'
    + '<input type="hidden" name="spiller" value="' + esc(spillerId) + '">'
    + '<input type="hidden" name="periode" value="' + esc(periode.id) + '">'
    + '<section class="kort">'
    + '<div class="felt"><label for="mmal">' + (trener ? 'Målet' : 'Hva vil du bli bedre på?') + '</label>'
    + '<textarea id="mmal" name="mal" maxlength="160" rows="2" placeholder="F.eks. scanne før jeg får ballen">' + esc(v.goal || '') + '</textarea></div>'
    + '<div class="felt"><label for="mhvordan">Slik jobber ' + (trener ? 'spilleren' : 'jeg') + ' med det</label>'
    + '<textarea id="mhvordan" name="hvordan" maxlength="240" rows="3" placeholder="F.eks. se over skulderen to ganger før ballen kommer, særlig i possession">' + esc(v.how || '') + '</textarea></div>';
  if (m) {
    html += '<fieldset class="felt"><legend>Status</legend><div class="valg-rad fire">'
      + Object.entries(MAL_STATUS).map(([k, s]) => '<label class="valg"><input type="radio" name="status" value="' + k + '"'
        + (v.status === k ? ' checked' : '') + '><span>' + esc(s.navn) + '</span></label>').join('')
      + '</div></fieldset>'
      + '<div class="felt"><label for="mrefl">Hvordan gikk det?</label>'
      + '<textarea id="mrefl" name="refleksjon" maxlength="300" rows="3">' + esc(v.reflection || '') + '</textarea></div>';
  }
  if (trener) {
    html += '<div class="felt"><label for="mkomm">Kommentar fra trener</label>'
      + '<textarea id="mkomm" name="kommentar" maxlength="400" rows="3">' + esc(v.coach_comment || '') + '</textarea></div>';
  } else if (v.coach_comment) {
    html += '<p class="trenerkommentar"><strong>Trener:</strong> ' + esc(v.coach_comment) + '</p>';
  }
  html += '</section>' + skjemafeil() + '<button class="knapp" type="submit">Lagre målet</button></form>';
  if (m && (trener || aapen)) {
    html += '<button type="button" class="lenkeknapp" data-handling="slett-mal" data-id="' + esc(m.id) + '">Slett målet</button>';
  }
  return html + '<a class="lenkeknapp" href="' + esc(tilbake) + '">Avbryt</a>';
}

/* ---------- Trener: økt og spiller ---------- */

function spillereMedSamtykke() {
  const t = S.trener;
  return t.spillere.filter((s) => s.active && t.samtykker.some((c) => c.player_id === s.id && !c.withdrawn_at));
}

function loggOppsummering(logger) {
  if (!logger.length) return 'Ingen har logget';
  const smerter = logger.filter((l) => l.pain !== 'nei').length;
  return 'snitt ' + desimal(snitt(logger.map((l) => l.rpe))) + (smerter ? ' · ' + smerter + ' med smerter' : '');
}

function loggKort(l, tittel) {
  return '<div class="kort logg">'
    + '<div class="kort-topp"><h3>' + esc(tittel) + '</h3><span class="merkelapp rpe-merke">' + l.rpe + ' av 10</span></div>'
    + '<p class="dempet liten">' + l.minutes + ' min · belastning ' + belastning(l)
    + (l.pain !== 'nei' ? ' · <span class="smerte">' + esc(SMERTE_NAVN[l.pain]) + ' smerter' + (l.pain_where ? ': ' + esc(l.pain_where) : '') + '</span>' : '') + '</p>'
    + ([l.good_1, l.good_2, l.good_3].some(Boolean)
      ? '<p class="liten"><strong>Bra</strong></p><ul class="punkter">' + [l.good_1, l.good_2, l.good_3].filter(Boolean).map((g) => '<li>' + esc(g) + '</li>').join('') + '</ul>'
      : '')
    + (l.improve ? '<p class="liten"><strong>Bli bedre på:</strong> ' + esc(l.improve) + '</p>' : '')
    + '</div>';
}

function visOkt() {
  const t = S.trener;
  const h = S.hendelser.find((x) => x.id === ruteParam('id'));
  let html = '<div class="overskrift"><p class="overlinje">Logg fra økta</p>'
    + '<h1>' + (h ? esc(dagInfo(h.starts_at).lang) : 'Fant ikke økta') + '</h1>'
    + (h ? '<p class="dempet">' + esc(h.title + ' · ' + tidTekst(h)) + '</p>' : '') + '</div>';
  if (!h || !t) return html + '<a class="knapp sekundar" href="#/trener">Tilbake</a>';
  const logger = t.logger.filter((l) => l.event_id === h.id)
    .sort((a, b) => spillerNavn(a.player_id).localeCompare(spillerNavn(b.player_id), 'nb'));
  const medSamtykke = spillereMedSamtykke();
  const ikke = medSamtykke.filter((s) => !logger.some((l) => l.player_id === s.id));
  const smerter = logger.filter((l) => l.pain !== 'nei');
  html += '<section class="tall-rad">'
    + '<div><b>' + logger.length + '</b><span>av ' + medSamtykke.length + ' har logget</span></div>'
    + '<div><b>' + (logger.length ? desimal(snitt(logger.map((l) => l.rpe))) : '–') + '</b><span>snitt belastning</span></div>'
    + '<div><b>' + smerter.length + '</b><span>med smerter</span></div></section>';
  if (smerter.length) {
    html += '<section class="kort varselkort"><p class="overlinje">Smerter</p><ul class="punkter">'
      + smerter.map((l) => '<li><strong>' + esc(spillerNavn(l.player_id)) + '</strong>: ' + esc(SMERTE_NAVN[l.pain].toLowerCase())
        + (l.pain_where ? ', ' + esc(l.pain_where) : '') + '</li>').join('') + '</ul></section>';
  }
  html += logger.length
    ? '<section class="uke"><h2>Loggene</h2>' + logger.map((l) => loggKort(l, spillerNavn(l.player_id))).join('') + '</section>'
    : '<section class="kort tomt"><p class="dempet">Ingen har logget denne økta ennå.</p></section>';
  if (ikke.length) {
    html += '<section class="kort"><p class="overlinje">Ikke logget</p><p>' + ikke.map((s) => esc(s.full_name)).join(', ') + '</p></section>';
  }
  return html + '<a class="knapp sekundar" href="#/trener">Tilbake til trenersiden</a>';
}

function visSpiller() {
  const t = S.trener;
  const id = ruteParam('id');
  const s = t && t.spillere.find((x) => x.id === id);
  if (!s) return '<div class="overskrift"><h1>Fant ikke spilleren</h1></div><a class="knapp sekundar" href="#/trener">Tilbake</a>';
  const harKonto = t.profiler.some((p) => p.role === 'spiller' && p.player_id === s.id);
  const samtykke = t.samtykker.some((c) => c.player_id === s.id && !c.withdrawn_at);
  const sone = t.soner.find((z) => z.player_id === s.id);
  const sk = sone && SONE[sone.sone];
  let html = '<div class="overskrift"><p class="overlinje">' + esc(POSISJON_NAVN[s.position] || 'Spiller') + '</p><h1>' + esc(s.full_name) + '</h1></div>'
    + '<div class="merker">'
    + '<span class="merkelapp' + (harKonto ? ' sone-gronn' : '') + '">' + (harKonto ? 'Har konto' : 'Ingen konto') + '</span>'
    + '<span class="merkelapp' + (samtykke ? ' sone-gronn' : '') + '">' + (samtykke ? 'Samtykke' : 'Uten samtykke') + '</span>'
    + (sk && sone.sone !== 'mangler' ? '<span class="merkelapp ' + sk.klasse + '">Vekst: ' + esc(sk.navn) + '</span>' : '')
    + '</div>';

  /* Mål */
  const mal = t.mal.filter((m) => m.player_id === s.id);
  const apne = apnePerioder();
  const startFor = (pid) => (S.perioder.find((p) => p.id === pid) || {}).start_date || '';
  const tidligere = [...new Set(mal.map((m) => m.period_id))]
    .filter((pid) => !apne.some((p) => p.id === pid))
    .sort((a, b) => startFor(b).localeCompare(startFor(a)));
  const perioder = apne.map((p) => p.id).concat(tidligere);
  html += '<section class="uke"><h2>Utviklingsmål</h2>';
  for (const pid of perioder) {
    const egne = mal.filter((m) => m.period_id === pid);
    const aapen = apne.some((p) => p.id === pid);
    const snart = aapen && (datoFraStr(startFor(pid)) - datoFraStr(idagStr())) / DAG_MS <= 10;
    if (!egne.length && !((apne[0] && pid === apne[0].id) || snart)) continue;
    html += '<div class="kort"><p class="overlinje">' + esc(periodeTittel(pid)) + '</p>'
      + (egne.length ? egne.map((m) => malBlokk(m, '#/mal?id=' + encodeURIComponent(m.id), true)).join('') : '<p class="dempet">Ingen mål ennå.</p>')
      + (aapen && egne.length < 3 ? '<a class="knapp sekundar liten-knapp" href="#/mal?spiller=' + esc(encodeURIComponent(s.id)) + '&periode=' + esc(encodeURIComponent(pid)) + '">Nytt mål</a>' : '')
      + '</div>';
  }
  html += '</section>';

  /* Belastning per uke, økt-RPE ganger minutter */
  const logger = t.logger.filter((l) => l.player_id === s.id)
    .map((l) => ({ l, h: S.hendelser.find((x) => x.id === l.event_id) }))
    .filter((x) => x.h)
    .sort((a, b) => new Date(b.h.starts_at) - new Date(a.h.starts_at));
  html += '<section class="uke"><h2>Belastning</h2>';
  if (!logger.length) {
    html += '<section class="kort tomt"><p class="dempet">Ingen logger ennå.</p></section>';
  } else {
    const uker = [];
    for (const x of logger) {
      const m = mandagFor(new Date(x.h.starts_at)).getTime();
      let u = uker.find((y) => y.m === m);
      if (!u) {
        u = { m, sum: 0, okter: 0, rpe: [] };
        uker.push(u);
      }
      u.sum += belastning(x.l);
      u.okter += 1;
      u.rpe.push(x.l.rpe);
    }
    html += '<div class="liste">' + uker.slice(0, 6).map((u) => '<div class="rad"><div class="rad-tekst">'
      + '<span class="navn">Uke ' + isoUke(new Date(u.m)) + '</span>'
      + '<span class="under">' + u.okter + (u.okter === 1 ? ' økt' : ' økter') + ' · snitt ' + desimal(snitt(u.rpe)) + '</span></div>'
      + '<span class="tall">' + u.sum + '</span></div>').join('') + '</div>'
      + '<p class="dempet liten">Belastning = hvor hard økta var (1–10) × minutter, lagt sammen per uke.</p>';
  }
  html += '</section>';

  if (logger.length) {
    html += '<section class="uke"><h2>Siste logger</h2>'
      + logger.slice(0, 8).map((x) => loggKort(x.l, dagInfo(x.h.starts_at).lang)).join('') + '</section>';
  }

  /* Spillerens egen kalender sammen med lagets økter */
  const kal = (t.kalender || []).filter((o) => o.player_id === s.id);
  const mandag = ukeFraParam();
  html += '<section class="uke"><h2>Ukeplan</h2>'
    + (kal.length ? '' : '<p class="dempet liten">' + esc(s.full_name.split(' ')[0]) + ' har ikke lagt inn noe i Min kalender ennå.</p>')
    + '<a class="knapp sekundar liten-knapp" href="#/oppforing?spiller=' + esc(encodeURIComponent(s.id)) + '">Legg til i kalenderen</a>'
    + ukeNavigasjon(mandag, '#/spiller?id=' + encodeURIComponent(s.id) + '&uke=')
    + ukeplan(mandag, kal, true) + '</section>';

  if (sone && sone.sist_malt) {
    html += '<section class="kort"><p class="overlinje">Høyde</p><p><strong>' + esc(cm(sone.hoyde_cm)) + ' cm</strong> · målt ' + esc(datoUtenAar(sone.sist_malt)) + '</p>'
      + (sone.vekst_siste_mnd != null ? '<p class="dempet liten">' + esc(medFortegn(sone.vekst_siste_mnd)) + ' cm siste måned</p>' : '') + '</section>';
  }
  return html + '<a class="knapp sekundar" href="#/trener">Tilbake til trenersiden</a>';
}

/* ---------- Trener ---------- */

function spillerNavn(id) {
  const s = S.trener && S.trener.spillere.find((x) => x.id === id);
  return s ? s.full_name : 'Ukjent spiller';
}

function profilNavn(id) {
  const p = S.trener && S.trener.profiler.find((x) => x.id === id);
  return p ? p.full_name : 'Ukjent bruker';
}

function kodeGjelder(k) {
  if (k.purpose === 'nytt_passord') return 'Nytt passord: ' + profilNavn(k.user_id);
  if (k.role === 'spiller') return 'Spiller: ' + spillerNavn(k.player_id);
  if (k.role === 'forelder') return 'Forelder: ' + (k.full_name || '') + ' (til ' + spillerNavn(k.player_id) + ')';
  return 'Trener: ' + (k.full_name || '');
}

function visTrener() {
  const t = S.trener;
  let html = '<div class="overskrift"><p class="overlinje">Bare for trenere</p><h1>Trener</h1></div>';
  if (!t) return html + '<section class="kort tomt"><p>Laster …</p></section>';

  if (UI.kodeResultat) {
    html += '<section class="kort"><p class="overlinje">Ny kode</p>'
      + '<p class="kode">' + esc(visKode(UI.kodeResultat.kode)) + '</p>'
      + '<p class="dempet liten">' + esc(UI.kodeResultat.gjelder) + '. Gjelder i 14 dager.</p>'
      + '<div class="felt"><label for="kodetekst">Melding du kan sende i Hoopit eller på SMS</label><textarea id="kodetekst" readonly>' + esc(UI.kodeResultat.tekst) + '</textarea></div>'
      + '<button type="button" class="knapp" data-handling="kopier" data-kilde="kodetekst">Kopier meldingen</button>'
      + '<button type="button" class="lenkeknapp" data-handling="lukk-kode">Ferdig</button></section>';
  }

  html += samtaleTrenerKort();
  html += kalenderVerktoy(true);

  html += '<section class="kort"><h2>Se siden som spiller eller forelder</h2>'
    + '<p class="dempet liten">Du ser nøyaktig det de ser, med en oppdiktet spiller. Det du gjør der, blir ikke lagret.</p>'
    + '<div class="to-kol">'
    + '<button type="button" class="knapp sekundar" data-handling="vis-som" data-rolle="spiller">Spiller</button>'
    + '<button type="button" class="knapp sekundar" data-handling="vis-som" data-rolle="forelder">Forelder</button>'
    + '</div></section>';

  const spillerProfiler = t.profiler.filter((p) => p.role === 'spiller');
  const harKonto = new Set(spillerProfiler.map((p) => p.player_id));
  const aktiveSpillere = t.spillere.filter((s) => s.active);

  html += '<section class="kort"><h2>Ny konto</h2>'
    + '<p class="dempet liten">Lag en kode og send den til personen. Koden gjelder i 14 dager. Spiller: velg spilleren. Forelder: velg barnet og skriv forelderens navn. Trener: skriv navnet.</p>'
    + '<form class="skjema" data-skjema="ny-kode" novalidate>'
    + '<div class="felt"><label for="krolle">Rolle</label><select id="krolle" name="rolle">'
    + '<option value="spiller">Spiller</option><option value="forelder">Forelder</option><option value="trener">Trener</option></select></div>'
    + '<div class="felt"><label for="kspiller">Spiller</label><select id="kspiller" name="spiller"><option value="">Velg spiller</option>'
    + aktiveSpillere.map((s) => '<option value="' + esc(s.id) + '">' + esc(s.full_name) + (harKonto.has(s.id) ? ' (har konto)' : '') + '</option>').join('')
    + '</select></div>'
    + '<div class="felt"><label for="knavn">Navn på forelder eller trener</label><input id="knavn" name="navn" autocomplete="off"></div>'
    + skjemafeil()
    + '<button class="knapp" type="submit">Lag kode</button></form></section>';

  html += '<section class="kort"><h2>Nytt passord</h2><p class="dempet liten">Lag en kode til noen som har glemt passordet.</p>'
    + '<form class="skjema" data-skjema="passord-kode" novalidate>'
    + '<div class="felt"><label for="kbruker">Hvem</label><select id="kbruker" name="bruker"><option value="">Velg person</option>'
    + t.profiler.map((p) => '<option value="' + esc(p.id) + '">' + esc(p.full_name) + ' (' + esc((ROLLE_NAVN[p.role] || p.role).toLowerCase()) + ')</option>').join('')
    + '</select></div>' + skjemafeil()
    + '<button class="knapp sekundar" type="submit">Lag kode</button></form></section>';

  /* Logg fra økter de siste 14 dagene */
  const naa = Date.now();
  const nyligeOkter = S.hendelser
    .filter((h) => LOGG_TYPER.includes(h.kind) && h.status !== 'avlyst' && new Date(h.starts_at).getTime() <= naa
      && sluttTid(h).getTime() >= naa - 14 * DAG_MS)
    .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at));
  const antallMedSamtykke = spillereMedSamtykke().length;
  html += '<section class="uke"><h2>Logg fra økter</h2>';
  html += nyligeOkter.length
    ? '<div class="liste">' + nyligeOkter.map((h) => {
      const d = dagInfo(h.starts_at);
      const logger = t.logger.filter((l) => l.event_id === h.id);
      return '<a class="rad lenkerad" href="#/okt?id=' + esc(encodeURIComponent(h.id)) + '">'
        + '<div class="dato-blokk"><span class="dag">' + esc(d.kort) + '</span><span class="dato">' + esc(d.dato) + '</span></div>'
        + '<div class="rad-tekst"><span class="navn">' + logger.length + ' av ' + antallMedSamtykke + ' har logget</span>'
        + '<span class="under">' + esc(loggOppsummering(logger)) + '</span></div><span class="pil" aria-hidden="true">›</span></a>';
    }).join('') + '</div>'
    : '<section class="kort tomt"><p class="dempet">Etter første økt ser du loggene til spillerne her: belastning, smerter og tilbakemeldinger.</p></section>';
  html += '</section>';

  /* Kroppsøving, annen trening og kamper i spillernes kalender i dag */
  const kalender = t.kalender || [];
  const idag = idagStr();
  const idagNr = datoFraStr(idag).getUTCDay() || 7;
  const iDag = kalender
    .filter((o) => BELASTNING_KAT.includes(o.category) && ((o.weekdays && o.weekdays.includes(idagNr)) || o.on_date === idag))
    .sort((a, b) => tidKort(a.starts).localeCompare(tidKort(b.starts)));
  html += '<section class="uke"><h2>Annen belastning i dag</h2>'
    + '<a class="knapp sekundar liten-knapp" href="#/oppforing">Legg inn trening for spillere</a>';
  html += iDag.length
    ? '<div class="liste">' + iDag.map((o) => {
      const kat = KAL_KATEGORI[o.category];
      return '<a class="rad lenkerad" href="#/spiller?id=' + esc(encodeURIComponent(o.player_id)) + '"><div class="rad-tekst">'
        + '<span class="navn">' + esc(spillerNavn(o.player_id)) + '</span>'
        + '<span class="under">' + esc(kat.navn + (o.title ? ': ' + o.title : '') + ' · ' + tidKort(o.starts) + (o.ends ? '–' + tidKort(o.ends) : '')) + '</span>'
        + '</div><span class="pil" aria-hidden="true">›</span></a>';
    }).join('') + '</div>'
    : '<section class="kort tomt"><p class="dempet">Ingen har kroppsøving, annen trening eller kamp i kalenderen i dag.</p></section>';
  html += '</section>';

  const soner = new Map(t.soner.map((s) => [s.player_id, s]));
  html += '<section class="uke"><h2>Spillere</h2><p class="dempet liten">Trykk på en spiller for mål, ukeplan, logger og belastning.</p><div class="liste">'
    + aktiveSpillere.map((s) => {
      const foreldre = t.lenker.filter((l) => l.player_id === s.id).length;
      const samtykke = t.samtykker.some((c) => c.player_id === s.id && !c.withdrawn_at);
      const sone = soner.get(s.id);
      const sk = sone && SONE[sone.sone];
      const antallMal = t.mal.filter((m) => m.player_id === s.id && apnePerioder().some((p) => p.id === m.period_id)).length;
      return '<a class="rad spillerrad lenkerad" href="#/spiller?id=' + esc(encodeURIComponent(s.id)) + '"><div class="rad-tekst"><span class="navn">' + esc(s.full_name) + '</span>'
        + '<span class="under">' + esc(POSISJON_NAVN[s.position] || '') + ' · ' + (harKonto.has(s.id) ? 'har konto' : 'ingen konto')
        + ' · ' + foreldre + (foreldre === 1 ? ' forelder' : ' foreldre')
        + (antallMal ? ' · ' + antallMal + (antallMal === 1 ? ' mål' : ' mål') : '') + '</span></div>'
        + '<div class="merker">' + (samtykke ? '<span class="merkelapp sone-gronn">Samtykke</span>' : '<span class="merkelapp">Uten samtykke</span>')
        + (sk && sone.sone !== 'mangler' ? '<span class="merkelapp ' + sk.klasse + '">' + esc(sk.navn) + '</span>' : '') + '</div></a>';
    }).join('')
    + '</div></section>';

  const malte = t.soner.filter((s) => s.sist_malt);
  html += '<section class="uke"><h2>Vekstsoner</h2>';
  if (!malte.length) {
    html += '<section class="kort tomt"><p>Ingen høydemålinger ennå. Sonene vises når spillerne har lagt inn høyden minst to ganger.</p></section>';
  } else {
    const sortert = malte.slice().sort((a, b) => (SONE_REKKEFOLGE[a.sone] - SONE_REKKEFOLGE[b.sone]) || a.full_name.localeCompare(b.full_name, 'nb'));
    html += '<div class="liste">' + sortert.map((s) => {
      const sk = SONE[s.sone] || SONE.mangler;
      const deler = ['Sist målt ' + datoUtenAar(s.sist_malt)];
      if (s.vekst_siste_mnd != null) deler.push(medFortegn(s.vekst_siste_mnd) + ' cm siste mnd');
      if (s.snitt_per_mnd_3 != null) deler.push(medFortegn(s.snitt_per_mnd_3) + ' cm/mnd snitt 3 mnd');
      return '<div class="rad spillerrad"><div class="rad-tekst"><span class="navn">' + esc(s.full_name) + '</span>'
        + '<span class="under">' + esc(deler.join(' · ')) + '</span></div>'
        + '<div class="merker"><span class="merkelapp ' + sk.klasse + '">' + esc(sk.navn) + '</span>'
        + (s.maling_forfalt ? '<span class="merkelapp planlagt">Måling forfalt</span>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  html += '<div class="kort"><p class="overlinje">Tiltak fra skaderisikoplanen</p><div class="sone-forklaring">'
    + ['rød', 'gul', 'grønn'].map((n) => '<div><span class="merkelapp ' + SONE[n].klasse + '">' + SONE[n].navn + '</span><span>' + esc(SONE[n].tiltak) + '</span></div>').join('')
    + '</div><p class="dempet liten">Rød: over 1,0 cm siste måned eller over 0,6 cm per måned i snitt siste tre måneder. Gul: akkurat på en av grensene. Under tre måneders historikk brukes bare siste måned. Vurder alltid smerter, funksjon og totalbelastning.</p></div></section>';

  const aktiveKoder = t.koder.filter((k) => !k.used_at && new Date(k.expires_at).getTime() > naa);
  html += '<section class="uke"><h2>Aktive koder</h2>';
  html += aktiveKoder.length
    ? '<div class="liste">' + aktiveKoder.map((k) => '<div class="rad"><div class="rad-tekst"><span class="navn">' + esc(visKode(k.code)) + '</span>'
      + '<span class="under">' + esc(kodeGjelder(k)) + ' · gjelder til ' + esc(datoUtenAar(osloDatoStr(new Date(k.expires_at)))) + '</span></div>'
      + '<button type="button" class="lenkeknapp" data-handling="slett-kode" data-kode="' + esc(k.code) + '">Slett</button></div>').join('') + '</div>'
    : '<section class="kort tomt"><p class="dempet">Ingen ubrukte koder.</p></section>';
  html += '</section>';
  return html;
}

/* ---------- Forhåndsvisning for trenere ---------- */

/*
 * Trenerne kan se siden slik en spiller eller en forelder ser den. Visningen bruker en
 * oppdiktet spiller og lagrer ingenting: alt skjer i nettleseren og forsvinner når treneren
 * avslutter eller laster siden på nytt. Felles innhold (kalender, spillmodell, plan) er det
 * ekte, og sider som bare er for trenere, tas bort slik databasen gjør for spillere og foreldre.
 */
const DEMO_SPILLER = { id: 'demo-spiller', full_name: 'Ola Nordmann', position: 'midtbane' };

function demoHoyder() {
  /* Siste måling litt over en måned tilbake, så påminnelsen vises slik gutta får den. */
  return [[34, 171.6], [65, 170.9], [96, 170.4], [127, 169.8]].map(([dager, hoyde], i) => {
    const tid = new Date(Date.now() - dager * DAG_MS);
    return { id: 'demo-' + i, measured_on: osloDatoStr(tid), height_cm: hoyde, created_at: tid.toISOString() };
  });
}

/* En oppdiktet økt fra den siste tirsdagen, onsdagen eller fredagen, så logg-kortet vises. */
function demoOkt() {
  let start = null;
  for (let d = 1; d <= 7 && !start; d++) {
    const dag = new Date(Date.now() - d * DAG_MS);
    if ([2, 3, 5].includes(dag.getUTCDay())) start = dag;
  }
  start.setUTCHours(15, 45, 0, 0);
  return {
    id: 'demo-okt', kind: 'trening', title: 'Fellestrening (eksempel)',
    starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 75 * 60000).toISOString(),
    meet_at: new Date(start.getTime() - 15 * 60000).toISOString(), location: 'Sofiemyr kunstgress',
    theme: null, why: null, details: null, opponent: null, period_id: null, status: 'bekreftet'
  };
}

function demoMal() {
  const p = apnePerioder()[0];
  if (!p) return [];
  const felles = { player_id: DEMO_SPILLER.id, period_id: p.id, status: 'aktiv', reflection: null, created_at: new Date().toISOString() };
  return [
    Object.assign({ id: 'demo-mal-1', goal: 'Bruke svak fot i pasningsøvelser og småbanespill',
      how: '20 pasninger med venstre hver økt og 10 minutter egentrening to ganger i uka',
      coach_comment: 'Godt mål. Vi ser etter det i dobbelrondoen på tirsdager.' }, felles),
    Object.assign({ id: 'demo-mal-2', goal: 'Scanne før jeg får ballen',
      how: 'Se over skulderen to ganger før ballen kommer, særlig i possession', coach_comment: null }, felles)
  ];
}

function demoKalender() {
  const felles = { player_id: DEMO_SPILLER.id, on_date: null, note: null, title: null, ends: null };
  return [
    Object.assign({}, felles, { id: 'demo-kal-1', category: 'skole', weekdays: [1, 2, 3, 4, 5], starts: '08:30:00', ends: '15:00:00' }),
    Object.assign({}, felles, { id: 'demo-kal-2', category: 'kroppsoving', weekdays: [2], starts: '10:00:00', ends: '11:30:00' }),
    Object.assign({}, felles, { id: 'demo-kal-3', category: 'trening', title: 'JR1-trening', weekdays: [4], starts: '18:00:00', ends: '19:30:00', created_by: 'demo-trener' }),
    Object.assign({}, felles, { id: 'demo-kal-4', category: 'mat', title: 'Middag', weekdays: [1, 2, 3, 4, 5], starts: '15:30:00' }),
    Object.assign({}, felles, { id: 'demo-kal-5', category: 'sovn', title: 'Legger meg', weekdays: [1, 2, 3, 4, 5, 6, 7], starts: '22:30:00', ends: '07:00:00' })
  ];
}

function visningsBanner() {
  if (!UI.visSom) return '';
  return '<div class="visning" role="status"><p><strong>Du ser siden som ' + (UI.visSom === 'spiller' ? 'spiller' : 'forelder') + '</strong>'
    + 'Oppdiktet spiller. Ingenting lagres.</p>'
    + '<button type="button" data-handling="avslutt-visning">Avslutt</button></div>';
}

function startVisning(rolle) {
  if (!S.profil || S.profil.role !== 'trener' || UI.visSom) return;
  if (rolle !== 'spiller' && rolle !== 'forelder') return;
  UI.ekte = {
    profil: S.profil, sider: S.sider, spiller: S.spiller, samtykker: S.samtykker, hoyder: S.hoyder,
    barn: S.barn, hendelser: S.hendelser, logger: S.logger, mal: S.mal, kalender: S.kalender,
    samtaleTider: S.samtaleTider, samtaleSvar: S.samtaleSvar
  };
  UI.visSom = rolle;
  UI.kodeResultat = null;
  S.sider = Object.fromEntries(Object.entries(S.sider).filter(([, side]) => side.audience === 'alle'));
  /* Samtaletidene slik spillerne ser dem: ledig eller opptatt, uten navn. */
  S.samtaleTider = ((S.trener && S.trener.samtaleTider) || []).map((t) => ({
    id: t.id, samtale_id: t.samtale_id, starts_at: t.starts_at, ends_at: t.ends_at, ledig: !t.player_id, min: false
  }));
  S.samtaleSvar = [];
  if (rolle === 'spiller') {
    S.profil = { id: 'demo-profil', username: 'ola.n', full_name: DEMO_SPILLER.full_name, role: 'spiller', player_id: DEMO_SPILLER.id };
    S.spiller = DEMO_SPILLER;
    S.samtykker = [{ player_id: DEMO_SPILLER.id, version: KONFIG.samtykkeVersjon, accepted_at: new Date().toISOString(), withdrawn_at: null }];
    S.hoyder = demoHoyder();
    if (!S.hendelser.some(kanLogges)) {
      S.hendelser = S.hendelser.concat([demoOkt()]).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    }
    S.logger = [];
    S.mal = demoMal();
    S.kalender = demoKalender();
    S.barn = [];
  } else {
    S.profil = { id: 'demo-profil', username: 'kari.n', full_name: 'Kari Nordmann', role: 'forelder', player_id: null };
    S.spiller = null;
    S.samtykker = [];
    S.hoyder = [];
    S.logger = [];
    S.mal = [];
    S.kalender = [];
    S.barn = [DEMO_SPILLER];
  }
  gaTil(rolle === 'forelder' ? 'meg' : 'hjem');
}

function avsluttVisning() {
  if (!UI.visSom) return;
  Object.assign(S, UI.ekte);
  UI.ekte = null;
  UI.visSom = null;
  gaTil('trener');
}

/* ---------- Handlinger ---------- */

function gaTil(rute) {
  const maal = '#/' + rute;
  if (location.hash !== maal) location.hash = maal;
  else tegn();
}

const SKJEMA = {
  async 'logg-inn'(d) {
    const brukernavn = normalisertBrukernavn(d.brukernavn);
    if (!brukernavn || !d.passord) throw new Error('Skriv brukernavn og passord.');
    await api.loggInn(brukernavn, d.passord);
    await lastAlt();
    UI.melding = '';
    /* Kom han fra en lenke til en bestemt side (f.eks. #/samtale fra Hoopit), går han dit. */
    const rute = gjeldendeRute();
    gaTil(rute && SIDER[rute] ? location.hash.replace(/^#\/?/, '') : 'hjem');
  },

  async 'forste-gang'(d) {
    const kode = normalisertKode(d.kode);
    const brukernavn = normalisertBrukernavn(d.brukernavn);
    if (kode.length !== 10) throw new Error('Koden skal ha 10 tegn.');
    if (!BRUKERNAVN_RE.test(brukernavn)) throw new Error('Brukernavnet må ha 3–30 tegn: små bokstaver, tall, punktum, bindestrek eller understrek.');
    sjekkPassord(d.passord, d.passord2);
    await api.funksjon('konto', { handling: 'registrer', kode, brukernavn, passord: d.passord });
    await api.loggInn(brukernavn, d.passord);
    await lastAlt();
    UI.melding = 'Velkommen! Kontoen din er klar.';
    gaTil(S.profil && S.profil.role === 'forelder' ? 'meg' : 'hjem');
  },

  async 'nytt-passord'(d) {
    const kode = normalisertKode(d.kode);
    if (kode.length !== 10) throw new Error('Koden skal ha 10 tegn.');
    sjekkPassord(d.passord, d.passord2);
    const svar = await api.funksjon('konto', { handling: 'nytt_passord', kode, passord: d.passord });
    if (svar.brukernavn) {
      await api.loggInn(svar.brukernavn, d.passord);
      await lastAlt();
      UI.melding = 'Passordet er byttet. Brukernavnet ditt er ' + svar.brukernavn + '.';
      gaTil('hjem');
    } else {
      UI.melding = 'Passordet er byttet. Logg inn med det nye passordet.';
      gaTil('');
    }
  },

  async 'hoyde'(d) {
    const hoyde = tallFraTekst(d.cm);
    if (!(hoyde >= 120 && hoyde <= 230)) throw new Error('Skriv høyden i centimeter, for eksempel 176,5.');
    const dato = d.dato || idagStr();
    if (dato > idagStr()) throw new Error('Datoen kan ikke være fram i tid.');
    if (UI.visSom) {
      const ny = { id: 'demo-' + Date.now(), measured_on: dato, height_cm: Math.round(hoyde * 10) / 10, created_at: new Date().toISOString() };
      S.hoyder = [ny].concat(S.hoyder.filter((h) => h.measured_on !== dato)).sort((a, b) => b.measured_on.localeCompare(a.measured_on));
      UI.melding = 'Forhåndsvisning: høyden er ikke lagret.';
      tegn();
      return;
    }
    await api.rest('heights?on_conflict=player_id,measured_on', {
      metode: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      kropp: { player_id: S.profil.player_id, measured_on: dato, height_cm: Math.round(hoyde * 10) / 10 }
    });
    await lastSpiller();
    UI.melding = 'Høyden er lagret.';
    tegn();
  },

  async 'logg'(d) {
    const h = S.hendelser.find((x) => x.id === d.okt);
    if (!h) throw new Error('Fant ikke økta.');
    const rpe = Number(d.rpe);
    if (!(rpe >= 1 && rpe <= 10)) throw new Error('Velg hvor hard økta var, fra 1 til 10.');
    const minutter = heltall(d.minutter);
    if (!(minutter >= 1 && minutter <= 240)) throw new Error('Skriv hvor mange minutter du var med, for eksempel 75.');
    const bra = [d.bra1, d.bra2, d.bra3].map(tekstFelt);
    if (bra.some((s) => !s || s.length < 2)) throw new Error('Skriv tre ting som var bra.');
    const bedre = tekstFelt(d.bedre);
    if (!bedre || bedre.length < 2) throw new Error('Skriv én ting du vil bli bedre på.');
    const smerte = SMERTE_NAVN[d.smerte] ? d.smerte : 'nei';
    const kropp = {
      player_id: S.profil.player_id,
      event_id: h.id,
      rpe,
      minutes: minutter,
      pain: smerte,
      pain_where: smerte === 'nei' ? null : tekstFelt(d.hvor),
      good_1: bra[0],
      good_2: bra[1],
      good_3: bra[2],
      improve: bedre
    };
    const takk = smerte === 'mye' ? 'Takk! Økta er logget. Si fra til treneren om smertene.' : 'Takk! Økta er logget.';
    if (UI.visSom) {
      const gammel = loggFor(h.id);
      S.logger = [Object.assign({ id: 'demo-logg-' + h.id, created_at: new Date().toISOString() }, gammel || {}, kropp)]
        .concat(S.logger.filter((l) => l.event_id !== h.id));
      UI.melding = 'Forhåndsvisning: loggen er ikke lagret.';
      gaTil('uke');
      return;
    }
    await api.rest('session_logs?on_conflict=player_id,event_id', {
      metode: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      kropp
    });
    await lastSpiller();
    UI.melding = takk;
    gaTil('uke');
  },

  async 'mal'(d) {
    const trener = S.profil.role === 'trener';
    const mal = tekstFelt(d.mal);
    if (!mal || mal.length < 3) throw new Error('Skriv målet med noen få ord.');
    const kropp = { goal: mal, how: tekstFelt(d.hvordan) };
    if (d.id) {
      if (MAL_STATUS[d.status]) kropp.status = d.status;
      kropp.reflection = tekstFelt(d.refleksjon);
    } else {
      kropp.period_id = d.periode;
      if (trener) kropp.player_id = d.spiller;
    }
    if (trener) kropp.coach_comment = tekstFelt(d.kommentar);
    if (UI.visSom) {
      if (d.id) {
        S.mal = S.mal.map((m) => (m.id === d.id ? Object.assign({}, m, kropp) : m));
      } else {
        if (S.mal.filter((m) => m.period_id === d.periode).length >= 3) throw new Error('Du kan ha maks tre mål per periode.');
        S.mal = S.mal.concat([Object.assign({ id: 'demo-mal-' + Date.now(), player_id: S.profil.player_id, status: 'aktiv', reflection: null, coach_comment: null, created_at: new Date().toISOString() }, kropp)]);
      }
      UI.melding = 'Forhåndsvisning: målet er ikke lagret.';
      gaTil('meg');
      return;
    }
    if (d.id) {
      const rader = await api.rest('goals?id=eq.' + encodeURIComponent(d.id) + '&select=id', { metode: 'PATCH', prefer: 'return=representation', kropp });
      if (!rader || !rader.length) throw new Error('Målet kan ikke endres lenger.');
    } else {
      await api.rest('goals', { metode: 'POST', prefer: 'return=minimal', kropp });
    }
    UI.melding = 'Målet er lagret.';
    if (trener) {
      await lastTrener();
      gaTil('spiller?id=' + encodeURIComponent(d.spiller));
    } else {
      await lastSpiller();
      gaTil('meg');
    }
  },

  async 'oppforing'(d) {
    const valgte = Object.keys(d).filter((k) => k.startsWith('sp-') && d[k]).map((k) => k.slice(3));
    if (S.profil.role === 'trener' && !d.id && !valgte.length) throw new Error('Velg minst én spiller.');
    if (!KAL_KATEGORI[d.kat]) throw new Error('Velg hva det gjelder.');
    const dager = [1, 2, 3, 4, 5, 6, 7].filter((i) => d['dag' + i]);
    const dato = tekstFelt(d.dato);
    if (!dager.length && !dato) throw new Error('Velg hvilke dager det gjelder hver uke, eller én bestemt dag.');
    if (dager.length && dato) throw new Error('Velg enten faste dager eller én bestemt dag, ikke begge.');
    if (dato && !/^\d{4}-\d{2}-\d{2}$/.test(dato)) throw new Error('Datoen er ikke gyldig.');
    const tidRe = /^\d{2}:\d{2}(:\d{2})?$/;
    const fra = tekstFelt(d.fra);
    if (!fra || !tidRe.test(fra)) throw new Error('Skriv når det starter.');
    const til = tekstFelt(d.til);
    if (til && !tidRe.test(til)) throw new Error('Sluttiden er ikke gyldig.');
    const kropp = {
      category: d.kat,
      title: tekstFelt(d.navn),
      weekdays: dager.length ? dager : null,
      on_date: dager.length ? null : dato,
      starts: fra.slice(0, 5),
      ends: til ? til.slice(0, 5) : null,
      note: tekstFelt(d.notat)
    };
    const ukeParam = dato ? '&uke=' + mandagFor(datoFraStr(dato)).toISOString().slice(0, 10) : '';
    if (S.profil.role === 'trener') {
      if (d.id) {
        const rader = await api.rest('personal_entries?id=eq.' + encodeURIComponent(d.id) + '&select=id', { metode: 'PATCH', prefer: 'return=representation', kropp });
        if (!rader || !rader.length) throw new Error('Kunne ikke endre dette. Last siden på nytt og prøv igjen.');
        await lastTrener();
        UI.melding = 'Lagret i kalenderen til ' + spillerNavn(d.spiller) + '.';
        gaTil('spiller?id=' + encodeURIComponent(d.spiller) + ukeParam);
        return;
      }
      const spillere = valgte;
      await api.rest('personal_entries', {
        metode: 'POST',
        prefer: 'return=minimal',
        kropp: spillere.map((pid) => Object.assign({ player_id: pid }, kropp))
      });
      await lastTrener();
      UI.melding = spillere.length === 1
        ? 'Lagt inn i kalenderen til ' + spillerNavn(spillere[0]) + '.'
        : 'Lagt inn i kalenderen til ' + spillere.length + ' spillere.';
      gaTil(spillere.length === 1 ? 'spiller?id=' + encodeURIComponent(spillere[0]) + ukeParam : (d.fra === 'kalender' ? 'kalender' : 'trener'));
      return;
    }
    const tilbake = 'kalender?vis=min' + ukeParam;
    if (UI.visSom) {
      if (d.id) {
        S.kalender = S.kalender.map((o) => (o.id === d.id ? Object.assign({}, o, kropp) : o));
      } else {
        S.kalender = S.kalender.concat([Object.assign({ id: 'demo-kal-' + Date.now(), player_id: S.profil.player_id }, kropp)]);
      }
      UI.melding = 'Forhåndsvisning: kalenderen er ikke lagret.';
      gaTil(tilbake);
      return;
    }
    if (d.id) {
      const rader = await api.rest('personal_entries?id=eq.' + encodeURIComponent(d.id) + '&select=id', { metode: 'PATCH', prefer: 'return=representation', kropp });
      if (!rader || !rader.length) throw new Error('Kunne ikke endre dette. Last siden på nytt og prøv igjen.');
    } else {
      kropp.player_id = S.profil.player_id;
      await api.rest('personal_entries', { metode: 'POST', prefer: 'return=minimal', kropp });
    }
    await lastSpiller();
    UI.melding = 'Lagret i kalenderen.';
    gaTil(tilbake);
  },

  async 'hendelse'(d) {
    if (!erTrener()) return;
    const type = HENDELSE_TYPE[d.type] ? d.type : '';
    if (!type) throw new Error('Velg hva slags aktivitet det er.');
    const dato = tekstFelt(d.dato);
    if (!dato || !DATO_RE.test(dato)) throw new Error('Velg dato.');
    const start = tidVerdi(d.start, 'Starttiden er ikke gyldig.');
    if (!start) throw new Error('Skriv når den starter.');
    const slutt = tidVerdi(d.slutt, 'Sluttiden er ikke gyldig.');
    const oppmote = tidVerdi(d.oppmote, 'Oppmøtetiden er ikke gyldig.');
    if (slutt && slutt <= start) throw new Error('Slutt må være etter start.');
    if (oppmote && oppmote > start) throw new Error('Oppmøte kan ikke være etter start.');
    let datoer = [dato];
    const gjenta = d.id ? null : tekstFelt(d.gjenta);
    if (gjenta) {
      if (!DATO_RE.test(gjenta)) throw new Error('Datoen under «Gjenta» er ikke gyldig.');
      if (gjenta < dato) throw new Error('«Gjenta til og med» kan ikke være før datoen.');
      datoer = ukentligeDatoer(dato, gjenta);
      if (datoer.length > MAKS_UKER) throw new Error('Du kan legge inn maks ' + MAKS_UKER + ' uker om gangen.');
    }
    const motstander = tekstFelt(d.motstander);
    const felles = {
      kind: type,
      title: tekstFelt(d.navn) || standardTittel(type, motstander),
      location: tekstFelt(d.sted),
      opponent: motstander,
      theme: tekstFelt(d.tema),
      why: tekstFelt(d.hvorfor),
      details: tekstFelt(d.opplegg),
      status: HENDELSE_STATUS[d.status] ? d.status : 'bekreftet'
    };
    const rader = datoer.map((ds) => Object.assign({}, felles, {
      starts_at: osloTidspunkt(ds, start).toISOString(),
      ends_at: slutt ? osloTidspunkt(ds, slutt).toISOString() : null,
      meet_at: oppmote ? osloTidspunkt(ds, oppmote).toISOString() : null,
      period_id: periodeIdFor(S.perioder, ds)
    }));
    if (d.id) {
      const svar = await api.rest('events?id=eq.' + encodeURIComponent(d.id) + '&select=id', { metode: 'PATCH', prefer: 'return=representation', kropp: rader[0] });
      if (!svar || !svar.length) throw new Error('Fant ikke økta. Last siden på nytt og prøv igjen.');
    } else {
      await api.rest('events', { metode: 'POST', prefer: 'return=minimal', kropp: rader });
    }
    S.hendelser = (await api.rest('events?select=*&order=starts_at.asc')) || [];
    if (rader[0].period_id) UI.periode = rader[0].period_id;
    UI.melding = d.id ? 'Endringene er lagret. Spillerne ser dem nå.'
      : rader.length === 1 ? 'Økta er lagt inn. Spillerne ser den nå.'
        : rader.length + ' økter er lagt inn, ' + dagInfo(rader[0].starts_at).lang.toLowerCase() + ' til ' + dagInfo(rader[rader.length - 1].starts_at).lang.toLowerCase() + '.';
    gaTil('kalender');
  },

  async 'inspirasjon'(d) {
    if (S.profil.role !== 'trener') return;
    const url = tekstFelt(d.url);
    if (!url || !/^https?:\/\/\S+$/i.test(url)) throw new Error('Lim inn en lenke som starter med https://');
    if (url.length > 500) throw new Error('Lenken er for lang.');
    const tittel = tekstFelt(d.tittel);
    if (!tittel || tittel.length < 2) throw new Error('Skriv en kort tittel.');
    await api.rest('inspiration', { metode: 'POST', prefer: 'return=minimal', kropp: { url, title: tittel, note: tekstFelt(d.notat) } });
    S.inspirasjon = (await api.rest('inspiration?select=*&order=created_at.desc&limit=200')) || [];
    UI.melding = 'Delt med laget.';
    tegn();
  },

  async 'trenerkommentar'(d) {
    if (S.profil.role !== 'trener' || !d.id) return;
    await api.rest('goals?id=eq.' + encodeURIComponent(d.id), {
      metode: 'PATCH',
      prefer: 'return=minimal',
      kropp: { coach_comment: tekstFelt(d.kommentar) }
    });
    await lastTrener();
    UI.melding = 'Kommentaren er lagret.';
    tegn();
  },

  async 'samtale-annen'(d) {
    if (!SAMTALE_VALG[d.valg]) throw new Error('Velg hva som passer best.');
    const merknad = tekstFelt(d.merknad);
    if (merknad && merknad.length > 300) throw new Error('Skriv litt kortere (maks 300 tegn).');
    const har = S.samtaleTider.find((x) => x.samtale_id === d.samtale && x.min);
    if (har && !window.confirm('Da gir du fra deg tiden ' + tidTekst(har) + '. Vil du det?')) {
      throw new Error('Svaret er ikke sendt. Du har fortsatt tiden ' + tidTekst(har) + '.');
    }
    if (UI.visSom) {
      S.samtaleTider = S.samtaleTider.map((x) => (x.samtale_id === d.samtale && x.min ? Object.assign({}, x, { ledig: true, min: false }) : x));
      S.samtaleSvar = S.samtaleSvar.filter((s) => s.samtale_id !== d.samtale)
        .concat([{ samtale_id: d.samtale, player_id: S.profil.player_id, valg: d.valg, merknad, created_at: new Date().toISOString() }]);
      UI.melding = 'Forhåndsvisning: svaret er ikke sendt.';
      tegn();
      window.scrollTo(0, 0);
      return;
    }
    await api.rest('rpc/samtale_annen_losning', { metode: 'POST', kropp: { p_samtale: d.samtale, p_valg: d.valg, p_merknad: merknad } });
    await lastSamtaler();
    UI.melding = 'Takk! Treneren tar kontakt for å avtale.';
    tegn();
    window.scrollTo(0, 0);
  },

  async 'samtale-sett-inn'(d) {
    if (!erTrener()) return;
    if (!d.spiller) throw new Error('Velg spiller.');
    if (!d.tid) throw new Error('Velg tid.');
    const x = (S.trener.samtaleTider || []).find((y) => y.id === d.tid);
    await api.rest('rpc/book_samtaletid', { metode: 'POST', kropp: { p_tid: d.tid, p_spiller: d.spiller } });
    await lastSamtaler();
    UI.melding = spillerNavn(d.spiller) + ' er satt inn' + (x ? ' ' + tidTekst(x) : '') + '.';
    tegn();
    window.scrollTo(0, 0);
  },

  async 'bytt-passord'(d) {
    if (UI.visSom) throw new Error('Du kan ikke bytte passord i forhåndsvisningen.');
    sjekkPassord(d.passord, d.passord2);
    await api.brukerOppdater({ password: d.passord });
    UI.melding = 'Passordet er byttet.';
    tegn();
  },

  async 'ny-kode'(d) {
    const rolle = d.rolle;
    if (!ROLLE_NAVN[rolle]) throw new Error('Velg rolle.');
    const kropp = { purpose: 'ny_konto', role: rolle, full_name: null, player_id: null };
    if (rolle === 'spiller' || rolle === 'forelder') {
      if (!d.spiller) throw new Error(rolle === 'spiller' ? 'Velg spilleren.' : 'Velg barnet til forelderen.');
      kropp.player_id = d.spiller;
    }
    if (rolle === 'forelder' || rolle === 'trener') {
      const navn = String(d.navn || '').trim();
      if (navn.length < 2) throw new Error('Skriv navnet til den som skal ha kontoen.');
      kropp.full_name = navn;
    }
    if (rolle === 'spiller' && S.trener.profiler.some((p) => p.role === 'spiller' && p.player_id === d.spiller)) {
      throw new Error('Spilleren har allerede konto. Bruk «Nytt passord» hvis passordet er glemt.');
    }
    const rader = await api.rest('invites?select=code,purpose,role,full_name,player_id,user_id', { metode: 'POST', prefer: 'return=representation', kropp });
    const kode = rader[0];
    await lastTrener();
    UI.kodeResultat = { kode: kode.code, gjelder: kodeGjelder(kode), tekst: invitasjonTekst(kode.code, 'ny') };
    tegn();
    window.scrollTo(0, 0);
  },

  async 'passord-kode'(d) {
    if (!d.bruker) throw new Error('Velg hvem som trenger nytt passord.');
    const rader = await api.rest('invites?select=code,purpose,role,full_name,player_id,user_id', {
      metode: 'POST',
      prefer: 'return=representation',
      kropp: { purpose: 'nytt_passord', user_id: d.bruker }
    });
    const kode = rader[0];
    await lastTrener();
    UI.kodeResultat = { kode: kode.code, gjelder: kodeGjelder(kode), tekst: invitasjonTekst(kode.code, 'passord') };
    tegn();
    window.scrollTo(0, 0);
  }
};

async function vedSkjema(e) {
  const skjema = e.target.closest('form[data-skjema]');
  if (!skjema) return;
  e.preventDefault();
  const handling = SKJEMA[skjema.dataset.skjema];
  if (!handling) return;
  const data = Object.fromEntries(new FormData(skjema).entries());
  const knapp = skjema.querySelector('button[type="submit"]');
  const knappTekst = knapp ? knapp.textContent : '';
  const feilfelt = skjema.querySelector('.skjemafeil');
  if (feilfelt) feilfelt.hidden = true;
  if (knapp) {
    knapp.disabled = true;
    knapp.textContent = 'Vent …';
  }
  try {
    await handling(data);
  } catch (feil) {
    if (feil instanceof ApiFeil && feil.status === 401 && !api.okt) {
      nullstill();
      UI.melding = 'Du ble logget ut. Logg inn på nytt.';
      gaTil('');
      return;
    }
    if (document.body.contains(skjema)) {
      if (feilfelt) {
        feilfelt.textContent = feiltekst(feil);
        feilfelt.hidden = false;
        /* Feilmeldingen står nederst i skjemaet: sørg for at den synes over tastaturet og menyen. */
        feilfelt.scrollIntoView({ block: 'nearest', behavior: bevegelse() ? 'smooth' : 'auto' });
        if (bevegelse()) gsap.from(feilfelt, { autoAlpha: 0, y: -4, duration: 0.2, ease: 'power3.out', clearProps: 'opacity,visibility,transform' });
      }
      if (knapp) {
        knapp.disabled = false;
        knapp.textContent = knappTekst;
      }
    }
  }
}

async function utfor(arbeid) {
  try {
    await arbeid();
  } catch (feil) {
    if (feil instanceof ApiFeil && feil.status === 401 && !api.okt) {
      nullstill();
      UI.melding = 'Du ble logget ut. Logg inn på nytt.';
      gaTil('');
      return;
    }
    UI.melding = '';
    alertFeil(feiltekst(feil));
  }
}

function alertFeil(tekst) {
  const main = document.getElementById('innhold');
  if (!main) return;
  const p = document.createElement('p');
  p.className = 'varsel feil';
  p.setAttribute('role', 'alert');
  p.textContent = tekst;
  main.prepend(p);
  window.scrollTo(0, 0);
}

async function vedKlikk(e) {
  const el = e.target.closest('[data-handling]');
  if (!el) return;
  const h = el.dataset.handling;
  if (h === 'periode') {
    UI.periode = el.dataset.id;
    tegn();
  } else if (h === 'fase') {
    UI.fase = el.dataset.navn;
    tegn();
  } else if (h === 'filter') {
    if (el.dataset.gruppe === 'program') UI.programFilter = el.dataset.verdi;
    else UI.ovelseFilter = el.dataset.verdi;
    UI.animerListe = true;
    tegn();
  } else if (h === 'galleri') {
    apneGalleri(Number(el.dataset.i));
  } else if (h === 'formasjon') {
    UI.formasjon = el.dataset.id;
    byttFormasjon(el.closest('.brett-kort'), el.dataset.id);
  } else if (h === 'spill-fase') {
    spillFase(el.closest('.fase-kort'), bevegelse());
  } else if (h === 'spill') {
    const i = S.inspirasjon.find((x) => x.id === el.dataset.id);
    const k = i && kildeFor(i.url);
    if (!k || !k.innbygg) return;
    const ramme = document.createElement('div');
    ramme.className = 'feed-media spiller ' + k.type + ' ' + k.format;
    ramme.innerHTML = '<iframe src="' + esc(k.innbygg) + '" title="' + esc(i.title) + '" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    el.replaceWith(ramme);
  } else if (h === 'demo3d') {
    apneDemo(el.dataset.id, el);
  } else if (h === 'vis-som') {
    startVisning(el.dataset.rolle);
  } else if (h === 'avslutt-visning') {
    avsluttVisning();
  } else if (h === 'logg-ut') {
    if (UI.visSom) {
      alertFeil('Du ser siden som ' + UI.visSom + '. Trykk «Avslutt» øverst for å gå tilbake.');
      return;
    }
    await api.loggUt();
    nullstill();
    gaTil('');
  } else if (h === 'prov-igjen') {
    await last();
  } else if (h === 'lukk-kode') {
    UI.kodeResultat = null;
    tegn();
  } else if (h === 'kopier') {
    const kilde = document.getElementById(el.dataset.kilde);
    if (!kilde) return;
    try {
      await navigator.clipboard.writeText(kilde.value);
      el.textContent = 'Kopiert!';
    } catch (feil) {
      kilde.focus();
      kilde.select();
      el.textContent = 'Merk og kopier teksten';
    }
  } else if (h === 'samtykke-gi') {
    if (UI.visSom) {
      S.samtykker = S.samtykker.filter((c) => c.player_id !== el.dataset.spiller)
        .concat([{ player_id: el.dataset.spiller, version: KONFIG.samtykkeVersjon, accepted_at: new Date().toISOString(), withdrawn_at: null }]);
      UI.melding = 'Forhåndsvisning: samtykket er ikke lagret.';
      tegn();
      return;
    }
    el.disabled = true;
    await utfor(async () => {
      const spiller = el.dataset.spiller;
      const filter = 'player_id=eq.' + encodeURIComponent(spiller) + '&parent_id=eq.' + encodeURIComponent(S.profil.id)
        + '&version=eq.' + encodeURIComponent(KONFIG.samtykkeVersjon);
      const finnes = S.samtykker.some((c) => c.player_id === spiller && c.version === KONFIG.samtykkeVersjon);
      if (finnes) await api.rest('consents?' + filter, { metode: 'PATCH', prefer: 'return=minimal', kropp: { withdrawn_at: null } });
      else await api.rest('consents', { metode: 'POST', prefer: 'return=minimal', kropp: { player_id: spiller, parent_id: S.profil.id, version: KONFIG.samtykkeVersjon } });
      await lastForelder();
      UI.melding = 'Takk! Samtykket er registrert.';
      tegn();
    });
  } else if (h === 'samtykke-trekk') {
    if (!window.confirm('Vil du trekke samtykket? Da kan spilleren ikke legge inn nye opplysninger.')) return;
    if (UI.visSom) {
      const naa = new Date().toISOString();
      S.samtykker = S.samtykker.map((c) => (c.player_id === el.dataset.spiller && !c.withdrawn_at ? Object.assign({}, c, { withdrawn_at: naa }) : c));
      UI.melding = 'Forhåndsvisning: samtykket er ikke endret.';
      tegn();
      return;
    }
    el.disabled = true;
    await utfor(async () => {
      const filter = 'player_id=eq.' + encodeURIComponent(el.dataset.spiller) + '&parent_id=eq.' + encodeURIComponent(S.profil.id) + '&withdrawn_at=is.null';
      await api.rest('consents?' + filter, { metode: 'PATCH', prefer: 'return=minimal', kropp: { withdrawn_at: new Date().toISOString() } });
      await lastForelder();
      UI.melding = 'Samtykket er trukket.';
      tegn();
    });
  } else if (h === 'slett-hoyde') {
    if (!window.confirm('Slette denne målingen?')) return;
    if (UI.visSom) {
      S.hoyder = S.hoyder.filter((x) => x.id !== el.dataset.id);
      UI.melding = 'Forhåndsvisning: målingen er ikke slettet.';
      tegn();
      return;
    }
    await utfor(async () => {
      await api.rest('heights?id=eq.' + encodeURIComponent(el.dataset.id), { metode: 'DELETE', prefer: 'return=minimal' });
      await lastSpiller();
      UI.melding = 'Målingen er slettet.';
      tegn();
    });
  } else if (h === 'slett-logg') {
    if (!window.confirm('Slette loggen for denne økta?')) return;
    if (UI.visSom) {
      S.logger = S.logger.filter((l) => l.id !== el.dataset.id);
      UI.melding = 'Forhåndsvisning: loggen er ikke slettet.';
      gaTil('meg');
      return;
    }
    await utfor(async () => {
      await api.rest('session_logs?id=eq.' + encodeURIComponent(el.dataset.id), { metode: 'DELETE', prefer: 'return=minimal' });
      await lastSpiller();
      UI.melding = 'Loggen er slettet.';
      gaTil('meg');
    });
  } else if (h === 'slett-oppforing') {
    if (!window.confirm('Slette dette fra kalenderen?')) return;
    if (UI.visSom) {
      S.kalender = S.kalender.filter((o) => o.id !== el.dataset.id);
      UI.melding = 'Forhåndsvisning: ingenting er slettet.';
      gaTil('kalender?vis=min');
      return;
    }
    await utfor(async () => {
      const trener = S.profil.role === 'trener';
      const o = trener && S.trener.kalender.find((x) => x.id === el.dataset.id);
      await api.rest('personal_entries?id=eq.' + encodeURIComponent(el.dataset.id), { metode: 'DELETE', prefer: 'return=minimal' });
      UI.melding = 'Slettet fra kalenderen.';
      if (trener) {
        await lastTrener();
        gaTil(o ? 'spiller?id=' + encodeURIComponent(o.player_id) : 'trener');
      } else {
        await lastSpiller();
        gaTil('kalender?vis=min');
      }
    });
  } else if (h === 'slett-hendelse') {
    if (!window.confirm('Slette økta? Den forsvinner fra kalenderen til alle spillerne.')) return;
    await utfor(async () => {
      let rader;
      try {
        rader = await api.rest('events?id=eq.' + encodeURIComponent(el.dataset.id) + '&select=id', { metode: 'DELETE', prefer: 'return=representation' });
      } catch (feil) {
        if (feil instanceof ApiFeil && feil.kode === '23503') throw new Error('Noen har logget økta, så den kan ikke slettes. Velg «Avlyst» i stedet.');
        throw feil;
      }
      if (!rader || !rader.length) throw new Error('Fant ikke økta. Last siden på nytt og prøv igjen.');
      S.hendelser = (await api.rest('events?select=*&order=starts_at.asc')) || [];
      UI.melding = 'Økta er slettet.';
      gaTil('kalender');
    });
  } else if (h === 'oppdater') {
    location.reload();
  } else if (h === 'slett-inspirasjon') {
    if (!window.confirm('Slette innlegget fra feeden?')) return;
    const innlegg = S.inspirasjon.find((x) => x.id === el.dataset.id);
    const bilde = innlegg && innlegg.image_id && !S.inspirasjon.some((x) => x.id !== innlegg.id && x.image_id === innlegg.image_id)
      ? innlegg.image_id : null;
    await utfor(async () => {
      await api.rest('inspiration?id=eq.' + encodeURIComponent(el.dataset.id), { metode: 'DELETE', prefer: 'return=minimal' });
      if (bilde) await api.rest('media?id=eq.' + encodeURIComponent(bilde), { metode: 'DELETE', prefer: 'return=minimal' }).catch(() => null);
      S.inspirasjon = (await api.rest('inspiration?select=*&order=created_at.desc&limit=200')) || [];
      UI.melding = 'Slettet.';
      tegn();
    });
  } else if (h === 'slett-mal') {
    if (!window.confirm('Slette målet?')) return;
    const trener = S.profil.role === 'trener';
    if (UI.visSom) {
      S.mal = S.mal.filter((m) => m.id !== el.dataset.id);
      UI.melding = 'Forhåndsvisning: målet er ikke slettet.';
      gaTil('meg');
      return;
    }
    await utfor(async () => {
      const m = trener && S.trener.mal.find((x) => x.id === el.dataset.id);
      await api.rest('goals?id=eq.' + encodeURIComponent(el.dataset.id), { metode: 'DELETE', prefer: 'return=minimal' });
      UI.melding = 'Målet er slettet.';
      if (trener) {
        await lastTrener();
        gaTil(m ? 'spiller?id=' + encodeURIComponent(m.player_id) : 'trener');
      } else {
        await lastSpiller();
        gaTil('meg');
      }
    });
  } else if (h === 'book-samtale') {
    await bookSamtale(el);
  } else if (h === 'avbestill-samtale') {
    const har = S.samtaleTider.find((x) => x.samtale_id === el.dataset.samtale && x.min);
    if (!har || !window.confirm('Gi fra deg tiden ' + tidTekst(har) + '? Da kan noen andre ta den.')) return;
    if (UI.visSom) {
      S.samtaleTider = S.samtaleTider.map((x) => (x.id === har.id ? Object.assign({}, x, { ledig: true, min: false }) : x));
      UI.melding = 'Forhåndsvisning: ingenting er endret.';
      tegn();
      return;
    }
    el.disabled = true;
    await samtaleHandling(() => api.rest('rpc/avbestill_samtaletid', { metode: 'POST', kropp: { p_samtale: el.dataset.samtale } }), 'Tiden er gitt fra deg.');
  } else if (h === 'samtale-apen') {
    if (!erTrener()) return;
    const apne = el.dataset.apen === 'ja';
    if (!window.confirm(apne
      ? 'Åpne påmeldingen nå? Spillerne kan booke med en gang.'
      : 'Stenge påmeldingen? Spillerne kan ikke booke, bytte eller svare før du åpner igjen.')) return;
    el.disabled = true;
    await samtaleHandling(async () => {
      const rader = await api.rest('samtaler?id=eq.' + encodeURIComponent(el.dataset.id) + '&select=id', { metode: 'PATCH', prefer: 'return=representation', kropp: { apen: apne } });
      if (!rader || !rader.length) throw new Error('Fikk ikke endret påmeldingen. Last siden på nytt.');
    }, apne ? 'Påmeldingen er åpen. Send meldingen i Hoopit nå.' : 'Påmeldingen er stengt.');
  } else if (h === 'samtale-frigjor') {
    if (!erTrener()) return;
    const x = (S.trener.samtaleTider || []).find((y) => y.id === el.dataset.id);
    if (!x || !window.confirm('Frigjøre ' + tidTekst(x) + ' for ' + spillerNavn(x.player_id) + '?')) return;
    el.disabled = true;
    await samtaleHandling(async () => {
      const rader = await api.rest('samtale_tider?id=eq.' + encodeURIComponent(x.id) + '&select=id', { metode: 'PATCH', prefer: 'return=representation', kropp: { player_id: null, booked_at: null } });
      if (!rader || !rader.length) throw new Error('Fikk ikke frigjort tiden. Last siden på nytt.');
    }, tidTekst(x) + ' er ledig igjen.');
  } else if (h === 'samtale-fjern-svar') {
    if (!erTrener()) return;
    if (!window.confirm('Fjerne svaret fra ' + spillerNavn(el.dataset.spiller) + '? Da havner han under «Ikke svart».')) return;
    el.disabled = true;
    await samtaleHandling(() => api.rest('samtale_svar?samtale_id=eq.' + encodeURIComponent(el.dataset.samtale)
      + '&player_id=eq.' + encodeURIComponent(el.dataset.spiller), { metode: 'DELETE', prefer: 'return=minimal' }), 'Svaret er fjernet.');
  } else if (h === 'slett-kode') {
    if (!window.confirm('Slette koden? Den kan ikke brukes etterpå.')) return;
    await utfor(async () => {
      await api.rest('invites?code=eq.' + encodeURIComponent(el.dataset.kode), { metode: 'DELETE', prefer: 'return=minimal' });
      await lastTrener();
      UI.melding = 'Koden er slettet.';
      tegn();
    });
  }
}

/* ---------- Ny versjon av siden ---------- */

/*
 * index.html laster app.js?v=… der v endres for hver ny versjon. Nettleseren kan likevel vise
 * en gammel kopi en stund etter at siden er oppdatert, og en app på hjemskjermen lastes sjelden
 * på nytt. Derfor sjekker siden ved start og når den vises igjen om index.html peker på en ny
 * versjon, og viser i så fall en knapp for å laste inn på nytt.
 */
const VERSJON = (() => {
  try {
    return new URL(document.currentScript.src).searchParams.get('v') || '';
  } catch (e) {
    return '';
  }
})();
let sistSjekket = 0;

function nyVersjonFra(html) {
  const funnet = String(html).match(/app\.js\?v=([\w-]+)/);
  return funnet && funnet[1] !== VERSJON ? funnet[1] : '';
}

async function sjekkVersjon() {
  if (!VERSJON || document.querySelector('.oppdatering') || Date.now() - sistSjekket < 60000) return;
  sistSjekket = Date.now();
  try {
    const svar = await fetch(location.pathname + '?versjon=' + Date.now(), { cache: 'no-store' });
    if (svar.ok && nyVersjonFra(await svar.text())) visOppdatering();
  } catch (e) {
    /* uten nett: prøver igjen neste gang siden vises */
  }
}

function visOppdatering() {
  const el = document.createElement('div');
  el.className = 'oppdatering';
  el.setAttribute('role', 'status');
  el.innerHTML = '<p><strong>Siden er oppdatert</strong>Last inn på nytt for å få det nyeste.</p>'
    + '<button type="button" data-handling="oppdater">Last inn</button>';
  document.body.appendChild(el);
  if (bevegelse()) gsap.from(el, { autoAlpha: 0, y: 24, duration: 0.35, ease: 'power3.out', clearProps: 'opacity,visibility,transform' });
}

/* Ikon i én felles strek (1,8 px, runde ender). */
function ikon(sti) {
  return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + sti + '</svg>';
}

/* «Ola Nordmann» → «ON» */
function initialer(navn) {
  const deler = String(navn || '').trim().split(/\s+/).filter(Boolean);
  if (!deler.length) return '?';
  return (deler[0][0] + (deler.length > 1 ? deler[deler.length - 1][0] : '')).toUpperCase();
}

function lasteskjerm() {
  return '<div class="lasteskjerm" role="status"><img src="img/kolbotn-logo.png" alt="" width="62" height="75">'
    + '<span class="stripebar" aria-hidden="true"></span><p>Laster</p></div>';
}

/* ---------- Stripetelleren ----------
 * Antall og fremdrift tegnet som de loddrette stripene i Kolbotn-skjoldet. Hver stripe er én økt
 * (eller én dag). pa = gjennomført/logget, bom = ikke logget, naa = neste eller pågår,
 * fram = kommer, avlyst = avlyst.
 */
function stripeteller(tilstander, etikett, lav) {
  return '<div class="stripeteller' + (lav ? ' lav' : '') + '"'
    + (etikett ? ' role="img" aria-label="' + esc(etikett) + '"' : ' aria-hidden="true"') + '>'
    + tilstander.map((t) => '<span' + (t ? ' class="' + t + '"' : '') + '></span>').join('') + '</div>';
}

function stripeForklaring(typer) {
  const navn = { pa: 'Logget', bom: 'Ikke logget', fram: 'Kommer', avlyst: 'Avlyst', spilt: 'Spilt' };
  return '<p class="stripe-forklaring">' + typer.map((t) => '<span><i class="' + (t === 'spilt' ? 'pa' : t) + '"></i>' + navn[t] + '</span>').join('') + '</p>';
}

/* Lagets økter, kamper og cuper i en periode, i rekkefølge. */
function okterIPeriode(p) {
  return S.hendelser.filter((h) => {
    if (!LOGG_TYPER.includes(h.kind)) return false;
    const dag = osloDatoStr(new Date(h.starts_at));
    return h.period_id === p.id || (dag >= p.start_date && dag <= p.end_date);
  }).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
}

/* Stripene for en periode. Personlig: logget eller ikke logget for de øktene som er spilt. */
function periodeStriper(p, personlig) {
  const okter = okterIPeriode(p);
  const naa = Date.now();
  let nesteMerket = false;
  const tilstander = okter.map((h) => {
    if (h.status === 'avlyst') return 'avlyst';
    const start = new Date(h.starts_at).getTime();
    const ferdig = sluttTid(h).getTime() < naa;
    if (start <= naa && !ferdig) return 'naa';
    if (ferdig) return personlig ? (loggFor(h.id) ? 'pa' : 'bom') : 'pa';
    if (!nesteMerket) {
      nesteMerket = true;
      return 'naa';
    }
    return 'fram';
  });
  const spilt = okter.filter((h) => h.status !== 'avlyst' && sluttTid(h).getTime() < naa);
  return { okter, tilstander, spilt, logget: spilt.filter((h) => loggFor(h.id)).length };
}

function personligVisning() {
  return S.profil.role === 'spiller' && harSamtykke(S.profil.player_id);
}

/* ---------- Neste økt: tavla ---------- */
function nesteOkt() {
  const naa = new Date();
  return S.hendelser.find((h) => sluttTid(h) >= naa && h.status !== 'avlyst') || null;
}

function nedtellingTekst(h) {
  const naa = Date.now();
  const start = new Date(h.starts_at).getTime();
  const slutt = sluttTid(h).getTime();
  if (naa >= start && naa <= slutt) return { tekst: 'Pågår nå', live: true };
  if (start < naa) return { tekst: 'Ferdig', live: false };
  const min = Math.max(1, Math.round((start - naa) / 60000));
  if (min < 60) return { tekst: 'Om ' + min + ' min', live: false };
  const timer = Math.floor(min / 60);
  if (timer < 24) {
    const rest = min % 60;
    return { tekst: 'Om ' + timer + ' t' + (rest ? ' ' + rest + ' min' : ''), live: false };
  }
  const dager = Math.round((datoFraStr(osloDatoStr(new Date(start))) - datoFraStr(idagStr())) / DAG_MS);
  return { tekst: dager <= 1 ? 'I morgen' : 'Om ' + dager + ' dager', live: false };
}

function nedtelling(h) {
  const n = nedtellingTekst(h);
  return '<span class="nedtelling' + (n.live ? ' live' : '') + '" data-okt="' + esc(h.id) + '">'
    + '<span class="prikk" aria-hidden="true"></span><span class="nt-tekst">' + esc(n.tekst) + '</span></span>';
}

/* Nedtellingen oppdateres hvert halve minutt mens siden er synlig. */
function oppdaterNedtellinger() {
  document.querySelectorAll('.nedtelling[data-okt]').forEach((el) => {
    const h = S.hendelser.find((x) => x.id === el.dataset.okt);
    if (!h) return;
    const n = nedtellingTekst(h);
    const t = el.querySelector('.nt-tekst');
    if (t && t.textContent !== n.tekst) t.textContent = n.tekst;
    el.classList.toggle('live', n.live);
  });
}

function dagTekst(tidspunkt) {
  const dag = osloDatoStr(new Date(tidspunkt));
  const d = dagInfo(tidspunkt);
  if (dag === idagStr()) return 'I dag · ' + d.lang.toLowerCase();
  if (dag === osloDatoStr(new Date(Date.now() + DAG_MS))) return 'I morgen · ' + d.lang.toLowerCase();
  return d.lang;
}

/* Tema, hvorfor og opplegg for en økt (oppmøte og sted står allerede på tavla). */
function oktDetaljer(h) {
  const rader = [];
  if (h.theme) rader.push(faktaRad(IKON.tema, 'Tema', '<span>' + esc(h.theme) + '</span>'));
  if (h.why) rader.push(faktaRad(IKON.hvorfor, 'Hvorfor', '<span>' + esc(h.why) + '</span>'));
  if (h.details) rader.push(faktaRad(IKON.info, 'Opplegg', '<div class="tekst-md">' + oppleggHtml(h.details) + '</div>'));
  return rader;
}

/* Neste økt som en resultattavle: stor tid, dag, sted og nedtelling. Kort på Hjem, hel på Denne uka. */
function tavle(h, hel) {
  if (!h) {
    return '<section class="tavle tom"><div class="tavle-hode"><h2>Neste økt</h2></div>'
      + '<p class="tavle-tid"><span class="siffer">Ikke lagt inn</span></p>'
      + '<p class="dempet liten">Treninger og kamper kommer her når tidene er klare.</p></section>';
  }
  const kamp = h.kind === 'kamp' || h.kind === 'cup';
  const fakta = [];
  if (h.meet_at) fakta.push('<li>' + IKON.klokke + 'Oppmøte ' + esc(klokke(h.meet_at)) + '</li>');
  if (h.location) fakta.push('<li>' + IKON.sted + esc(h.location) + '</li>');
  if (h.opponent) fakta.push('<li>' + IKON.motstander + esc(h.opponent) + '</li>');
  const kropp = '<div class="tavle-hode"><h2>' + (kamp ? 'Neste kamp' : 'Neste økt') + '</h2>' + nedtelling(h) + '</div>'
    + '<p class="tavle-dag">' + esc(dagTekst(h.starts_at)) + '</p>'
    + '<p class="tavle-tid"><span class="siffer">' + esc(klokke(h.starts_at)) + '</span>'
    + (h.ends_at ? '<span class="slutt">–' + esc(klokke(h.ends_at)) + '</span>' : '') + '</p>'
    + '<p class="tavle-navn">' + esc(h.title) + merkelapp(h) + '</p>'
    + (fakta.length ? '<ul class="tavle-fakta">' + fakta.join('') + '</ul>' : '');
  if (!hel) {
    return '<a class="tavle" href="#/uke">' + kropp
      + '<span class="tavle-videre">' + (h.theme || h.details ? 'Se opplegget og resten av uka' : 'Se resten av uka') + '<span class="chevron" aria-hidden="true"></span></span></a>';
  }
  const detaljer = oktDetaljer(h);
  return '<section class="tavle">' + kropp
    + (detaljer.length ? '<div class="fakta">' + detaljer.join('') + '</div>' : '')
    + (erTrener() ? endreLenke(h) : '') + '</section>';
}

/* ---------- Ukestripe ---------- */
function ukestripe(mandag) {
  const idag = idagStr();
  const naa = new Date();
  let html = '<div class="ukestripe" role="list" aria-label="Dagene i uka">';
  for (let i = 0; i < 7; i++) {
    const dag = new Date(mandag.getTime() + i * DAG_MS);
    const ds = dag.toISOString().slice(0, 10);
    const okter = S.hendelser.filter((h) => osloDatoStr(new Date(h.starts_at)) === ds);
    const aktive = okter.filter((h) => h.status !== 'avlyst');
    const kl = ['ukedag'];
    if (aktive.length) kl.push('okt');
    else if (okter.length) kl.push('avlyst');
    if (ds === idag) kl.push('idag');
    else if (ds < idag) kl.push('forbi');
    if (aktive.length && aktive.every((h) => sluttTid(h) < naa)) kl.push('ferdig');
    const beskrivelse = UKEDAG_LANG[i] + ' ' + dag.getUTCDate() + '. ' + MND[dag.getUTCMonth()] + ': '
      + (aktive.length ? aktive.map((h) => h.title + ' ' + klokke(h.starts_at)).join(', ') : (okter.length ? 'avlyst' : 'ingenting'));
    html += '<div class="' + kl.join(' ') + '" role="listitem" aria-label="' + esc(beskrivelse) + '">'
      + '<small>' + esc(UKEDAG_KORT[i]) + '</small><b>' + dag.getUTCDate() + '</b><i></i></div>';
  }
  return html + '</div>';
}

/* ---------- Perioden med stripeteller ---------- */
function periodeKort(p, medLenke) {
  const pn = periodeNavn(p);
  const personlig = personligVisning();
  const { okter, tilstander, spilt, logget } = periodeStriper(p, personlig);
  const planlagt = okter.filter((h) => h.status !== 'avlyst').length;
  let setning = '';
  if (personlig && spilt.length) setning = 'Du har logget <b>' + logget + '</b> av <b>' + spilt.length + '</b> økter så langt';
  else if (planlagt) setning = '<b>' + spilt.length + '</b> av <b>' + planlagt + '</b> økter er spilt';
  const typer = personlig ? ['pa', 'bom', 'fram'] : ['spilt', 'fram'];
  if (okter.some((h) => h.status === 'avlyst')) typer.push('avlyst');
  return '<section class="kort periode-kort"><h2>' + esc(pn.kort + ' · ' + pn.navn) + '</h2>'
    + '<p class="sidehode-meta">' + esc(periodeTekst(p)) + '</p>'
    + (p.focus ? '<p class="periode-fokus">' + esc(p.focus) + '</p>' : '')
    + (okter.length
      ? stripeteller(tilstander, (personlig ? 'Logget ' + logget + ' av ' + spilt.length : spilt.length + ' av ' + planlagt + ' økter spilt') + ' i ' + pn.kort)
        + (setning ? '<p class="stor-setning">' + setning + '</p>' : '') + stripeForklaring(typer)
      : '')
    + (medLenke ? '<a class="lenkeknapp" href="#/kalender">Se perioden i kalenderen</a>' : '') + '</section>';
}

/* ---------- Innlogging ---------- */
/* Kveldslys over Sofiemyr: to lyskjegler og banelinjene i perspektiv. Bare tegning, ingen bilder. */
function inngangLys() {
  return '<div class="inngang-lys" aria-hidden="true"><svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice">'
    + '<defs><radialGradient id="lyskjegle" cx="0.5" cy="0" r="1" fx="0.5" fy="0">'
    + '<stop offset="0" stop-color="#9ED2FF" stop-opacity="0.42"/><stop offset="0.55" stop-color="#1B6FC4" stop-opacity="0.1"/><stop offset="1" stop-color="#1B6FC4" stop-opacity="0"/></radialGradient>'
    + '<radialGradient id="lyskilde"><stop offset="0" stop-color="#F4F9FF"/><stop offset="0.35" stop-color="#9ED2FF" stop-opacity="0.5"/><stop offset="1" stop-color="#1B6FC4" stop-opacity="0"/></radialGradient></defs>'
    + '<path class="kjegle" d="M52 18 L-160 560 L250 560 Z"/><path class="kjegle" d="M348 18 L150 560 L560 560 Z"/>'
    + '<circle cx="52" cy="18" r="34" fill="url(#lyskilde)"/><circle cx="348" cy="18" r="34" fill="url(#lyskilde)"/>'
    + '<g class="banelinje"><path d="M60 520 L340 520 L620 820 L-220 820 Z"/><path d="M-12 660 L412 660"/>'
    + '<ellipse cx="200" cy="660" rx="96" ry="30"/><path d="M150 520 L156 548 L244 548 L250 520"/></g>'
    + '</svg></div>';
}

/* ---------- Meg ---------- */
/* Fargen til en belastning 1–10: rolig blått til hardt rødt, samme skala som i loggen. */
const RPE_FARGE = ['#8FD8E8', '#86CFF0', '#7CC4FF', '#8FC9E8', '#B9D88F', '#DDD877', '#F6C768', '#FBA968', '#FF9378', '#FF7E7E'];

function rpeFarge(n) {
  return RPE_FARGE[Math.min(10, Math.max(1, Math.round(n))) - 1];
}

/* Perioden så langt, med egne tall i en setning og stripene for loggede økter. */
function megPeriode() {
  const p = periodeFor(S.perioder, idagStr());
  if (!p || p.start_date > idagStr()) return '';
  const pn = periodeNavn(p);
  const { tilstander, spilt, logget } = periodeStriper(p, true);
  if (!tilstander.length) return '';
  const ids = new Set(okterIPeriode(p).map((h) => h.id));
  const logger = S.logger.filter((l) => ids.has(l.event_id));
  const minutter = logger.reduce((sum, l) => sum + (l.minutes || 0), 0);
  const smerter = logger.filter((l) => l.pain !== 'nei').length;
  const deler = [];
  if (logger.length) deler.push('snitt belastning ' + desimal(snitt(logger.map((l) => l.rpe))));
  if (minutter) deler.push(minutter + ' minutter');
  if (logger.length) deler.push(smerter ? 'smerter etter ' + smerter + (smerter === 1 ? ' økt' : ' økter') : 'ingen smerter');
  return '<section class="kort periode-kort"><h2>' + esc(pn.kort + ' så langt') + '</h2>'
    + '<p class="stor-setning">' + (spilt.length ? 'Du har logget <b>' + logget + '</b> av <b>' + spilt.length + '</b> økter' : 'Første økt i perioden er ikke spilt ennå') + '</p>'
    + stripeteller(tilstander, 'Logget ' + logget + ' av ' + spilt.length + ' økter i ' + pn.kort)
    + stripeForklaring(['pa', 'bom', 'fram'])
    + (deler.length ? '<p class="dempet liten">' + esc(stor(deler.join(' · '))) + '</p>' : '') + '</section>';
}

/* Belastning per økt (1–10) for de siste loggede øktene, som søyler. */
function megBelastning() {
  const rader = S.logger
    .map((l) => ({ l, h: S.hendelser.find((x) => x.id === l.event_id) }))
    .filter((x) => x.h)
    .sort((a, b) => new Date(a.h.starts_at) - new Date(b.h.starts_at))
    .slice(-8);
  if (rader.length < 2) {
    return '<section class="kort"><h2>Belastning per økt</h2><p class="dempet">Etter to loggede økter ser du belastningen din her, økt for økt.</p></section>';
  }
  return '<section class="kort graf-kort"><h2>Belastning per økt</h2>'
    + belastningGraf(rader.map((x) => ({ dag: dagInfo(x.h.starts_at), rpe: x.l.rpe, min: x.l.minutes })))
    + '<p class="dempet liten">Hvor hard økta var for deg, fra 1 (veldig lett) til 10 (maks). Trenerne bruker det til å justere mengden.</p></section>';
}

function belastningGraf(rader) {
  const B = 320;
  const H = 176;
  const topp = 22;
  const bunn = 136;
  const venstre = 6;
  const hoyre = 300;
  const steg = (hoyre - venstre) / rader.length;
  const bredde = Math.min(26, steg * 0.56);
  const y = (v) => bunn - (v / 10) * (bunn - topp);
  let svg = '<svg class="graf" viewBox="0 0 ' + B + ' ' + H + '" role="img" aria-label="'
    + esc('Belastning per økt: ' + rader.map((r) => r.dag.kort + ' ' + r.dag.dato + ' ' + r.rpe).join(', ')) + '">'
    + '<line class="rutenett" x1="' + venstre + '" x2="' + hoyre + '" y1="' + y(5) + '" y2="' + y(5) + '"/>'
    + '<line class="rutenett" x1="' + venstre + '" x2="' + hoyre + '" y1="' + y(10) + '" y2="' + y(10) + '"/>'
    + '<text x="' + (hoyre + 6) + '" y="' + (y(10) + 4) + '">10</text><text x="' + (hoyre + 6) + '" y="' + (y(5) + 4) + '">5</text>'
    + '<line class="akse" x1="' + venstre + '" x2="' + hoyre + '" y1="' + bunn + '" y2="' + bunn + '"/>';
  rader.forEach((r, i) => {
    const x = venstre + steg * i + steg / 2;
    const h = Math.max(4, bunn - y(r.rpe));
    svg += '<rect class="soyle" x="' + (x - bredde / 2).toFixed(1) + '" y="' + (bunn - h).toFixed(1) + '" width="' + bredde.toFixed(1) + '" height="' + h.toFixed(1)
      + '" rx="5" fill="' + rpeFarge(r.rpe) + '"/>'
      + '<text class="verdi" x="' + x.toFixed(1) + '" y="' + (bunn - h - 7).toFixed(1) + '" text-anchor="middle">' + r.rpe + '</text>'
      + '<text x="' + x.toFixed(1) + '" y="' + (bunn + 17) + '" text-anchor="middle">' + esc(r.dag.kort) + '</text>'
      + '<text x="' + x.toFixed(1) + '" y="' + (bunn + 31) + '" text-anchor="middle">' + esc(r.dag.dato) + '</text>';
  });
  return svg + '</svg>';
}

/* Høyden over tid: linje med punkter, eldste til venstre. */
function hoydeGraf(hoyder) {
  const B = 320;
  const H = 150;
  const topp = 22;
  const bunn = 112;
  const venstre = 14;
  const hoyre = 306;
  const verdier = hoyder.map((h) => Number(h.height_cm));
  const min = Math.floor(Math.min(...verdier) - 0.5);
  const maks = Math.ceil(Math.max(...verdier) + 0.5);
  const x = (i) => venstre + (hoyder.length === 1 ? (hoyre - venstre) / 2 : (i * (hoyre - venstre)) / (hoyder.length - 1));
  const y = (v) => bunn - ((v - min) / Math.max(1, maks - min)) * (bunn - topp);
  const pts = hoyder.map((h, i) => [x(i), y(Number(h.height_cm))]);
  const linje = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const flate = linje + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + bunn + ' L' + pts[0][0].toFixed(1) + ' ' + bunn + ' Z';
  let svg = '<svg class="graf" viewBox="0 0 ' + B + ' ' + H + '" role="img" aria-label="'
    + esc('Høyde over tid: ' + hoyder.map((h) => datoUtenAar(h.measured_on) + ' ' + cm(h.height_cm) + ' cm').join(', ')) + '">'
    + '<defs><linearGradient id="hoydeflate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7CC4FF" stop-opacity="0.32"/><stop offset="1" stop-color="#7CC4FF" stop-opacity="0"/></linearGradient></defs>'
    + '<line class="akse" x1="' + venstre + '" x2="' + hoyre + '" y1="' + bunn + '" y2="' + bunn + '"/>'
    + '<path class="flate-hoyde" d="' + flate + '"/><path class="linje-hoyde" d="' + linje + '"/>';
  pts.forEach((p, i) => {
    const siste = i === pts.length - 1;
    svg += '<circle class="punkt' + (siste ? ' siste' : '') + '" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + (siste ? 5.5 : 4) + '"/>'
      + '<text x="' + p[0].toFixed(1) + '" y="' + (bunn + 18) + '" text-anchor="middle">' + esc(MND_KORT[datoFraStr(hoyder[i].measured_on).getUTCMonth()]) + '</text>';
    if (i === 0 || siste) {
      svg += '<text class="verdi" x="' + p[0].toFixed(1) + '" y="' + (p[1] - 11).toFixed(1) + '" text-anchor="' + (i === 0 ? 'start' : 'end') + '">' + esc(cm(hoyder[i].height_cm)) + '</text>';
    }
  });
  return svg + '</svg>';
}

/* ---------- Mer ---------- */
function antallDemoer(tekst) {
  const ider = new Set();
  for (const linje of String(tekst || '').split('\n')) {
    const m = linje.trim().match(DEMO_RE);
    if (m && m[1] !== 'fargerop') ider.add(m[1]);
  }
  return ider.size;
}

/* Små tegninger til hver rad på Mer, tegnet i samme strek som banelinjene. */
const MENY_FIGUR = {
  egentrening: '<svg viewBox="0 0 96 76" aria-hidden="true"><path d="M8 62h80" stroke="rgba(236,244,240,.35)" stroke-width="2"/>'
    + '<path d="M70 62l5-12 5 12z" fill="#F6C768"/><path d="M14 62l5-12 5 12z" fill="#F6C768" opacity=".6"/>'
    + '<g fill="none" stroke="#7CC4FF" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">'
    + '<path d="M44 26l-4 15 9 7 3 13"/><path d="M40 41l-9 6-6 9"/><path d="M45 29l10 6 8-3"/><path d="M44 29l-9 3-5 7"/></g>'
    + '<circle cx="48" cy="17" r="5.5" fill="#7CC4FF"/></svg>',
  treningsbank: '<svg viewBox="0 0 96 76" aria-hidden="true"><g font-family="Barlow Condensed, sans-serif" font-weight="700" font-size="40" fill="none" stroke-width="1.5">'
    + '<text x="12" y="48" stroke="rgba(124,196,255,.45)">01</text><text x="40" y="64" stroke="#7CC4FF">17</text></g></svg>',
  spillmodell: '<svg viewBox="0 0 96 76" aria-hidden="true"><rect x="10" y="6" width="76" height="64" rx="4" fill="#0F3324" stroke="rgba(236,244,240,.5)" stroke-width="1.5"/>'
    + '<path d="M10 38h76" stroke="rgba(236,244,240,.5)" stroke-width="1.5"/><circle cx="48" cy="38" r="8" fill="none" stroke="rgba(236,244,240,.5)" stroke-width="1.5"/>'
    + '<g fill="#F4F9FF">' + [[48, 64], [24, 54], [40, 56], [56, 56], [72, 54], [48, 44], [34, 40], [62, 40], [26, 22], [48, 18], [70, 22]]
      .map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="3.4"/>').join('') + '</g></svg>',
  plan: '<svg viewBox="0 0 96 76" aria-hidden="true"><g>' + [0, 1, 2, 3, 4, 5, 6, 7].map((i) => '<rect x="' + (12 + i * 9.5) + '" y="' + (16 + (i === 0 ? 0 : 0)) + '" width="6" height="44" rx="2" fill="'
    + (i === 0 ? '#7CC4FF' : i < 3 ? 'rgba(124,196,255,.45)' : 'rgba(27,111,196,.45)') + '"/>').join('') + '</g></svg>',
  sesong: '<svg viewBox="0 0 96 76" aria-hidden="true"><path d="M38 6l10 22M58 6L48 28" stroke="#1B6FC4" stroke-width="8"/>'
    + '<circle cx="48" cy="44" r="20" fill="#E7B64B"/><circle cx="48" cy="44" r="14" fill="none" stroke="#FFF1C2" stroke-width="2" opacity=".7"/>'
    + '<path d="M48 35l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L48 49.3l-5.6 2.9 1.1-6.2-4.5-4.4 6.2-.9z" fill="#FFF1C2"/></svg>',
  samtale: '<svg viewBox="0 0 96 76" aria-hidden="true"><rect x="16" y="14" width="44" height="30" rx="10" fill="rgba(124,196,255,.25)" stroke="#7CC4FF" stroke-width="2"/>'
    + '<rect x="38" y="32" width="44" height="30" rx="10" fill="#7CC4FF"/></svg>',
  meg: '<svg viewBox="0 0 96 76" aria-hidden="true"><path d="M30 14h36l12 10-7 9-5-4v37H30V29l-5 4-7-9z" fill="#1B6FC4"/>'
    + '<g fill="#F4F9FF">' + [34, 43, 52, 61].map((x) => '<rect x="' + x + '" y="16" width="4" height="50"/>').join('') + '</g></svg>'
};

/* ---------- Egentrening ---------- */
const KAT_IKON = { ball: 'ball', sprint: 'lyn', styrke: 'vekt', annet: 'balanse' };

function katMerke(kat, stor) {
  const k = KAT_IKON[kat] ? kat : 'annet';
  return '<span class="kat-merke kat-' + k + (stor ? ' stor' : '') + '" aria-hidden="true">' + IKON[KAT_IKON[k]] + '</span>';
}

function filterChip(gruppe, verdi, navn, antall, valgt) {
  return '<button type="button" class="chip" data-handling="filter" data-gruppe="' + gruppe + '" data-verdi="' + esc(verdi) + '" aria-pressed="' + (verdi === valgt) + '">'
    + esc(navn) + (antall != null ? ' <span class="antall">' + antall + '</span>' : '') + '</button>';
}

function programBoks(p) {
  const antall = antallDemoer(p.body);
  return '<a class="program-boks" href="#/egentrening?id=' + esc(encodeURIComponent(p.id)) + '">' + katMerke(p.category)
    + '<span class="program-innhold"><span class="program-navn">' + esc(p.title) + '</span>'
    + '<span class="program-meta">' + esc([p.minutes ? p.minutes + ' min' : '', p.summary || ''].filter(Boolean).join(' · ')) + '</span>'
    + (p.purpose ? '<span class="program-tekst">' + esc(p.purpose) + '</span>' : '') + '</span>'
    + (antall ? '<span class="program-3d">' + antall + ' i 3D</span>' : '<span class="chevron" aria-hidden="true"></span>') + '</a>';
}

/* «Tenk på:» nederst i en øvelse blir en egen boks. */
function tenkPa(html) {
  return html.replace(/<p><strong>Tenk på:<\/strong>\s*([\s\S]*?)<\/p>/g,
    (_, tekst) => '<div class="tenk-pa">' + IKON.lyspaere + '<p><strong>Tenk på</strong>' + tekst + '</p></div>');
}

/* ---------- Sesongen 2026 ----------
 * Resultatene er offentlige (NFF, arrangørene og Oppegård Avis). Ingen spillernavn.
 */
const SESONG_2026 = {
  serie: { navn: 'G15 1. divisjon B, avdeling 01', kamper: 22, seire: 17, uavgjort: 1, tap: 4, mal: '97–23', poeng: 52 },
  cuper: [
    ['gull', '1', 'OBOS Cup', '5 seire av 5, 20–5 i mål. Finale 6–0 mot Holmen på Vallhall 7. november.'],
    ['solv', '2', 'Adidas Cup', 'Finale mot Varegg/Sandviken etter seier over KFUM, Hasle-Løren og Flint.'],
    ['solv', '2', 'LUX Invite B2011, Sverige', '3 seire, 1 uavgjort og 2 tap. Finale mot Bærum.'],
    ['bronse', '3', 'YES Cup, Milano', 'Bronsefinale 2–2 mot Syngenta, seier på straffer.'],
    ['kvart', 'KF', 'Norway Cup', 'Kvartfinale i A-sluttspillet. 6 seire og 1 uavgjort, 24–4 i mål.'],
    ['kvart', 'SF', 'Stjernecup, Hamar', 'Semifinale for elitelaget.']
  ]
};

function visSesong() {
  const s = SESONG_2026.serie;
  return '<header class="sidehode"><h1>Sesongen 2026</h1><p class="sidehode-meta">Kolbotn G15 · G2011</p></header>'
    + bannerbilde('sesong')
    + '<section class="seriegull"><h2>Seriegull</h2><p>' + esc(s.navn) + '. Tittelen ble sikret med 8–0 borte mot Korsvoll 25. oktober.</p>'
    + '<div class="seriegull-tall">'
    + [[s.kamper, 'kamper'], [s.seire, 'seire'], [s.uavgjort, 'uavgjort'], [s.tap, 'tap'], [s.mal, 'mål'], [s.poeng, 'poeng']]
      .map(([tall, navn]) => '<div><b>' + esc(String(tall)) + '</b><span>' + esc(navn) + '</span></div>').join('')
    + '</div></section>'
    + '<section class="uke"><h2>Cupene</h2><ul class="trofeliste">'
    + SESONG_2026.cuper.map(([klasse, merke, navn, tekst]) => '<li><span class="medalje ' + klasse + '" aria-hidden="true">' + esc(merke) + '</span>'
      + '<div><b>' + esc(navn) + ' · ' + esc({ gull: 'gull', solv: 'sølv', bronse: 'bronse' }[klasse] || (merke === 'KF' ? 'kvartfinale' : 'semifinale')) + '</b><span>' + esc(tekst) + '</span></div></li>').join('')
    + '</ul></section>'
    + galleriHtml()
    + '<p class="dempet liten">Kilder: NFF, arrangørene og Oppegård Avis.</p>';
}

/* ---------- Sesongen i bilder ----------
 * Bildene og videoene ligger kryptert i img/feed/, og nøklene i media, som bare innloggede kan lese.
 * Hva som vises og i hvilken rekkefølge, står i siden «sesong-bilder» (JSON):
 * { topp: { sesong: media-id, spillmodell: media-id },
 *   kapitler: [{ tittel, tekst, elementer: [{ bilde: id } | { video: id, plakat: id }] }] }
 */
let GALLERI = null;
let galleriLukk = null;

function galleri() {
  const side = S.sider && S.sider['sesong-bilder'];
  const kilde = side ? side.body : '';
  if (!GALLERI || GALLERI.kilde !== kilde) {
    let d = {};
    try {
      d = kilde ? JSON.parse(kilde) : {};
    } catch (e) {
      d = {};
    }
    const gyldig = (e) => e && (typeof e.bilde === 'string' || (typeof e.video === 'string' && typeof e.plakat === 'string'));
    const kapitler = (Array.isArray(d.kapitler) ? d.kapitler : [])
      .map((k) => ({ tittel: String((k && k.tittel) || ''), tekst: String((k && k.tekst) || ''), elementer: (k && Array.isArray(k.elementer) ? k.elementer : []).filter(gyldig) }))
      .filter((k) => k.elementer.length);
    GALLERI = {
      kilde,
      topp: d.topp && typeof d.topp === 'object' ? d.topp : {},
      kapitler,
      alle: kapitler.flatMap((k) => k.elementer.map((e) => Object.assign({ kapittel: k.tittel }, e)))
    };
  }
  return GALLERI;
}

function bannerbilde(hvor) {
  const id = galleri().topp[hvor];
  return typeof id === 'string' ? '<img class="bannerbilde" data-bilde="' + esc(id) + '" alt="">' : '';
}

function galleriHtml() {
  const G = galleri();
  if (!G.alle.length) return '';
  let n = 0;
  return '<section class="galleri"><h2>Sesongen i bilder</h2>'
    + G.kapitler.map((k) => '<div class="galleri-kapittel"><div class="galleri-hode"><h3>' + esc(k.tittel) + '</h3>'
      + (k.tekst ? '<span>' + esc(k.tekst) + '</span>' : '') + '</div><div class="galleri-rad">'
      + k.elementer.map((e) => {
        const i = n++;
        return '<button type="button" class="galleri-flis' + (e.video ? ' video' : '') + '" data-handling="galleri" data-i="' + i + '" aria-label="'
          + (e.video ? 'Spill av videoen' : 'Vis bildet') + '"><img data-bilde="' + esc(e.video ? e.plakat : e.bilde) + '" alt="">'
          + (e.video ? '<span class="galleri-spill" aria-hidden="true">' + IKON.spill + '</span>' : '') + '</button>';
      }).join('') + '</div></div>').join('')
    + '</section>';
}

/* Bildene i fullskjerm: sveip eller piltaster for neste, Esc eller krysset for å lukke. */
function apneGalleri(start) {
  const alle = galleri().alle;
  if (!alle.length) return;
  if (galleriLukk) galleriLukk();
  let i = Math.max(0, Math.min(alle.length - 1, start || 0));
  let teller = 0;
  const fokus = document.activeElement;
  const lag = document.createElement('div');
  lag.className = 'galleri-lag';
  lag.setAttribute('role', 'dialog');
  lag.setAttribute('aria-modal', 'true');
  lag.setAttribute('aria-label', 'Sesongen i bilder');
  const pil = (d) => '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  lag.innerHTML = '<div class="galleri-topp"><span class="galleri-teller"></span>'
    + '<button type="button" class="galleri-lukk" aria-label="Lukk">' + pil('M6 6l12 12M18 6 6 18') + '</button></div>'
    + '<div class="galleri-scene"></div><p class="galleri-tekst"></p>'
    + '<button type="button" class="galleri-pil forrige" aria-label="Forrige">' + pil('M15 5l-7 7 7 7') + '</button>'
    + '<button type="button" class="galleri-pil neste" aria-label="Neste">' + pil('M9 5l7 7-7 7') + '</button>';
  document.body.appendChild(lag);
  document.body.classList.add('galleri-apen');
  const scene = lag.querySelector('.galleri-scene');
  const tekst = lag.querySelector('.galleri-tekst');
  const stopp = () => scene.querySelectorAll('video').forEach((v) => v.pause());
  const vis = async (ny, retning) => {
    i = (ny + alle.length) % alle.length;
    const e = alle[i];
    const min = ++teller;
    stopp();
    lag.querySelector('.galleri-teller').textContent = (i + 1) + ' / ' + alle.length + ' · ' + e.kapittel;
    tekst.textContent = '';
    scene.innerHTML = '<p class="galleri-laster" role="status">' + (e.video ? 'Laster videoen …' : 'Laster …') + '</p>';
    const [b, p] = await Promise.all([hentBilde(e.video || e.bilde), e.video ? hentBilde(e.plakat) : null]);
    if (min !== teller) return;
    if (!b) {
      scene.innerHTML = '<p class="galleri-laster">Dette kunne ikke vises.</p>';
      return;
    }
    let el;
    if (e.video) {
      el = document.createElement('video');
      el.controls = true;
      el.playsInline = true;
      el.setAttribute('playsinline', '');
      if (p) el.poster = p.url;
      el.src = b.url;
    } else {
      el = document.createElement('img');
      el.src = b.url;
      el.alt = b.alt;
    }
    el.className = 'galleri-medie' + (retning > 0 ? ' fra-hoyre' : retning < 0 ? ' fra-venstre' : '');
    scene.innerHTML = '';
    scene.appendChild(el);
    tekst.textContent = b.alt;
    if (e.video) el.play().catch(() => {});
    for (const n of [alle[(i + 1) % alle.length], alle[(i - 1 + alle.length) % alle.length]]) hentBilde(n.video ? n.plakat : n.bilde);
  };
  const tast = (ev) => {
    if (ev.key === 'Escape') lukk();
    else if (ev.key === 'ArrowRight') vis(i + 1, 1);
    else if (ev.key === 'ArrowLeft') vis(i - 1, -1);
  };
  const lukk = () => {
    stopp();
    document.removeEventListener('keydown', tast);
    window.removeEventListener('hashchange', lukk);
    lag.remove();
    document.body.classList.remove('galleri-apen');
    galleriLukk = null;
    if (fokus && fokus.isConnected && fokus.focus) fokus.focus();
  };
  galleriLukk = lukk;
  document.addEventListener('keydown', tast);
  window.addEventListener('hashchange', lukk);
  lag.querySelector('.galleri-lukk').addEventListener('click', lukk);
  lag.querySelector('.forrige').addEventListener('click', () => vis(i - 1, -1));
  lag.querySelector('.neste').addEventListener('click', () => vis(i + 1, 1));
  let x0 = null;
  scene.addEventListener('pointerdown', (ev) => { x0 = ev.target.tagName === 'VIDEO' ? null : ev.clientX; });
  scene.addEventListener('pointerup', (ev) => {
    if (x0 == null) return;
    const dx = ev.clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 50) vis(i + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  });
  vis(i, 0);
  lag.querySelector('.galleri-lukk').focus();
}

/* ---------- Spillmodell: taktikkbrettet ----------
 * Banen er 68 × 105 meter, tegnet i tidels meter (680 × 1050). Vi angriper oppover.
 * Formasjonene og situasjonene er en del av spillmodellen. De ligger derfor i databasen (siden
 * «spillmodell-tavler», bare for innloggede), ikke i dette offentlige repoet. Innholdet er JSON:
 * { basis: id, formasjoner: { id: { navn, pos: [[x, y] × 11], tekst: [11 merker] } },
 *   faser: { 'fasenavn i små bokstaver': { ball, motstandere, start, steg } } }
 * Hvert steg i en fase: t (sekunder), lop [brikke, x, y], pasning [fra, til], flytt, skift, skiftTil,
 * sone [type, x, y, b, h], soneFlytt, stengt, tekst [x, y, tekst], merke (med mx/my for å flytte merket).
 * Brikkene 0–10 er de samme spillerne i alle formasjonene, så de kan gli fra én til en annen.
 */
let TAVLER = null;

function tavler() {
  const side = S.sider && S.sider['spillmodell-tavler'];
  const kilde = side ? side.body : '';
  if (!TAVLER || TAVLER.kilde !== kilde) {
    let d = {};
    try {
      d = kilde ? JSON.parse(kilde) : {};
    } catch (e) {
      d = {};
    }
    const formasjoner = d.formasjoner && typeof d.formasjoner === 'object' ? d.formasjoner : {};
    const ider = Object.keys(formasjoner).filter((id) => Array.isArray(formasjoner[id].pos) && formasjoner[id].pos.length === 11);
    const basis = ider.includes(d.basis) ? d.basis : ider[0] || null;
    const faser = {};
    for (const [navn, f] of Object.entries(d.faser && typeof d.faser === 'object' ? d.faser : {})) {
      const ballOk = Array.isArray(f && f.ball) || (Number.isInteger(f && f.ball) && f.ball >= 0 && f.ball < 11);
      if (f && ballOk && Array.isArray(f.motstandere) && Array.isArray(f.steg)) faser[navn] = f;
    }
    TAVLER = { kilde, formasjoner, ider, basis, faser };
  }
  return TAVLER;
}


function baneTegning() {
  let s = '<rect class="gress-a" x="-20" y="-20" width="720" height="1090" rx="18"/>';
  for (let i = 0; i < 10; i += 2) s += '<rect class="gress-b" x="0" y="' + i * 105 + '" width="680" height="105"/>';
  s += '<g class="kritt"><rect x="0" y="0" width="680" height="1050"/><path d="M0 525H680"/><circle cx="340" cy="525" r="91.5"/>'
    + '<rect x="138.5" y="0" width="403" height="165"/><rect x="248.5" y="0" width="183" height="55"/><path d="M266.9 165A91.5 91.5 0 0 0 413.1 165"/>'
    + '<rect x="138.5" y="885" width="403" height="165"/><rect x="248.5" y="995" width="183" height="55"/><path d="M266.9 885A91.5 91.5 0 0 1 413.1 885"/>'
    + '<rect x="303.4" y="-12" width="73.2" height="12"/><rect x="303.4" y="1050" width="73.2" height="12"/></g>'
    + '<circle class="kritt-prikk" cx="340" cy="525" r="5"/><circle class="kritt-prikk" cx="340" cy="110" r="4"/><circle class="kritt-prikk" cx="340" cy="940" r="4"/>';
  return s;
}

function brikke(i, x, y, tekst) {
  return '<g class="brikke' + (i === 0 ? ' keeper' : '') + '" data-id="' + i + '" transform="translate(' + Number(x) + ' ' + Number(y) + ')"><circle r="34"/><text>' + esc(tekst) + '</text></g>';
}

function formasjonsbrett(id) {
  const T = tavler();
  const f = T.formasjoner[id] || T.formasjoner[T.basis];
  return '<svg class="taktikkbrett formasjon" viewBox="-20 -20 720 1090" role="img" aria-label="' + esc('Formasjon ' + f.navn + ', vi angriper oppover') + '">'
    + baneTegning() + '<g class="brikker">' + f.pos.map(([x, y], i) => brikke(i, x, y, f.tekst[i])).join('') + '</g></svg>';
}

/* Sluttposisjonen til hver brikke etter alle stegene (brukes når det ikke animeres). */
function faseBrett(navn, fase) {
  const b = tavler().formasjoner[tavler().basis];
  const startPos = b.pos.map((p, i) => (fase.start && fase.start[i] ? fase.start[i] : p));
  const ballStart = Array.isArray(fase.ball) ? fase.ball : [startPos[fase.ball][0] + 26, startPos[fase.ball][1] - 26];
  return '<svg class="taktikkbrett fase" viewBox="-20 -20 720 1090" role="img" aria-label="' + esc('Situasjon: ' + navn) + '">'
    + baneTegning() + '<g class="soner"></g><g class="streker"></g>'
    + '<g class="motstandere">' + fase.motstandere.map(([x, y], i) => '<g class="motstander" data-id="' + i + '" transform="translate(' + Number(x) + ' ' + Number(y) + ')"><circle r="25"/></g>').join('') + '</g>'
    + '<g class="brikker">' + startPos.map(([x, y], i) => brikke(i, x, y, b.tekst[i])).join('') + '</g>'
    + '<g class="ball-g" transform="translate(' + Number(ballStart[0]) + ' ' + Number(ballStart[1]) + ')"><circle class="ball" r="14"/></g>'
    + '<g class="merker"></g></svg>';
}

/* Glir brikkene over til en annen formasjon. */
function byttFormasjon(kort, id) {
  const f = tavler().formasjoner[id];
  if (!kort || !f) return;
  kort.querySelectorAll('.formasjonsvalg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  const svg = kort.querySelector('.taktikkbrett');
  if (svg) svg.setAttribute('aria-label', 'Formasjon ' + f.navn + ', vi angriper oppover');
  kort.querySelectorAll('.brikke').forEach((g) => {
    const i = Number(g.dataset.id);
    const [x, y] = f.pos[i];
    const t = g.querySelector('text');
    if (bevegelse()) {
      gsap.to(g, { x, y, duration: 0.6, ease: 'power3.inOut', delay: Math.abs(5 - i) * 0.012 });
      if (t.textContent !== f.tekst[i]) gsap.to(t, { opacity: 0, duration: 0.15, onComplete: () => { t.textContent = f.tekst[i]; gsap.to(t, { opacity: 1, duration: 0.2 }); } });
    } else {
      g.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
      t.textContent = f.tekst[i];
    }
  });
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(navn, attr, forelder) {
  const e = document.createElementNS(SVG_NS, navn);
  for (const k in attr) e.setAttribute(k, attr[k]);
  if (forelder) forelder.appendChild(e);
  return e;
}

function pilhode(gruppe, a, b, klasse) {
  const v = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const s = 16;
  const p = [[b[0], b[1]], [b[0] - s * Math.cos(v - 0.45), b[1] - s * Math.sin(v - 0.45)], [b[0] - s * Math.cos(v + 0.45), b[1] - s * Math.sin(v + 0.45)]];
  return svgEl('polygon', { points: p.map((q) => q.join(',')).join(' '), class: klasse, fill: klasse === 'lop-pil' ? '#7CC4FF' : '#fff' }, gruppe);
}

function merkeTekst(gruppe, x, y, tekst) {
  const t = svgEl('text', { x: Math.min(640, Math.max(40, x)), y, class: 'merke-tekst' }, gruppe);
  t.textContent = tekst;
  return t;
}

/* Spiller av en situasjon på brettet. Uten bevegelse vises sluttbildet med alle strekene. */
function spillFase(kort, animer) {
  if (!kort) return;
  const T = tavler();
  const fase = T.faser[kort.dataset.fase];
  const svg = kort.querySelector('.taktikkbrett.fase');
  if (!fase || !svg || !T.basis) return;
  if (kort._tl) kort._tl.kill();
  const soner = svg.querySelector('.soner');
  const streker = svg.querySelector('.streker');
  const merker = svg.querySelector('.merker');
  soner.innerHTML = '';
  streker.innerHTML = '';
  merker.innerHTML = '';
  const start = T.formasjoner[T.basis].pos.map((p, i) => (fase.start && fase.start[i] ? fase.start[i].slice() : p.slice()));
  const pos = start.map((p) => p.slice());
  const mot = fase.motstandere.map((p) => p.slice());
  const brikker = [...svg.querySelectorAll('.brikke')];
  const motstandere = [...svg.querySelectorAll('.motstander')];
  const ball = svg.querySelector('.ball-g');
  const ballVed = (i) => [pos[i][0] + 26, pos[i][1] - 26];
  let ballPos = Array.isArray(fase.ball) ? fase.ball.slice() : ballVed(fase.ball);
  const tl = animer ? gsap.timeline() : null;
  brikker.forEach((g, i) => (animer ? gsap.set(g, { x: start[i][0], y: start[i][1] }) : g.setAttribute('transform', 'translate(' + start[i][0] + ' ' + start[i][1] + ')')));
  motstandere.forEach((g, i) => (animer ? gsap.set(g, { x: mot[i][0], y: mot[i][1] }) : g.setAttribute('transform', 'translate(' + mot[i][0] + ' ' + mot[i][1] + ')')));
  if (animer) gsap.set(ball, { x: ballPos[0], y: ballPos[1] });
  const flyttBrikke = (g, x, y, t, varighet) => {
    if (animer) tl.to(g, { x, y, duration: varighet, ease: 'power2.inOut' }, t);
    else g.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
  };
  const vis = (el, t) => {
    if (animer) tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power1.out' }, t);
  };
  const tegnStrek = (el, t, varighet) => {
    if (!animer) return;
    const l = el.getTotalLength();
    tl.fromTo(el, { strokeDasharray: l + ' ' + l, strokeDashoffset: l }, { strokeDashoffset: 0, duration: varighet, ease: 'power2.inOut',
      onComplete: () => { el.style.strokeDasharray = ''; el.style.strokeDashoffset = ''; } }, t);
  };
  for (const s of fase.steg) {
    const t = s.t;
    if (s.lop) {
      const [i, x, y] = s.lop;
      const a = pos[i].slice();
      const b = [x, y];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const slutt = [b[0] - ((b[0] - a[0]) / d) * 40, b[1] - ((b[1] - a[1]) / d) * 40];
      const sti = svgEl('path', { d: 'M' + a[0] + ' ' + a[1] + ' L' + slutt[0].toFixed(1) + ' ' + slutt[1].toFixed(1), class: 'lop' }, streker);
      const hode = pilhode(streker, a, slutt, 'lop-pil');
      tegnStrek(sti, t, 0.8);
      vis(hode, t + 0.7);
      flyttBrikke(brikker[i], x, y, t + 0.1, 0.9);
      pos[i] = b;
      if (s.merke) vis(merkeTekst(merker, x + (s.mx || 0), y + (s.my != null ? s.my : (y > a[1] ? 70 : -50)), s.merke), t + 0.5);
    }
    if (s.pasning) {
      const til = s.pasning[1];
      const a = ballPos.slice();
      const b = ballVed(til);
      const sti = svgEl('path', { d: 'M' + a[0] + ' ' + a[1] + ' L' + b[0] + ' ' + b[1], class: 'pasning' }, streker);
      const hode = pilhode(streker, a, b, 'pasning-pil');
      vis(sti, t);
      vis(hode, t + 0.45);
      if (animer) tl.to(ball, { x: b[0], y: b[1], duration: 0.5, ease: 'power2.out' }, t);
      ballPos = b;
      if (s.merke) vis(merkeTekst(merker, (a[0] + b[0]) / 2 + (s.mx || 0), (a[1] + b[1]) / 2 - 18 + (s.my || 0), s.merke), t + 0.3);
    }
    if (s.flytt && s.flytt.length) {
      for (const [j, x, y] of s.flytt) {
        flyttBrikke(motstandere[j], x, y, t, 0.8);
        mot[j] = [x, y];
      }
    }
    if (s.skift) {
      for (const [j, dx] of s.skift) {
        flyttBrikke(brikker[j], pos[j][0] + dx, pos[j][1], t, 0.9);
        pos[j] = [pos[j][0] + dx, pos[j][1]];
      }
    }
    if (s.skiftTil) {
      for (const [j, x, y] of s.skiftTil) {
        flyttBrikke(brikker[j], x, y, t, 0.8);
        pos[j] = [x, y];
      }
    }
    if (s.sone) {
      const [type, x, y, w, h] = s.sone;
      const r = svgEl('rect', { x, y, width: w, height: h, rx: 22, class: type }, soner);
      vis(r, t);
    }
    if (s.soneFlytt) {
      const r = soner.lastElementChild;
      if (r && !animer) r.setAttribute('x', String(Number(r.getAttribute('x')) + s.soneFlytt));
      else if (r && animer) tl.to(r, { x: s.soneFlytt, duration: 0.9, ease: 'power2.inOut' }, t);
    }
    if (s.stengt) {
      const [x1, y1, x2, y2] = s.stengt;
      const sti = svgEl('path', { d: 'M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2, class: 'pasning stengt' }, streker);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const kryss = svgEl('path', { d: 'M' + (mx - 18) + ' ' + (my - 18) + 'L' + (mx + 18) + ' ' + (my + 18) + 'M' + (mx + 18) + ' ' + (my - 18) + 'L' + (mx - 18) + ' ' + (my + 18), stroke: '#FF8E8E', 'stroke-width': 7, 'stroke-linecap': 'round' }, merker);
      vis(sti, t);
      vis(kryss, t + 0.35);
      vis(merkeTekst(merker, mx, my + 64, 'Stengt'), t + 0.4);
    }
    if (s.tekst) vis(merkeTekst(merker, s.tekst[0], s.tekst[1], s.tekst[2]), t + 0.3);
    if (s.merkeVed) {
      const [i, tekst] = s.merkeVed;
      vis(merkeTekst(merker, pos[i][0], pos[i][1] + 62, tekst), t);
      if (animer) tl.fromTo(brikker[i].querySelector('circle'), { attr: { r: 27 } }, { attr: { r: 34 }, duration: 0.25, yoyo: true, repeat: 1 }, t);
    }
  }
  if (!animer) ball.setAttribute('transform', 'translate(' + ballPos[0] + ' ' + ballPos[1] + ')');
  kort._tl = tl;
}

/* Stripene og grafene bygges opp første gang en side vises i økta, ikke hver gang. */
function animerData(rute) {
  if (!bevegelse()) return;
  UI.animert = UI.animert || {};
  if (UI.animert[rute]) return;
  UI.animert[rute] = true;
  document.querySelectorAll('#innhold .stripeteller').forEach((s) => {
    gsap.from(s.children, { scaleY: 0.08, opacity: 0.3, duration: 0.42, ease: 'power3.out', stagger: { amount: Math.min(0.36, s.children.length * 0.03) }, clearProps: 'transform,opacity' });
  });
  document.querySelectorAll('#innhold .graf .soyle').forEach((r, i) => {
    gsap.from(r, { scaleY: 0, duration: 0.5, ease: 'power3.out', delay: 0.05 + i * 0.035, clearProps: 'transform' });
  });
  document.querySelectorAll('#innhold .graf .linje-hoyde').forEach((p) => {
    const l = p.getTotalLength();
    gsap.fromTo(p, { strokeDasharray: l + ' ' + l, strokeDashoffset: l }, { strokeDashoffset: 0, duration: 0.8, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' });
  });
  document.querySelectorAll('#innhold .taktikkbrett.formasjon .brikke').forEach((g, i) => {
    gsap.from(g, { opacity: 0, scale: 0.6, transformOrigin: '50% 50%', duration: 0.4, ease: 'power3.out', delay: 0.04 + i * 0.03 });
  });
}

function etterTegning(nySide) {
  plasserFanePille();
  oppdaterNedtellinger();
  const rute = gjeldendeRute();
  if (rute === 'spillmodell') {
    const kort = document.querySelector('.fase-kort');
    if (kort) {
      /* Ny fase spilles av. Tegnes siden på nytt av en annen grunn, vises sluttbildet. */
      const ny = UI.faseSpilt !== kort.dataset.fase || nySide;
      UI.faseSpilt = kort.dataset.fase;
      spillFase(kort, ny && bevegelse());
    }
  }
  if (nySide) animerData(rute);
}

/* ---------- Bevegelse etter tegning ---------- */
/* Pillen i fanebaren ligger under aktiv fane og glir når man bytter fane. */
function plasserFanePille() {
  const nav = document.querySelector('.fanebar');
  const pille = nav && nav.querySelector('.fane-pille');
  const aktiv = nav && nav.querySelector('.fane[aria-current="page"]');
  if (!pille) return;
  if (!aktiv) {
    pille.style.opacity = '0';
    UI.pille = null;
    return;
  }
  const x = aktiv.offsetLeft;
  const w = aktiv.offsetWidth;
  const forrige = UI.pille;
  UI.pille = { x, w };
  pille.style.opacity = '1';
  if (bevegelse() && forrige && (forrige.x !== x || forrige.w !== w)) {
    gsap.fromTo(pille, { x: forrige.x, width: forrige.w }, { x, width: w, duration: 0.32, ease: 'power3.out' });
  } else {
    pille.style.width = w + 'px';
    pille.style.transform = 'translateX(' + x + 'px)';
  }
}

/* ---------- Bevegelse ----------
 * Korte overganger med GSAP (vendor/gsap.min.js): en ny side glir inn, ukene skifter med et lite
 * dytt i den retningen man blar, og meldinger dukker opp. Når samme side tegnes på nytt etter en
 * handling, står den stille. Ingenting beveger seg hvis telefonen er satt til redusert bevegelse,
 * eller hvis GSAP ikke er lastet.
 */

function bevegelse() {
  return typeof gsap !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function ukeFra(hash) {
  const funnet = /[?&]uke=(\d{4}-\d{2}-\d{2})/.exec(hash || '');
  return funnet ? funnet[1] : '';
}

/*
 * Bevegelse i et verktøy skal vise tilstand og sammenheng, ikke pynte. Ny side kommer inn som én
 * enhet (kort og raskt), ukene skifter i retningen man blar, filtre viser den nye lista, og meldinger
 * dukker opp. Stripene og grafene bygges opp første gang de vises (animerData). Ingenting beveger
 * seg ved redusert bevegelse, eller hvis GSAP ikke er lastet.
 */
function animerVisning(nySide) {
  const forrigeHash = UI.forrigeHash;
  UI.forrigeHash = location.hash;
  const fane = document.querySelector('.fane[aria-current="page"]');
  const faneAdresse = fane ? fane.getAttribute('href') : '';
  const nyFane = faneAdresse !== UI.forrigeFane;
  UI.forrigeFane = faneAdresse;
  const liste = UI.animerListe;
  UI.animerListe = false;
  if (!bevegelse()) return;
  const inn = { autoAlpha: 0, ease: 'power3.out', clearProps: 'opacity,visibility,transform' };
  if (nySide) {
    const innhold = document.querySelector('#innhold, .inngang-innhold');
    if (innhold) gsap.from(innhold, { ...inn, y: 10, duration: 0.24 });
    if (fane && nyFane) gsap.from(fane.querySelector('svg'), { scale: 0.7, duration: 0.28, ease: 'back.out(2.2)', clearProps: 'transform' });
    return;
  }
  if (liste) {
    const lister = document.querySelectorAll('#innhold .programliste, #innhold .ovelse-liste');
    if (lister.length) gsap.from(lister, { ...inn, y: 8, duration: 0.22 });
  }
  if (forrigeHash !== location.hash) {
    const fra = ukeFra(forrigeHash);
    const til = ukeFra(location.hash);
    const retning = fra && til ? (til > fra ? 1 : -1) : 0;
    const uker = document.querySelectorAll('#innhold .ukeplan, #innhold .uke');
    if (uker.length) gsap.from(uker, { ...inn, x: 16 * retning, duration: 0.24 });
  }
  const varsel = document.querySelector('#innhold > .varsel.ok, .inngang-innhold > .varsel.ok');
  if (varsel) gsap.from(varsel, { ...inn, y: -8, duration: 0.25 });
}

/* ---------- Tegning og oppstart ---------- */

const SIDER = {
  hjem: ['Hjem', visHjem],
  mer: ['Mer', visMer],
  egentrening: ['Egentrening', visEgentrening],
  treningsbank: ['Treningsbank', visTreningsbank],
  sesong: ['Sesongen 2026', visSesong],
  inspirasjon: ['Hjem', visHjem],
  oppforing: ['Min kalender', visOppforing],
  hendelse: ['Økt', visHendelse],
  uke: ['Denne uka', visUke],
  kalender: ['Kalender', visKalender],
  spillmodell: ['Spillmodell', visSpillmodell],
  plan: ['Utviklingsplan', visPlan],
  meg: ['Meg', visMeg],
  logg: ['Logg økta', visLogg],
  mal: ['Utviklingsmål', visMal],
  trener: ['Trener', visTrener],
  okt: ['Logg fra økta', visOkt],
  spiller: ['Spiller', visSpiller],
  samtale: ['Spillersamtale', visSamtale]
};

/* Hvem som kan åpne hvilke sider. Resten er for alle innloggede. */
const SIDE_ROLLER = {
  logg: ['spiller'], oppforing: ['spiller', 'trener'], mal: ['spiller', 'trener'],
  trener: ['trener'], okt: ['trener'], spiller: ['trener'], hendelse: ['trener']
};

function gjeldendeRute() {
  return location.hash.replace(/^#\/?/, '').split('?')[0];
}

function tegn() {
  const app = document.getElementById('app');
  const rute = gjeldendeRute();
  let html;
  let tittel = 'Kolbotn G2011';
  if (!api.okt) {
    html = rute === 'forste-gang' ? visForsteGang() : rute === 'nytt-passord' ? visNyttPassord() : visInnlogging();
  } else if (S.lastFeil) {
    html = visLastFeil();
  } else if (!S.profil) {
    html = visUtenProfil();
  } else {
    let navn = SIDER[rute] ? rute : 'hjem';
    if (SIDE_ROLLER[navn] && !SIDE_ROLLER[navn].includes(S.profil.role)) navn = 'hjem';
    html = ramme(navn, SIDER[navn][1]());
    tittel = SIDER[navn][0] + ' – Kolbotn G2011';
  }
  app.innerHTML = html;
  document.title = tittel;
  visBilder();
  /* Til toppen ved ny side, men ikke når man bare blar mellom uker. */
  const sti = location.hash.replace(/[?&]uke=[^&]*/, '');
  const nySide = sti !== UI.forrigeRute;
  if (nySide) {
    UI.forrigeRute = sti;
    window.scrollTo(0, 0);
  }
  animerVisning(nySide);
  etterTegning(nySide);
  /* Flomlyset tennes én gang når appen åpnes etter innlogging. */
  if (S.profil && !UI.tent) {
    UI.tent = true;
    document.body.classList.add('tenner');
  }
  UI.melding = '';
}

async function last() {
  if (!api.okt) {
    tegn();
    return;
  }
  document.getElementById('app').innerHTML = lasteskjerm();
  try {
    await lastAlt();
  } catch (feil) {
    if (feil instanceof ApiFeil && feil.status === 401) {
      api.settOkt(null);
      nullstill();
    } else {
      S.lastFeil = feiltekst(feil);
    }
  }
  tegn();
}

function start() {
  api.hentLagret();
  window.addEventListener('hashchange', tegn);
  window.addEventListener('popstate', () => { if (DEMO.aapen) lukkDemo(); });
  window.addEventListener('resize', () => plasserFanePille());
  document.addEventListener('click', vedKlikk);
  document.addEventListener('submit', vedSkjema);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      sjekkVersjon();
      oppdaterNedtellinger();
    }
  });
  setInterval(() => { if (document.visibilityState === 'visible') oppdaterNedtellinger(); }, 30000);
  last();
  sjekkVersjon();
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') start();
