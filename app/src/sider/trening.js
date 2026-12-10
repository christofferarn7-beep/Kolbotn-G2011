// Trening (B, demoflate i mørk A): egentrening koblet til prioriteringene, 3D-demo med stemme,
// treningsbank og spillmodell. Forelder: samme, bare lese. Trener: samme + legge inn innhold (kommer).
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp } from './felles.js';
import { monterDemo } from '../plass/demo3d.js';
import { spillStemme, stemmePa, settStemme } from '../plass/stemme.js';
import { monterMedia } from '../plass/media.js';

const FANER = [['egentrening', 'Egentrening'], ['bank', 'Treningsbank'], ['spillmodell', 'Spillmodell']];

export async function vis(ctx, param) {
  const fane = FANER.some(([id]) => id === param[0]) ? param[0] : 'egentrening';
  const t = await data.hentTrening(ctx.meg.spiller?.id);
  const segment = `<nav class="segment" aria-label="Trening">${FANER.map(([id, navn]) =>
    `<a href="#/trening/${id}"${id === fane ? ' aria-current="page"' : ''}>${navn}</a>`).join('')}</nav>`;
  const hode = topp('Trening', ctx.meg.rolle === 'spiller' ? 'Koblet til prioriteringene dine' : 'Egentrening, treningsbank og spillmodell');

  if (fane !== 'egentrening') {
    const navn = fane === 'bank' ? 'Treningsbanken' : 'Spillmodellen';
    return { html: hode + segment + `<section class="tavle"><p>${navn} flyttes inn fra 2.0 i et senere steg. Innholdet er lagets eget og legges inn per lag.</p>
      ${ctx.meg.rolle === 'trener' ? '<p class="meta">Som trener kan du legge inn innhold her når det er klart.</p>' : ''}</section>` };
  }

  const demo = t.demo;
  const html = hode + segment
    + `<section class="kamp" aria-labelledby="demo">
        <div class="kamp-flate plass-3d" data-plass-3d>
          <p class="plass-3d-tekst">${demo ? '3D-demoen kommer her' : 'Ingen demo valgt'}</p>
          <div class="kamp-kontroll">
            <button type="button" class="kamp-knapp" data-stemme aria-pressed="${stemmePa()}" aria-label="Stemme">${ikon('lyd')}</button>
            <button type="button" class="kamp-knapp" aria-label="Snu kameraet" disabled>${ikon('roter')}</button>
          </div>
        </div>
        <div class="kamp-tekst"><div class="kamp-tittel">
          <button type="button" class="kamp-knapp spill" data-spill aria-label="Spill av demoen"${demo ? '' : ' disabled'}>${ikon('spill')}</button>
          <div class="rad-tekst"><h2 class="h3" id="demo">${esc(demo?.tittel || '3D-demo')}</h2><p>${esc(demo?.tekst || 'Velg en øvelse under.')}</p></div>
        </div></div>
      </section>`
    + (t.tilPrioriteringer.length ? `<section class="seksjon" aria-labelledby="prio"><h2 class="h3" id="prio">${ctx.meg.rolle === 'spiller' ? 'Til prioriteringene dine' : 'Til prioriteringene'}</h2>
        <nav class="liste">${t.tilPrioriteringer.map((p) => `<a class="rad" href="#/trening"><span class="kode">${esc(p.kode)}</span><span class="rad-tekst"><span class="rad-tittel">${esc(p.tittel)}</span><span class="rad-under">${esc(p.under)}</span></span>${ikon('chevron', 'chevron')}</a>`).join('')}</nav></section>` : '');

  return {
    html,
    koble: (rot) => {
      monterMedia(rot);
      const rydd = monterDemo(rot.querySelector('[data-plass-3d]'), demo?.id);
      rot.querySelector('[data-spill]')?.addEventListener('click', () => spillStemme(demo?.id));
      rot.querySelector('[data-stemme]').addEventListener('click', (e) => {
        const pa = e.currentTarget.getAttribute('aria-pressed') !== 'true';
        e.currentTarget.setAttribute('aria-pressed', String(pa));
        settStemme(pa);
      });
      return rydd;
    }
  };
}
