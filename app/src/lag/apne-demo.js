// Åpner en 3D-demo fra et program ([3D: id | tekst]) over siden, som i 2.0. Motoren er 2.0s egen WebGL-motor
// (vendor/demo3d.js, ingen bibliotek), lastet først når noen trykker. Spesifikasjonen hentes fra tabellen demos.
// Tilbake-knappen på mobilen lukker den (egen historikk-oppføring).
import '../demo3d.css';
import { data } from '../data/index.js';
import { spillStemme, stoppStemme, harStemme, stemmePa } from '../plass/stemme.js';

const spec = {};
let apen = null;

function lukk() {
  const a = apen;
  if (!a) return;
  apen = null;
  try { a.spiller?.stopp?.(); } catch { /* lukkes uansett */ }
  stoppStemme();
  a.lag.remove();
  document.body.classList.remove('demo-apen');
  window.removeEventListener('popstate', a.tilbake);
  a.knapp?.focus();
}

export async function apneDemo(id, knapp) {
  if (apen || !id) return;
  knapp?.nextElementSibling?.classList.contains('demo-feil') && knapp.nextElementSibling.remove();
  if (knapp) knapp.disabled = true;
  try {
    if (!spec[id]) {
      const d = await data.hentDemo(id);
      if (!d?.spec) throw new Error('Denne øvelsen kan ikke vises i demoen. I appen åpnes den i 3D.');
      spec[id] = { ...d.spec, title: d.spec.title || d.title };
    }
    await import('../vendor/demo3d.js');
    if (!globalThis.Demo3D) throw new Error('Fikk ikke lastet 3D-visningen.');
  } catch (e) {
    if (knapp) {
      knapp.disabled = false;
      const p = document.createElement('p');
      p.className = 'feilmelding demo-feil';
      p.setAttribute('role', 'alert');
      p.textContent = e instanceof TypeError ? 'Fikk ikke lastet 3D-visningen. Sjekk nettet og prøv igjen.' : e.message;
      knapp.after(p);
    }
    return;
  }
  if (knapp) knapp.disabled = false;
  const lag = document.createElement('div');
  lag.className = 'demo-lag';
  lag.setAttribute('role', 'dialog');
  lag.setAttribute('aria-modal', 'true');
  lag.setAttribute('aria-label', spec[id].title || 'Øvelse');
  const indre = document.createElement('div');
  indre.className = 'demo-lag-indre';
  lag.appendChild(indre);
  document.body.appendChild(lag);
  document.body.classList.add('demo-apen');
  const tilbake = () => lukk();
  apen = { lag, knapp, tilbake, spiller: null };
  history.pushState({ demo: id }, '', location.href);
  window.addEventListener('popstate', tilbake);
  // Innlest trenerstemme (ElevenLabs) når den finnes og er slått på; da tier motorens egen talesyntese.
  const medStemme = harStemme(id) && stemmePa();
  apen.spiller = globalThis.Demo3D.vis(indre, spec[id], { lukk: () => history.back(), lyd: !medStemme });
  if (medStemme) spillStemme(id);
}

/** Kobler alle 3D-knappene i et område. Lukker en åpen demo når siden byttes. */
export function kobleDemoer(rot) {
  rot.querySelectorAll('[data-handling="demo3d"]').forEach((k) => k.addEventListener('click', () => apneDemo(k.dataset.id, k)));
  return () => lukk();
}

export const antallDemoer = (tekst) => (String(tekst || '').match(/^\s*\[3D:/gm) || []).length;
