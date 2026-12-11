// Åpner en 3D-demo fra et program ([3D: id | tekst]) over siden, som i 2.0. Spesifikasjonen hentes fra tabellen demos.
// To motorer, valgt med «demo3d» i oppsettfila (standard "2.0"):
//   "2.0" – 2.0s egen WebGL-motor (vendor/demo3d.js, ingen bibliotek)
//   "ny"  – 3.0-motoren med three.js (src/3d/, pakket med). three lastes først når noen åpner en demo.
// For å prøve uten nytt bygg: legg til ?3d=ny (eller ?3d=2.0) i adressen.
// Stemmen: innleste lydfiler (plass/stemme.js, bot 6) spilles når demoen vises. Da er talesyntesen per steg av.
// Tilbake-knappen på mobilen lukker demoen (egen historikk-oppføring).
import '../demo3d.css';
import lagOppsett from 'virtual:lag';
import { data } from '../data/index.js';
import { spillStemme, stoppStemme, harStemme, stemmePa } from '../plass/stemme.js';

const spec = {};
let apen = null;

function valgtMotor() {
  const q = new URLSearchParams(location.search).get('3d');
  if (q === 'ny' || q === '2.0') return q;
  return lagOppsett.demo3d === 'ny' ? 'ny' : '2.0';
}

async function lastMotor(motor) {
  if (motor === 'ny') return import('../3d/index.js');
  await import('../vendor/demo3d.js');
  if (!globalThis.Demo3D) throw new Error('Fikk ikke lastet 3D-visningen.');
  return globalThis.Demo3D;
}

function lukk() {
  const a = apen;
  if (!a) return;
  apen = null;
  stoppStemme();
  try { a.spiller?.stopp?.(); } catch { /* lukkes uansett */ }
  a.lag.remove();
  document.body.classList.remove('demo-apen');
  window.removeEventListener('popstate', a.tilbake);
  a.knapp?.focus();
}

export async function apneDemo(id, knapp) {
  if (apen || !id) return;
  knapp?.nextElementSibling?.classList.contains('demo-feil') && knapp.nextElementSibling.remove();
  if (knapp) knapp.disabled = true;
  const motorNavn = valgtMotor();
  let motor;
  try {
    if (!spec[id]) {
      const d = await data.hentDemo(id);
      if (!d?.spec) throw new Error('Denne øvelsen kan ikke vises i demoen. I appen åpnes den i 3D.');
      spec[id] = { ...d.spec, title: d.spec.title || d.title };
    }
    motor = await lastMotor(motorNavn);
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
  const valg = { lukk: () => history.back(), lyd: !medStemme };
  /* Den nye motoren lar Stemme-knappen styre lydfila (av/på) i stedet for talesyntesen */
  if (motorNavn === 'ny' && medStemme) valg.lydfil = { pa: true, spill: () => spillStemme(id), stopp: stoppStemme };
  apen.spiller = motor.vis(indre, spec[id], valg);
  if (medStemme) spillStemme(id);
}

/** Kobler alle 3D-knappene i et område. Lukker en åpen demo når siden byttes. */
export function kobleDemoer(rot) {
  rot.querySelectorAll('[data-handling="demo3d"]').forEach((k) => k.addEventListener('click', () => apneDemo(k.dataset.id, k)));
  return () => lukk();
}

export const antallDemoer = (tekst) => (String(tekst || '').match(/^\s*\[3D:/gm) || []).length;
