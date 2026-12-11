// Startpakke for et nytt lag (Plan_3.0.md del 5). Lager oppsettfila app/lag/<id>.json og mappa app/lag/<id>/
// med logoen, sjekker kontrasten og bygger appen for laget.
//
//   npm run nytt-lag                         (spør om det som mangler)
//   npm run nytt-lag -- --id=follo-g2011 --navn="Follo G2011" --kortnavn=G2011 --klubb="Follo FK" \
//        --logo=C:\sti\til\logo.svg --primar=#1D4E89 --supabase-url=https://xxxx.supabase.co \
//        --supabase-nokkel=sb_publishable_… [--sted="Hovedbanen"] [--demo] [--ikke-bygg]
//   npm run nytt-lag -- --selvtest           (sjekker fargeregningen)
//
// Fargene avledes fra primærfargen. Vil du styre dem selv, rett i app/lag/<id>.json etterpå og bygg på nytt.
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// ---------- Farger (WCAG 2.1) ----------
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const tilHex = (rgb) => '#' + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('').toUpperCase();
const bland = (a, b, t) => tilHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t)); // t=0 → a, t=1 → b
const lum = (h) => {
  const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const kontrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

/** Mørkner (mot svart) eller lysner (mot hvitt) til kontrasten mot bakgrunnen er nådd. */
function tilKontrast(farge, bak, mal, mot) {
  for (let t = 0; t <= 1; t += 0.02) { const f = bland(farge, mot, t); if (kontrast(f, bak) >= mal) return f; }
  return mot;
}

export function avledFarger(primar) {
  const APP = '#F1F3F6';
  // Kortet må være mørkt nok for hvit tekst, også for lyse lagfarger (gult o.l.).
  const bakgrunn = tilKontrast(bland(primar, '#000000', 0.62), '#FFFFFF', 9, '#000000');
  const bakgrunn2 = tilKontrast(bland(primar, '#000000', 0.4), '#FFFFFF', 7, '#000000');
  const na = tilKontrast(bland(primar, '#FFFFFF', 0.55), bakgrunn, 7, '#FFFFFF');
  return {
    primar,
    paPrimar: kontrast('#FFFFFF', primar) >= 4.5 ? '#FFFFFF' : '#0E1A2A',
    sekundar: '#FFFFFF',
    aksent: bland(primar, '#FFFFFF', 0.5),
    blekk: tilKontrast(primar, APP, 4.5, '#000000'),
    kort: {
      bakgrunn,
      bakgrunn2,
      tekst: '#FFFFFF',
      tekst2: tilKontrast(bland(primar, '#FFFFFF', 0.7), bakgrunn2, 4.8, '#FFFFFF'),
      na,
      forrige: tilKontrast(bland(primar, '#FFFFFF', 0.2), bakgrunn, 3, '#FFFFFF'),
      spor: 'rgba(255, 255, 255, 0.14)'
    }
  };
}

/** Kontrollene fra design/DESIGN.md, «Nytt lag». Returnerer liste med problemer. */
export function sjekkKontrast(f) {
  const k = f.kort, ut = [];
  const krav = (a, b, mal, tekst) => { const v = kontrast(a, b); if (v < mal) ut.push(`${tekst}: ${v.toFixed(1)}:1 (må være ≥ ${mal}:1)`); };
  for (const bg of [k.bakgrunn, k.bakgrunn2]) { krav(k.tekst, bg, 4.5, 'kort.tekst mot kortet'); krav(k.tekst2, bg, 4.5, 'kort.tekst2 mot kortet'); }
  krav(k.na, k.bakgrunn, 3, 'kort.na mot kortet');
  krav(k.forrige, k.bakgrunn, 3, 'kort.forrige mot kortet');
  krav(f.paPrimar, f.primar, 4.5, 'paPrimar mot primar');
  krav(f.blekk, '#F1F3F6', 4.5, 'blekk mot app-bakgrunnen');
  return ut;
}

if (process.argv.includes('--selvtest')) {
  assert.equal(kontrast('#FFFFFF', '#000000').toFixed(0), '21');
  for (const p of ['#11589A', '#12684A', '#C8102E', '#FFD100', '#000000']) assert.deepEqual(sjekkKontrast(avledFarger(p)), [], 'kontrast for ' + p);
  console.log('Selvtest ok.');
  process.exit(0);
}

// ---------- Spørsmål og argumenter ----------
const arg = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('='); return [k, v.length ? v.join('=') : true];
}));
const rl = process.stdin.isTTY ? readline.createInterface({ input: process.stdin, output: process.stdout }) : null;
async function hent(nokkel, sporsmal, sjekk, standard) {
  let v = arg[nokkel];
  while (typeof v !== 'string' || !sjekk(v)) {
    if (!rl) throw new Error(`Mangler eller ugyldig --${nokkel}. ${sporsmal}`);
    v = (await rl.question(`${sporsmal}${standard ? ` [${standard}]` : ''}: `)).trim() || standard || '';
  }
  return v.trim();
}

