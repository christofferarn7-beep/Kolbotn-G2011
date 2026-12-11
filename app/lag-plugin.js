// Vite-plugin som gjør oppsettfila (lag/<id>.json) om til bygget:
// lagfarger som CSS (ingen blink), navn, logo, ikoner, manifest, theme-color og CSP.
// Koden ellers kjenner bare variablene og modulen `virtual:lag`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROT = path.dirname(fileURLToPath(import.meta.url));
const HEX = /^#[0-9a-fA-F]{6}$/;
// csp.img: miniatyrbilder (YouTube: https://i.ytimg.com). csp.frame: innebygde spillere (youtube-nocookie, tiktok, …).
const CSP_NOKLER = ['img', 'frame', 'connect'];
const CSP_KILDE = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+$/;
export const cspKilder = (lag, navn) => (lag.csp?.[navn] || []).filter((u) => CSP_KILDE.test(u));

export function lesLag(id) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Ugyldig lag-id «${id}». Bruk små bokstaver, tall og bindestrek.`);
  const fil = path.join(ROT, 'lag', id + '.json');
  if (!fs.existsSync(fil)) throw new Error(`Fant ikke ${fil}. Lag den med «npm run nytt-lag».`);
  const lag = JSON.parse(fs.readFileSync(fil, 'utf8'));
  sjekkLag(lag, id);
  return lag;
}

export function sjekkLag(lag, id) {
  const feil = [];
  for (const k of ['id', 'navn', 'kortnavn', 'logo', 'tidssone']) if (!lag[k]) feil.push(`mangler «${k}»`);
  if (lag.id !== id) feil.push(`«id» (${lag.id}) er ikke lik filnavnet (${id})`);
  const f = lag.farger || {};
  for (const k of ['primar', 'paPrimar', 'aksent', 'blekk']) if (!HEX.test(f[k] || '')) feil.push(`farger.${k} må være #RRGGBB`);
  for (const k of ['bakgrunn', 'bakgrunn2', 'tekst', 'tekst2', 'na', 'forrige']) if (!HEX.test((f.kort || {})[k] || '')) feil.push(`farger.kort.${k} må være #RRGGBB`);
  const s = lag.supabase || {};
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(s.url || '')) feil.push('supabase.url må være https://<prosjekt>.supabase.co');
  if (!s.nokkel || /^sb_secret|service_role/.test(s.nokkel)) feil.push('supabase.nokkel må være den offentlige nøkkelen (sb_publishable_…), aldri den hemmelige');
  if (!s.epostDomene) feil.push('mangler supabase.epostDomene');
  // Eksterne kilder i CSP-en: bare https-opphav (ingen sti, ingen *, ingen 'unsafe-…'), og bare kjente nøkler.
  for (const [navn, liste] of Object.entries(lag.csp || {})) {
    if (!CSP_NOKLER.includes(navn)) feil.push(`csp.${navn} er ukjent (bruk ${CSP_NOKLER.join(', ')})`);
    else if (!Array.isArray(liste) || liste.some((u) => !CSP_KILDE.test(u))) feil.push(`csp.${navn} må være en liste med https://vert (uten sti og uten *)`);
  }
  const mappe = path.join(ROT, 'lag', id);
  if (!fs.existsSync(path.join(mappe, lag.logo || ''))) feil.push(`fant ikke logoen lag/${id}/${lag.logo}`);
  if (feil.length) throw new Error(`Oppsettfila lag/${id}.json: ` + feil.join('; '));
}

function lagCss(lag) {
  const f = lag.farger, k = f.kort;
  return `:root{--lag-primar:${f.primar};--lag-pa-primar:${f.paPrimar};--lag-sekundar:${f.sekundar || '#FFFFFF'};` +
    `--lag-aksent:${f.aksent};--lag-blekk:${f.blekk};--kort-bg:${k.bakgrunn};--kort-bg-2:${k.bakgrunn2};` +
    `--kort-tekst:${k.tekst};--kort-tekst-2:${k.tekst2};--kort-na:${k.na};--kort-forrige:${k.forrige};` +
    `--kort-spor:${k.spor || 'rgba(255,255,255,.14)'};--lag-logo:url("/${lag.logo}");}\n`;
}

