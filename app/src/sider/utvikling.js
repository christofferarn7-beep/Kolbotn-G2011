// Utvikling: spillerkortet, 3 prioriteringer, trenerens kommentar og veien inn i skjemaene.
// Spiller: sitt eget. Forelder: barnets, bare lese. Trener: lagsoversikt, og hver spiller med kommentarfelt.
import { data } from '../data/index.js';
import { spillerkort, monterKort } from '../kort.js';
import { esc, kortDato } from '../util.js';
import { topp, kommentar, brikker, rad, lesMerke, kommentarSkjema, kobleKommentar } from './felles.js';
import { beskjedHtml } from './lag-felles.js';
import { malSeksjon, kobleKommentarer } from './mal.js';
import { trenerSpillerHtml } from './spiller-lag.js';

export async function vis(ctx, param) {
  const { meg } = ctx;
  if (meg.rolle === 'trener' && param[0] !== 'spiller') return lagsoversikt();
  const spiller = meg.rolle === 'trener' ? await data.finnSpiller(param[1]) : meg.spiller;
  if (!spiller) return { html: topp('Utvikling') + '<p class="brod-2">Fant ingen spiller knyttet til kontoen din. Ta kontakt med treneren.</p>' };

  const [kort, prio, komm, omrader] = await Promise.all([
    data.hentKort(spiller.id), data.hentPrioriteringer(spiller.id), data.hentKommentar(spiller.id, 'evaluering'), data.hentOmrader()
  ]);
  const egen = meg.rolle === 'spiller';
  const antall = omrader.reduce((n, o) => n + o.punkter.length, 0);
  const meta = kort.na ? `${kort.na.navn}, levert ${kortDato(kort.na.levert)}` : 'Ingen runde levert ennå';
  const q = egen ? '' : '/' + esc(spiller.id);

  const html = (meg.rolle === 'trener' ? topp(spiller.navn, meta, { tilbake: 'utvikling', tilbakeNavn: 'lagsoversikten' }) : topp('Utvikling', meta))
    + beskjedHtml() + (meg.rolle === 'forelder' ? lesMerke : '')
    + spillerkort({ spiller, kort, kanLeggeInnBilde: egen, kanStarte: egen })
    + (prio.length ? `<section class="seksjon" aria-labelledby="prio">
        <div class="seksjon-hode"><h2 class="h3" id="prio">${egen ? 'Mine 3 prioriteringer' : 'Prioriteringer'}</h2>${egen ? '<a class="meta lenke-trykk" href="#/utvikling/plan" aria-label="Endre prioriteringene">Endre</a>' : ''}</div>
        ${brikker(prio)}</section>` : '')
    + kommentar(komm)
    + (meg.rolle === 'trener' ? kommentarSkjema('evaluering', spiller.id) : '')
    + (egen && kort.na ? '<a class="knapp primar hel" href="#/utvikling/egenevaluering">Start ny egenevaluering</a>' : '')
    + `<nav class="liste" aria-label="Utviklingsdelen">
        ${egen ? rad('#/utvikling/egenevaluering', 'tavle', 'Egenevaluering', `A–D, ${antall} punkter, og E som ukesjekk`) : ''}
        ${rad('#/utvikling/plan' + q, 'utvikling', '6-månedersplan', 'Resultatmål, prioriteringer og fokus')}
        ${rad('#/utvikling/maned' + q, 'kalender', 'Månedsplan', 'Hovedfokus og hva du jobber med')}
      </nav>`
    // Periodemålene fra 2.0 (goals). Treneren får hele spillersiden fra 2.0 (logger, ukeplan, høyde).
    + (egen ? malSeksjon(ctx.L, ctx.L.mal || [], spiller.id, false) : '')
    + (meg.rolle === 'trener' ? trenerSpillerHtml(ctx.L, spiller.id) : '');

  return {
    html,
    koble: (rot) => {
      kobleKommentar(rot, data, ctx.oppfrisk);
      kobleKommentarer(rot, ctx);
      return monterKort(rot);
    }
  };
}

async function lagsoversikt() {
  const laget = await data.hentLaget();
  const rader = laget.map(({ spiller, prioriteringer }) => `<a class="rad spiller-rad" href="#/utvikling/spiller/${esc(spiller.id)}">
      <span class="rad-tekst"><span class="rad-tittel">${esc(spiller.navn)}${spiller.nr != null ? ', nr. ' + esc(spiller.nr) : ''}</span>
      ${prioriteringer.length
        ? `<span class="brikker">${prioriteringer.map((p) => `<span class="kode liten" title="${esc(p.navn)}">${esc(p.kode)}</span>`).join('')}</span>`
        : '<span class="rad-under">Ingen prioriteringer ennå</span>'}</span></a>`).join('');
  return {
    html: topp('Utvikling', 'Hvem jobber med hva')
      + `<section class="seksjon" aria-labelledby="laget"><h2 class="h3" id="laget">Laget</h2>
        ${laget.length ? `<nav class="liste" aria-label="Spillere">${rader}</nav>` : '<p class="brod-2">Ingen spillere ennå.</p>'}</section>`
  };
}
