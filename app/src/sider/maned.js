// Månedsplan (B): hovedfokus, jobbe med, forslag fra prioriteringene, spesielle aktiviteter og evaluering.
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp, lesMerke, boks, kobleAvkrysning } from './felles.js';
import { hentSpiller } from './plan.js';

export async function vis(ctx, param) {
  const spiller = await hentSpiller(ctx, param);
  const tilbake = ctx.meg.rolle === 'trener' && spiller ? 'utvikling/spiller/' + spiller.id : 'utvikling';
  const [maneder, forslag] = spiller ? await Promise.all([data.hentManeder(spiller.id), data.hentForslag(spiller.id)]) : [[], []];
  const egen = ctx.meg.rolle === 'spiller';
  const valgtNr = Number(new URLSearchParams(location.hash.split('?')[1]).get('m')) || maneder.find((m) => m.status === 'na')?.nr || 1;
  const m = maneder.find((x) => x.nr === valgtNr);
  const hode = topp('Månedsplan', m ? `${m.navn}, måned ${m.nr} av ${maneder.length}` : '', { tilbake, tilbakeNavn: 'Utvikling' }) + (ctx.meg.rolle === 'forelder' ? lesMerke : '');
  if (!m) return { html: hode + '<section class="tavle"><p>Ingen månedsplan ennå. Den foreslås fra prioriteringene når 6-månedersplanen er klar.</p></section>' };

  const base = location.hash.split('?')[0];
  const forrige = maneder.find((x) => x.nr === m.nr - 1);
  const gjort = m.jobbeMed.filter((j) => j.gjort).length;
  const tom = !m.hovedfokus && !m.jobbeMed.length && !m.aktiviteter.length && !m.evaluering;
  const html = hode
    + `<nav class="maneder" aria-label="Måneder i planen">${maneder.map((x) =>
      `<a class="maned${x.status === 'ferdig' ? ' ferdig' : ''}" href="${esc(base)}?m=${x.nr}"${x.nr === m.nr ? ' aria-current="true"' : ''}>${esc(x.kort)}<small>${x.status === 'ferdig' ? 'Ferdig' : x.status === 'na' ? 'Nå' : '&nbsp;'}</small></a>`).join('')}</nav>`
    + (tom ? '<section class="tavle"><p>Ingenting skrevet for denne måneden ennå.</p></section>' : '')
    + (m.hovedfokus ? `<section class="tavle" aria-labelledby="hoved"><h2 class="tavle-etikett" id="hoved">Hovedfokus</h2><p class="felt-tekst">${esc(m.hovedfokus)}</p></section>` : '')
    + (m.jobbeMed.length ? `<section class="tavle glatt" aria-labelledby="jobbe">
        <div class="seksjon-hode"><h2 class="tavle-etikett" id="jobbe">Jobbe med</h2>${m.jobbeMed.some((j) => j.gjort != null) ? `<span class="meta">${gjort} av ${m.jobbeMed.length} denne uka</span>` : ''}</div>
        <ul>${m.jobbeMed.map((j, i) => `<li class="sjekk">${boks(j, i, egen)}
          <span class="rad-tekst"><span>${esc(j.tekst)}${j.gjort == null || egen ? '' : `<span class="skjult">${j.gjort ? ', gjort' : ', ikke gjort'}</span>`}</span>${j.kode ? `<span class="rad-under"><span class="kode liten">${esc(j.kode)}</span> ${esc(j.under)}</span>` : ''}</span></li>`).join('')}</ul>
        ${egen ? '<p class="lagret" aria-live="polite"></p>' : ''}</section>` : '')
    + (egen && m.status === 'na' && forslag.length ? `<section class="seksjon" aria-labelledby="forslag"><h2 class="h3" id="forslag">Forslag fra prioriteringene</h2>
        ${forslag.map((f) => `<div class="forslag"><span class="rad-tekst"><span class="rad-tittel">${esc(f.tittel)}</span><span class="rad-under">${esc(f.under)}</span></span>
          <button type="button" class="knapp sekundar liten" data-legg-til>${ikon('pluss', 'ikon-liten')}Legg til</button></div>`).join('')}
        <p class="lagret" aria-live="polite"></p></section>` : '')
    + (m.aktiviteter.length ? `<section class="tavle glatt" aria-labelledby="aktiv"><h2 class="tavle-etikett" id="aktiv">Spesielle aktiviteter</h2>
        <ul>${m.aktiviteter.map((a) => `<li class="sjekk">${a.dato ? `<b class="niva-pil">${esc(a.dato)}</b>` : ''}<span>${esc(a.tekst)}</span></li>`).join('')}</ul></section>` : '')
    + (m.evaluering ? `<section class="tavle glatt" aria-labelledby="evalm"><div class="seksjon-hode"><h2 class="tavle-etikett" id="evalm">Evaluering av ${esc(m.navn.toLowerCase())}</h2><span class="merke ok">Levert</span></div><p>${esc(m.evaluering)}</p></section>`
      : forrige?.evaluering ? `<section class="tavle glatt" aria-labelledby="evalf"><div class="seksjon-hode"><h2 class="tavle-etikett" id="evalf">Evaluering av ${esc(forrige.navn.toLowerCase())}</h2><span class="merke ok">Levert</span></div><p>${esc(forrige.evaluering)}</p></section>` : '');

  return {
    html,
    koble: (rot) => {
      const teller = rot.querySelector('[aria-labelledby="jobbe"] .meta');
      kobleAvkrysning(rot, data, m.jobbeMed, rot.querySelector('[aria-labelledby="jobbe"] .lagret'), () => {
        if (teller) teller.textContent = `${m.jobbeMed.filter((j) => j.gjort).length} av ${m.jobbeMed.length} denne uka`;
      });
      rot.querySelectorAll('[data-legg-til]').forEach((k) => k.addEventListener('click', () => {
        // TODO(app-kjerne): legg forslaget til i månedsplanen (data.lagreManed). Nå bare en beskjed.
        rot.querySelector('[aria-labelledby="forslag"] .lagret').textContent = 'Kommer: forslag lagres i månedsplanen senere.';
      }));
    }
  };
}
