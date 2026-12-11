// 6-månedersplan (B): resultatmål, de 3 prioriteringene, fokus i hverdagen, evaluering og trenerens kommentar.
import { data } from '../data/index.js';
import { esc, kortDato, idagStr } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp, kommentar, lesMerke, kommentarSkjema, kobleKommentar, boks, kobleAvkrysning } from './felles.js';

export async function hentSpiller(ctx, param) {
  return ctx.meg.rolle === 'trener' ? data.finnSpiller(param[0]) : ctx.meg.spiller;
}

export async function vis(ctx, param) {
  const spiller = await hentSpiller(ctx, param);
  const tilbake = ctx.meg.rolle === 'trener' && spiller ? 'utvikling/spiller/' + spiller.id : 'utvikling';
  const [plan, komm] = spiller ? await Promise.all([data.hentPlan(spiller.id), data.hentKommentar(spiller.id, 'plan')]) : [null, null];
  const egen = ctx.meg.rolle === 'spiller';
  const hode = topp('6-månedersplan', plan?.periode || '', { tilbake, tilbakeNavn: 'Utvikling' }) + (ctx.meg.rolle === 'forelder' ? lesMerke : '');
  if (!plan) {
    return { html: hode + `<section class="tavle"><p>Ingen plan ennå. Planen lages når ${egen ? 'du leverer' : 'spilleren leverer'} egenevalueringen og velger 3 prioriteringer.</p>
      ${egen ? '<a class="knapp primar" href="#/utvikling/egenevaluering">Start egenevaluering</a>' : ''}</section>` };
  }
  const apen = plan.evalueringApner <= idagStr();
  const html = hode
    + `<section class="tavle" aria-labelledby="resultat"><h2 class="tavle-etikett" id="resultat">Resultatmål</h2>
        <p class="felt-tekst">${esc(plan.resultatmal || 'Ikke skrevet ennå.')}</p></section>`
    + `<section class="seksjon" aria-labelledby="prio">
        <div class="seksjon-hode"><h2 class="h3" id="prio">Prioriteringer</h2><span class="merke noytral">${plan.prioriteringer.length} av 3 valgt</span></div>
        <ol class="seksjon">${plan.prioriteringer.map((p, i) => `<li class="prioritet">
          <span class="prioritet-nr" aria-hidden="true">${i + 1}</span>
          <div class="rad-tekst">
            <span class="rad-tittel"><span class="kode liten">${esc(p.kode)}</span>${esc(p.navn)}</span>
            ${p.fra ? `<span class="niva-pil">Nivå ${p.fra} ${ikon('chevron', 'ikon-liten')}<span class="skjult">til</span> ${p.til ?? ''}</span>` : ''}
            ${p.tiltak ? `<span class="rad-under">${esc(p.tiltak)}</span>` : ''}
          </div></li>`).join('')}</ol>
        ${egen ? '<p class="meta">Du kan ha maks 3. Bytt dem i neste egenevaluering.</p>' : ''}</section>`
    + (plan.fokus.length ? `<section class="tavle" aria-labelledby="fokus"><h2 class="tavle-etikett" id="fokus">Fokus i hverdagen</h2>
        <ul>${plan.fokus.map((f, i) => `<li class="sjekk">${boks(f, i, egen)}<span>${esc(f.tekst)}${f.gjort == null || egen ? '' : `<span class="skjult">${f.gjort ? ', klart' : ', ikke ennå'}</span>`}</span></li>`).join('')}</ul>
        ${egen ? '<p class="lagret" aria-live="polite"></p>' : ''}</section>` : '')
    + `<section class="tavle glatt" aria-labelledby="eval"><h2 class="tavle-etikett" id="eval">Evaluering</h2>
        ${plan.evaluering ? `<p>${esc(plan.evaluering)}</p>` : apen ? '<p>Perioden er ferdig. Evalueringen kommer i neste versjon av appen.</p>'
          : `<p class="las">${ikon('las')}Åpner ${esc(kortDato(plan.evalueringApner))}, når perioden er ferdig.</p>`}</section>`
    + kommentar(komm)
    + (ctx.meg.rolle === 'trener' ? kommentarSkjema('plan', spiller.id) : '');
  return { html, koble: (rot) => {
    kobleKommentar(rot, data, ctx.oppfrisk);
    kobleAvkrysning(rot, data, plan.fokus, rot.querySelector('[aria-labelledby="fokus"] .lagret'));
  } };
}
