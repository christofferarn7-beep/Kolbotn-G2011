/*
 * 3d/index.js – 3.0-motoren for 3D-demoene (three.js, pakket med). Samme inngang som 2.0:
 *   vis(element, spec, { lukk, lyd, stemme, farger, auto }) → { stopp() }
 * Lastes først når noen åpner en demo (dynamisk import i lag/apne-demo.js), så three ligger i egen fil.
 */
import { BALLKOMMANDO, css, FARGE_NAVN } from './kjerne.js';
import { segTriks } from './triks.js';
import { Avspiller } from './spiller.js';
import { Stemme } from './stemme.js';

/* Ny animasjon for triksing: samme nøkkel i spesifikasjonen («juggle»), ny bevegelse. */
BALLKOMMANDO.juggle = segTriks;

const IK = {
  spill: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  lukk: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};

/* Fargerop: appen roper farger mens du spiller mot vegg (som i 2.0). */
function Fargerop(rot, valg = {}) {
  const farger = valg.farger || ['gul', 'oransje', 'hvit', 'svart'];
  rot.classList.add('d3d', 'd3d-rop');
  rot.innerHTML = '';
  const el = (tag, cls, html) => { const e = document.createElement(tag); e.className = cls; if (html) e.innerHTML = html; return e; };
  const flate = el('div', 'd3d-ropflate');
  const ord = el('div', 'd3d-ropord');
  ord.textContent = 'Klar?';
  flate.appendChild(ord);
  rot.appendChild(flate);
  const kontroll = el('div', 'd3d-kontroll');
  const start = el('button', 'd3d-k d3d-k-spill', IK.spill + '<span>Start</span>');
  start.type = 'button';
  const tempo = el('button', 'd3d-k', '<span>Tempo: middels</span>');
  tempo.type = 'button';
  kontroll.append(start, tempo);
  if (valg.lukk) {
    const lukk = el('button', 'd3d-k d3d-k-lukk', IK.lukk);
    lukk.type = 'button';
    lukk.setAttribute('aria-label', 'Lukk');
    lukk.addEventListener('click', () => { stopp(); valg.lukk(); });
    kontroll.appendChild(lukk);
  }
  rot.appendChild(kontroll);
  const tempi = [['rolig', 4, 6], ['middels', 2.8, 4.5], ['raskt', 1.8, 3]];
  let ti = 1, tid = null, gaar = false, forrige = null;
  const neste = () => {
    let f;
    do { f = farger[Math.floor(Math.random() * farger.length)]; } while (farger.length > 1 && f === forrige);
    forrige = f;
    flate.style.background = css(f);
    ord.textContent = FARGE_NAVN[f] || f;
    ord.style.color = f === 'gul' || f === 'hvit' ? '#111' : '#fff';
    Stemme.stopp();
    Stemme.si(FARGE_NAVN[f] || f);
    const [, a, b] = tempi[ti];
    tid = setTimeout(neste, (a + Math.random() * (b - a)) * 1000);
  };
  const stopp = () => {
    gaar = false;
    clearTimeout(tid);
    start.innerHTML = IK.spill + '<span>Start</span>';
    flate.style.background = '';
    ord.textContent = 'Klar?';
    ord.style.color = '';
  };
  start.addEventListener('click', () => {
    if (gaar) { stopp(); return; }
    Stemme.lasOpp();
    gaar = true;
    start.innerHTML = IK.pause + '<span>Stopp</span>';
    ord.textContent = 'Spill mot veggen …';
    tid = setTimeout(neste, 2500);
  });
  tempo.addEventListener('click', () => {
    ti = (ti + 1) % tempi.length;
    tempo.innerHTML = '<span>Tempo: ' + tempi[ti][0] + '</span>';
  });
  return { stopp };
}

export function vis(rot, spec, valg = {}) {
  Stemme.init();
  if (spec && spec.tool === 'fargerop') return Fargerop(rot, Object.assign({}, valg, { farger: spec.colors }));
  return new Avspiller(rot, spec, valg);
}

export const versjon = '3.0';
