// Perioden med én stripe per økt (som 2.0s periodeStriper/stripeteller). Brukes på Meg og i Kalender.
// personlig = spilleren ser egne loggede økter (logget / ikke logget); ellers vises spilt / kommer.
import { esc } from '../util.js';
import { LOGG_TYPER, sluttTid, osloDatoStr } from '../lag/hjelp.js';

export function okterIPeriode(L, p) {
  return L.hendelser.filter((h) => {
    if (!LOGG_TYPER.includes(h.kind)) return false;
    const dag = osloDatoStr(new Date(h.starts_at));
    return h.period_id === p.id || (dag >= p.start_date && dag <= p.end_date);
  }).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
}

export function periodeStriper(L, p, personlig) {
  const okter = okterIPeriode(L, p);
  const loggFor = (id) => (L.logger || []).find((l) => l.event_id === id);
  const naa = Date.now();
  let nesteMerket = false;
  const tilstander = okter.map((h) => {
    if (h.status === 'avlyst') return 'avlyst';
    const ferdig = sluttTid(h).getTime() < naa;
    if (new Date(h.starts_at).getTime() <= naa && !ferdig) return 'naa';
    if (ferdig) return personlig ? (loggFor(h.id) ? 'pa' : 'bom') : 'pa';
    if (!nesteMerket) { nesteMerket = true; return 'naa'; }
    return 'fram';
  });
  const spilt = okter.filter((h) => h.status !== 'avlyst' && sluttTid(h).getTime() < naa);
  const logget = spilt.filter((h) => loggFor(h.id)).length;
  return { okter, tilstander, spilt, logget, logger: okter.map((h) => loggFor(h.id)).filter(Boolean) };
}

const NAVN = { pa: 'Logget', bom: 'Ikke logget', fram: 'Kommer', avlyst: 'Avlyst', spilt: 'Spilt' };

export function stripeteller(tilstander, etikett) {
  return `<div class="stripeteller" role="img" aria-label="${esc(etikett)}">${tilstander.map((t) => `<span class="${t}"></span>`).join('')}</div>`;
}

export function stripeForklaring(typer) {
  return `<p class="stripe-forklaring">${typer.map((t) => `<span><i class="${t === 'spilt' ? 'pa' : t}"></i>${NAVN[t]}</span>`).join('')}</p>`;
}

/** Setning + stripe + forklaring for en periode. */
export function periodeStripeHtml(L, p, personlig, etterSetning = '') {
  const { okter, tilstander, spilt, logget } = periodeStriper(L, p, personlig);
  if (!okter.length) return '';
  const planlagt = okter.filter((h) => h.status !== 'avlyst').length;
  const setning = personlig
    ? (spilt.length ? `Du har logget <b>${logget}</b> av <b>${spilt.length}</b> økter${etterSetning}` : 'Første økt i perioden er ikke spilt ennå')
    : `<b>${spilt.length}</b> av <b>${planlagt}</b> økter er spilt`;
  const typer = (personlig ? ['pa', 'bom', 'fram'] : ['spilt', 'fram']).concat(tilstander.includes('avlyst') ? ['avlyst'] : []);
  const etikett = personlig ? `Logget ${logget} av ${spilt.length} økter` : `${spilt.length} av ${planlagt} økter spilt`;
  return stripeteller(tilstander, etikett) + `<p class="stor-setning">${setning}</p>` + stripeForklaring(typer);
}
