// Stemme (bot 6): ferdiginnleste lydfiler i public/lyd/<id>.mp3 (ElevenLabs, felles startinnhold for alle lag).
// Manus står i public/lyd/manus.json. ElevenLabs-nøkkelen kommer aldri i nettleseren; appen spiller bare filene.
// Regler: lyd starter aldri av seg selv. spillStemme() gjør ingenting før brukeren har trykket/tastet på siden,
// og ingenting når «Stemme i demoene» (under Meg) er slått av. Valget huskes i localStorage per lag.
import lag from 'virtual:lag';
import { ikon } from '../ikoner.js';

const NOKKEL = 'lagappen-' + lag.id + '-stemme';

/** Lyd-id-ene som finnes i public/lyd. Demo-id-ene er de samme som i tabellen demos. */
export const LYD_IDER = Object.freeze([
  'forklaring-egenevaluering', 'forklaring-prioriteringer', 'forklaring-nivaer',
  'armhevinger', 'brett-balanse', 'brett-ballkast', 'brett-kneboy', 'brett-vipp', 'ettbeins-kneboy', 'fargerop',
  'fem-steg', 'foring-finter', 'hink-fram', 'hink-fram-tilbake', 'hink-sikksakk', 'jingle-jangle', 'killer',
  'kneboyhopp', 'langpasning', 'lopehopp', 'messi-test', 'nordic', 'opphopp-heading', 'persepsjon', 'presisjon',
  'ronaldo-test', 'samlede-bein', 'sikksakk', 'situps', 'sjonglering', 'slangen', 'splitthopp', 'sprint-40',
  'stige', 'superman', 'utfall', 'veggpasning', 'vendinger', 'vertikalhopp', 'wirkola'
]);
const finnes = new Set(LYD_IDER);
export const harStemme = (id) => finnes.has(id);

export const stemmePa = () => {
  try { return localStorage.getItem(NOKKEL) !== '0'; } catch { return true; }
};
export function settStemme(pa) {
  try { localStorage.setItem(NOKKEL, pa ? '1' : '0'); } catch { /* privat modus */ }
  if (!pa) stoppStemme();
}

// Har brukeren trykket på siden? (Nettleseren blokkerer uansett autoplay, men vi prøver ikke engang før det.)
let harTrykket = false;
if (typeof document !== 'undefined') {
  const merk = () => { harTrykket = true; };
  for (const t of ['pointerdown', 'keydown', 'touchstart']) document.addEventListener(t, merk, { capture: true, passive: true });
}
const brukerHarTrykket = () => harTrykket || !!(typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive);

let lyd = null; // én felles <audio>, så to forklaringer aldri snakker i munnen på hverandre
let naa = null; // id som er lastet

function varsle() {
  window.dispatchEvent(new CustomEvent('stemme', { detail: { id: naa, spiller: spiller() } }));
}
function hentLyd() {
  if (lyd) return lyd;
  lyd = new Audio();
  lyd.preload = 'none';
  for (const t of ['play', 'pause', 'ended', 'error']) lyd.addEventListener(t, varsle);
  return lyd;
}

/** Spiller lyden akkurat nå? (valgfritt for en bestemt id) */
export const spiller = (id) => !!lyd && !lyd.paused && !lyd.ended && (!id || id === naa);

/**
 * Spill av forklaringen med denne id-en (demo-id eller «forklaring-…»). Kall den fra et trykk.
 * Returnerer true når lyden startet, false når stemmen er av, brukeren ikke har trykket ennå,
 * id-en ikke har lyd, eller nettleseren nektet.
 */
export async function spillStemme(id) {
  if (!id || !finnes.has(id) || !stemmePa() || !brukerHarTrykket()) return false;
  const a = hentLyd();
  if (naa !== id) {
    a.pause();
    a.src = import.meta.env.BASE_URL + 'lyd/' + encodeURIComponent(id) + '.mp3';
    naa = id;
  } else if (a.ended) {
    a.currentTime = 0;
  }
  try { await a.play(); return true; } catch { varsle(); return false; }
}

