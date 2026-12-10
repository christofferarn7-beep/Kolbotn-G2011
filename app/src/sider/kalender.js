// Kalender (B): uke for uke. Spiller: Alt / Laget / Min kalender. Forelder: lagets økter. Trener: + ny økt.
import { data } from '../data/index.js';
import { esc, idagStr, MND, DAG_KORT } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp } from './felles.js';

const VIS = [['alt', 'Alt'], ['laget', 'Laget'], ['min', 'Min kalender']];
const TYPE_IKON = { trening: 'trening', kamp: 'ball', egen: 'loper' };

const tilDato = (iso) => new Date(iso + 'T12:00:00Z');
const tilIso = (d) => d.toISOString().slice(0, 10);
const pluss = (iso, n) => { const d = tilDato(iso); d.setUTCDate(d.getUTCDate() + n); return tilIso(d); };

function ukenr(iso) {
  const d = tilDato(iso);
  d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));
  const jan4 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d - jan4) / 864e5 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
}

export async function vis(ctx) {
  const q = new URLSearchParams(location.hash.split('?')[1]);
  const idag = idagStr();
  const forskyv = Number(q.get('u')) || 0;
  const mandag = pluss(idag, -((tilDato(idag).getUTCDay() + 6) % 7) + forskyv * 7);
  const sondag = pluss(mandag, 6);
  const rolle = ctx.meg.rolle;
  const valg = rolle === 'forelder' ? 'laget' : VIS.some(([id]) => id === q.get('vis')) ? q.get('vis') : 'alt';

  const alle = await data.hentKalender(mandag, sondag);
  const synlige = alle.filter((h) => valg === 'alt' || (valg === 'min' ? h.type === 'egen' : h.type !== 'egen'));
  const lenke = (vis, u) => `#/kalender?vis=${vis}&u=${u}`;
  const [, m1, d1] = mandag.split('-').map(Number), [, m2, d2] = sondag.split('-').map(Number);
  const tittel = `Uke ${ukenr(mandag)}, ${d1}.${m1 === m2 ? '' : ' ' + MND[m1 - 1]}–${d2}. ${MND[m2 - 1]}`;

  const dager = Array.from({ length: 7 }, (_, n) => {
    const dato = pluss(mandag, n);
    const hend = synlige.filter((h) => h.dato === dato);
    if (!hend.length && n >= 5 && dato !== idag) return ''; // tom helg vises ikke
    return `<div class="dag${dato === idag ? ' i-dag' : ''}"${dato === idag ? ' aria-current="date"' : ''}>
      <div class="dag-merke"><small>${DAG_KORT[tilDato(dato).getUTCDay()]}</small><b>${Number(dato.slice(8))}</b></div>
      ${hend.length ? `<div class="hendelser">${hend.map((h) => `<div class="hendelse${h.type === 'egen' ? ' min' : ''}${h.type === 'kamp' ? ' kamp-type' : ''}${h.avlyst ? ' avlyst' : ''}">
          <span class="hendelse-type">${ikon(TYPE_IKON[h.type] || 'kalender', 'ikon-liten')}</span>
          <span class="rad-tekst"><span class="rad-tittel">${esc(h.tittel)}</span><span class="rad-under">${h.avlyst ? '<span class="merke feil-merke">Avlyst</span> ' : ''}${esc(h.under)}</span></span>
          <span class="tid">${esc(h.tid)}</span></div>`).join('')}</div>` : '<p class="ingen">Hvile</p>'}
    </div>`;
  }).join('');

  const html = topp('Kalender', rolle === 'spiller' ? 'Lagets økter og din egen plan' : 'Lagets økter')
    + (rolle !== 'forelder' ? `<nav class="segment" aria-label="Vis">${VIS.map(([id, navn]) =>
      `<a href="${lenke(id, forskyv)}"${id === valg ? ' aria-current="page"' : ''}>${navn}</a>`).join('')}</nav>` : '')
    + `<section class="tavle glatt" aria-labelledby="uke">
        <div class="uke-hode">
          <a class="ikon-knapp" href="${lenke(valg, forskyv - 1)}" aria-label="Forrige uke">${ikon('tilbake')}</a>
          <h2 class="h3" id="uke">${esc(tittel)}</h2>
          <a class="ikon-knapp" href="${lenke(valg, forskyv + 1)}" aria-label="Neste uke">${ikon('chevron')}</a>
        </div>
        <div>${dager || '<p class="ingen">Ingenting denne uka.</p>'}</div>
      </section>`
    + (rolle === 'spiller' ? `<button type="button" class="knapp sekundar hel" data-ny>${ikon('pluss')}Legg til i min kalender</button>` : '')
    + (rolle === 'trener' ? `<button type="button" class="knapp primar hel" data-ny>${ikon('pluss')}Ny økt</button>` : '')
    + '<p class="meta" data-ny-tekst aria-live="polite"></p>';

  return {
    html,
    koble: (rot) => rot.querySelector('[data-ny]')?.addEventListener('click', () => {
      // TODO: skjema for ny hendelse (Min kalender: personal_entries, trener: events i 2.0-tabellene).
      rot.querySelector('[data-ny-tekst]').textContent = 'Kommer i neste steg. Bruk 2.0-appen til da.';
    })
  };
}
