// Spillerkortet (C). Ingen samlet tall, ingen 1–10: bare søyler A–E, nå mot forrige runde.
import lag from 'virtual:lag';
import { esc, fil, initialer } from './util.js';
import { ikon } from './ikoner.js';
import { KORTNAVN } from './data/punkter.js';
import { soyler, vipp } from './bevegelse.js';

const OMR = ['A', 'B', 'C', 'D', 'E'];

function beskrivelse(na, forrige) {
  if (!forrige) return 'Søyler for områdene A til E fra første runde.';
  const opp = OMR.filter((k) => na.verdier[k] > forrige.verdier[k]);
  if (opp.length === 5) return 'Søyler for områdene A til E. Høyere enn forrige runde i alle fem områdene.';
  if (!opp.length) return 'Søyler for områdene A til E. Ingen områder er høyere enn forrige runde.';
  return 'Søyler for områdene A til E. Høyere enn forrige runde i ' + opp.join(', ') + '.';
}

/** @param {{spiller, kort, kanLeggeInnBilde?: boolean, kanStarte?: boolean}} o */
export function spillerkort({ spiller, kort, kanLeggeInnBilde = false, kanStarte = false }) {
  const { na, forrige } = kort;
  const tomt = !na;
  const portrett = spiller.bilde
    ? `<img src="${esc(spiller.bilde)}" alt="">`
    : `<span class="kort-initialer" aria-hidden="true">${esc(initialer(spiller.navn))}</span>`;
  const pos = [spiller.posisjon, spiller.fot === 'venstre' ? 'venstrebeint' : spiller.fot === 'hoyre' ? 'høyrebeint' : spiller.fot === 'begge' ? 'tobeint' : ''].filter(Boolean).join(', ');

  const stolper = tomt
    ? `<div class="soyler" aria-hidden="true">${OMR.map(() => '<div class="soyle"></div>').join('')}</div>`
    : `<div class="soyler" role="img" aria-label="${esc(beskrivelse(na, forrige))}">${OMR.map((k) =>
      `<div class="soyle" data-na="${na.verdier[k] || 0}" data-forrige="${forrige ? forrige.verdier[k] || 0 : 0}">${forrige ? '<i class="soyle-forrige"></i>' : ''}<i class="soyle-na"></i></div>`).join('')}</div>`;

  const merker = `<div class="soyle-merker" aria-hidden="true">${OMR.map((k) =>
    `<span class="soyle-merke"><span class="soyle-bokstav">${k}</span>${tomt ? '' : `<span class="soyle-navn">${esc(KORTNAVN[k])}</span>`}</span>`).join('')}</div>`;

  const bunn = tomt
    ? `<p class="tomt-tekst">Søylene fylles når ${kanStarte ? 'du' : 'spilleren'} har levert første egenevaluering.${kanStarte ? ' Det tar rundt 10 minutter, og du kan lagre underveis.' : ''}</p>
       ${kanStarte ? '<a class="kort-knapp" href="#/utvikling/egenevaluering">Kom i gang</a>' : ''}`
    : `<p class="forklaring"><span><i class="prikk"></i>Nå, ${esc(na.navn.toLowerCase())}</span>${forrige ? `<span><i class="prikk forrige"></i>Forrige, ${esc(forrige.navn.toLowerCase())}</span>` : ''}</p>`;

  return `<article class="spillerkort${tomt ? ' tomt' : ''}" data-runde="${tomt ? '' : esc(na.id)}" aria-label="Spillerkortet til ${esc(spiller.navn)}">
    <div class="kort-lag"><img src="${esc(fil(lag.logo))}" alt="${esc(lag.logoAlt)}"><span>${esc(lag.kortnavn)}</span></div>
    <div class="kort-topp">
      <div class="kort-portrett">${portrett}${spiller.nr != null ? `<span class="kort-nr-merke">${esc(spiller.nr)}</span>` : ''}</div>
      <div class="kort-id">
        <h2 class="kort-navn">${esc(spiller.navn)}</h2>
        ${pos ? `<p class="kort-pos">${esc(pos)}</p>` : ''}
        ${!spiller.bilde && kanLeggeInnBilde ? `<a class="kort-knapp" href="#/meg">${ikon('kamera', 'ikon-liten')}Legg inn bilde</a>` : ''}
      </div>
    </div>
    <div>${stolper}${merker}</div>
    ${bunn}
  </article>`;
}

/** Kalles etter at kortet står i DOM: søylehøyder, vekst og vipp. */
export function monterKort(rot) {
  const kort = rot.querySelector('.spillerkort');
  if (!kort) return () => {};
  soyler(kort, kort.dataset.runde);
  return vipp(kort);
}