export function pauseStemme() { if (lyd && !lyd.paused) lyd.pause(); }

// Manuset (public/lyd/manus.json) hentes én gang, første gang en demo med stemme åpnes.
let manusLofte = null;
function hentManus() {
  if (!manusLofte) {
    manusLofte = fetch(import.meta.env.BASE_URL + 'lyd/manus.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  }
  return manusLofte;
}

/**
 * Lydsporet til en 3D-demo, styrt av avspilleren (bot 5): ingenting spilles før avspilleren ber om det
 * (fra «Spill av»), og lyden følger spill, pause og stegbytter. Samme <audio> som resten av stemmen,
 * så stoppStemme() stopper også demoen. Returnerer null når demoen ikke har lyd eller stemmen er av.
 */
export function demoLyd(id) {
  if (!id || !finnes.has(id) || !stemmePa()) return null;
  const a = hentLyd();
  const klargjor = () => {
    if (naa === id) return;
    a.pause();
    a.preload = 'auto';
    a.src = import.meta.env.BASE_URL + 'lyd/' + encodeURIComponent(id) + '.mp3';
    naa = id;
  };
  klargjor();
  try { a.load(); } catch { /* lastes ved første avspilling */ }
  return {
    id,
    lyd: a,
    manus: hentManus().then((m) => (typeof m[id] === 'string' ? m[id] : '')),
    /** Klippets lengde i sekunder (NaN til metadata er lastet). */
    varighet: () => a.duration,
    tid: () => a.currentTime,
    spiller: () => !a.paused && !a.ended,
    /** Spill fra et tidspunkt (sekunder) eller fra der den står. Kall fra et trykk første gang. */
    async spill(fra) {
      klargjor();
      if (fra != null && Number.isFinite(fra)) { try { a.currentTime = Math.max(0, fra); } catch { /* ikke lastet ennå */ } }
      try { await a.play(); return true; } catch { varsle(); return false; }
    },
    hopp(fra) { klargjor(); try { a.currentTime = Math.max(0, fra); } catch { /* ikke lastet ennå */ } },
    pause() { if (!a.paused) a.pause(); },
    stopp: stoppStemme
  };
}

export function stoppStemme() {
  if (!lyd) return;
  lyd.pause();
  try { lyd.currentTime = 0; } catch { /* ikke lastet */ }
}

/** Spill/pause for samme id: pauser hvis den spiller, ellers spilles den (videre). */
export function veksleStemme(id) {
  if (spiller(id)) { pauseStemme(); return Promise.resolve(false); }
  return spillStemme(id);
}

/** Knapp «Hør forklaringen» til forklaringer i appen. Vises ikke når stemmen er av eller lyden mangler. */
export function stemmeKnapp(id, tekst = 'Hør forklaringen') {
  if (!finnes.has(id) || !stemmePa()) return '';
  return `<button type="button" class="knapp tekst stemme-knapp" data-stemme="${id}" aria-pressed="false">${ikon('lyd', 'ikon-liten')}<span>${tekst}</span></button>`;
}

/** Kobler alle [data-stemme]-knapper i et område. Returnerer en rydde-funksjon som også stopper lyden. */
export function kobleStemmer(rot) {
  const knapper = () => rot.querySelectorAll('[data-stemme]');
  const klikk = (e) => {
    const k = e.target.closest('[data-stemme]');
    if (k && rot.contains(k)) veksleStemme(k.dataset.stemme);
  };
  const oppdater = (e) => knapper().forEach((k) => k.setAttribute('aria-pressed', String(e.detail.spiller && e.detail.id === k.dataset.stemme)));
  rot.addEventListener('click', klikk);
  window.addEventListener('stemme', oppdater);
  return () => { rot.removeEventListener('click', klikk); window.removeEventListener('stemme', oppdater); stoppStemme(); };
}