// Eksterne kilder (videobilder, innebygde spillere) står i oppsettfila under «csp». blob: trengs for de
// krypterte feed-bildene og -videoene (dekrypteres i nettleseren). media-src 'self' gir lydfilene (public/lyd).
// Uten «csp» i fila: ingen eksterne kilder, og videoer åpnes som lenker ut (plass/media.js).
function csp(lag) {
  const ekstra = (navn) => cspKilder(lag, navn).join(' ');
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    `img-src 'self' data: blob: ${ekstra('img')}`.trim(),
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src 'self' ${lag.supabase.url} ${ekstra('connect')}`.trim(),
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ekstra('frame') ? `frame-src ${ekstra('frame')}` : "frame-src 'none'"
  ].join('; ');
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Lagets filer (logo, ikoner, manifest) skrives til en egen public-mappe per lag.
function skrivPublic(lag) {
  const fra = path.join(ROT, 'lag', lag.id);
  const til = path.join(ROT, '.lag-public', lag.id);
  fs.rmSync(til, { recursive: true, force: true });
  // Felles filer for alle lag (lydfilene i public/lyd), deretter lagets egne filer oppå.
  if (fs.existsSync(path.join(ROT, 'public'))) fs.cpSync(path.join(ROT, 'public'), til, { recursive: true });
  fs.cpSync(fra, til, { recursive: true });
  const ik = lag.ikoner || {};
  const ikoner = ['192', '512'].filter((s) => ik[s]).map((s) => ({ src: ik[s], sizes: `${s}x${s}`, type: 'image/png' }));
  if (!ikoner.length) ikoner.push({ src: lag.logo, sizes: 'any', type: lag.logo.endsWith('.svg') ? 'image/svg+xml' : 'image/png' });
  fs.writeFileSync(path.join(til, 'manifest.webmanifest'), JSON.stringify({
    name: lag.navn, short_name: lag.kortnavn, lang: 'nb', start_url: './', scope: './', display: 'standalone',
    background_color: '#F1F3F6', theme_color: lag.farger.primar, icons: ikoner
  }, null, 2));
  return til;
}

export function lagPlugin(id) {
  const lag = lesLag(id);
  // Det nettleseren får vite om laget. Bare offentlige verdier.
  const offentlig = {
    id: lag.id, navn: lag.navn, kortnavn: lag.kortnavn, klubb: lag.klubb || lag.navn, undertittel: lag.undertittel || '',
    logo: lag.logo, logoAlt: lag.logoAlt || lag.navn, tidssone: lag.tidssone, sted: lag.sted || '',
    sesong: lag.sesong || { navn: '', perioder: [] },
    resultater: lag.resultater || null,
    tema: lag.tema === 'mork' ? 'mork' : 'lys',
    media: { frame: cspKilder(lag, 'frame'), img: cspKilder(lag, 'img'), connect: cspKilder(lag, 'connect') },
    demo3d: lag.demo3d === 'ny' ? 'ny' : '2.0', // 3D-motoren (bot 5): "2.0" til Chris har godkjent den nye
    supabase: { url: lag.supabase.url, nokkel: lag.supabase.nokkel, epostDomene: lag.supabase.epostDomene, skjema: lag.supabase.skjema || 'v3', forrigeOkt: lag.supabase.forrigeOkt || null }
  };
  let bygg = false;
  return {
    name: 'lagappen-lag',
    config(_, { command }) {
      bygg = command === 'build';
      return { publicDir: skrivPublic(lag) };
    },
    resolveId(kilde) {
      if (kilde === 'virtual:lag') return '\0virtual:lag';
      if (kilde === 'virtual:lag.css') return '\0virtual:lag.css';
    },
    load(vid) {
      if (vid === '\0virtual:lag') return 'export default ' + JSON.stringify(offentlig) + ';';
      if (vid === '\0virtual:lag.css') return lagCss(lag);
    },
    // Stiene er relative (base './'), så appen virker både på rot og i en undermappe.
    transformIndexHtml(html) {
      const ik = lag.ikoner || {};
      const ikonLenker = ik['192']
        ? `<link rel="icon" href="${ik['192']}" type="image/png">\n<link rel="apple-touch-icon" href="${ik['180'] || ik['192']}">`
        : `<link rel="icon" href="${lag.logo}">\n<link rel="apple-touch-icon" href="${lag.logo}">`;
      return html
        .replace('<!--lag:csp-->', bygg ? `<meta http-equiv="Content-Security-Policy" content="${esc(csp(lag))}">` : '')
        .replace('<!--lag:ikoner-->', ikonLenker)
        .replaceAll('%LAG_NAVN%', esc(lag.navn))
        .replaceAll('%LAG_KORTNAVN%', esc(lag.kortnavn))
        .replaceAll('%LAG_FARGE%', lag.farger.primar)
        .replaceAll('%LAG_LOGO%', lag.logo)
        .replaceAll('%LAG_LOGO_ALT%', esc(lag.logoAlt || lag.navn));
    }
  };
}