try {
  const id = await hent('id', 'Lag-id (små bokstaver og bindestrek, f.eks. follo-g2011)', (v) => /^[a-z0-9-]{3,40}$/.test(v));
  const fil = path.join(app, 'lag', id + '.json');
  if (fs.existsSync(fil) && !arg.overskriv) throw new Error(`lag/${id}.json finnes allerede. Bruk --overskriv for å lage den på nytt.`);
  const navn = await hent('navn', 'Lagnavn (vises i appen)', (v) => v.length >= 2);
  const kortnavn = await hent('kortnavn', 'Kortnavn (på kortet og ikonet, maks 8 tegn)', (v) => v.length >= 1 && v.length <= 8);
  const klubb = await hent('klubb', 'Klubb', (v) => v.length >= 2, navn);
  const logo = await hent('logo', 'Sti til logoen (SVG eller PNG)', (v) => /\.(svg|png)$/i.test(v) && fs.existsSync(v));
  const primar = (await hent('primar', 'Primærfarge (#RRGGBB)', (v) => /^#[0-9a-fA-F]{6}$/.test(v))).toUpperCase();
  const url = await hent('supabase-url', 'Supabase-adresse (https://<prosjekt>.supabase.co)', (v) => /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(v));
  const nokkel = await hent('supabase-nokkel', 'Offentlig Supabase-nøkkel (sb_publishable_…)', (v) => /^sb_publishable_|^eyJ/.test(v) && !/secret|service_role/.test(v));
  const sted = typeof arg.sted === 'string' ? arg.sted : '';
  rl?.close();

  const farger = avledFarger(primar);
  const mappe = path.join(app, 'lag', id);
  fs.mkdirSync(mappe, { recursive: true });
  const logoNavn = 'logo' + path.extname(logo).toLowerCase();
  fs.copyFileSync(logo, path.join(mappe, logoNavn));
  const aar = new Date().getFullYear();
  const oppsett = {
    id, navn, kortnavn, klubb, undertittel: '', logo: logoNavn, logoAlt: klubb, farger,
    supabase: { url, nokkel, epostDomene: `brukere.${id}.invalid`, skjema: 'v3' },
    csp: { img: ['https://i.ytimg.com'], frame: ['https://www.youtube-nocookie.com', 'https://player.vimeo.com', 'https://www.tiktok.com', 'https://www.instagram.com'] },
    sesong: { navn: `${aar}/${String(aar + 1).slice(2)}`, perioder: [
      { id: `host-${aar}`, navn: `Høst ${aar}`, fra: `${aar}-07-01`, til: `${aar}-12-31` },
      { id: `var-${aar + 1}`, navn: `Vår ${aar + 1}`, fra: `${aar + 1}-01-01`, til: `${aar + 1}-06-30` }
    ] },
    tidssone: 'Europe/Oslo',
    sted
  };
  fs.writeFileSync(fil, JSON.stringify(oppsett, null, 2) + '\n');
  console.log(`Laget app/lag/${id}.json og app/lag/${id}/${logoNavn}.`);
  const problemer = sjekkKontrast(farger);
  if (problemer.length) console.warn('Kontrasten må sjekkes:\n - ' + problemer.join('\n - '));

  // TODO(databoten): databasedelen av startpakken kommer her:
  //  1. kjør migrasjonene i supabase/ mot det nye prosjektet (skjema v3, tilgangsregler, funksjoner),
  //  2. legg inn felles startinnhold (områder og punkter A–F, programmer, 3D-demoer),
  //  3. lag den første trenerkontoen (engangskode).
  console.log('Databasen settes ikke opp ennå (kommer fra databoten). Se NYTT_LAG.md.');

  if (!arg['ikke-bygg']) {
    const r = spawnSync(process.execPath, [path.join(app, 'scripts', 'bygg.mjs'), id, ...(arg.demo ? ['--demo'] : [])], { cwd: app, stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
} catch (e) {
  rl?.close();
  console.error(e.message);
  process.exit(1);
}
