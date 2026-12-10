import lag from 'virtual:lag';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);

export const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
export const DAG_KORT = ['søn', 'man', 'tir', 'ons', 'tor', 'fre', 'lør'];

const datoFmt = new Intl.DateTimeFormat('nb-NO', { timeZone: lag.tidssone, weekday: 'long', day: 'numeric', month: 'long' });
const isoFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: lag.tidssone }); // gir ÅÅÅÅ-MM-DD

/** Dagens dato i lagets tidssone, som ÅÅÅÅ-MM-DD. */
export const idagStr = () => isoFmt.format(new Date());
export const storForbokstav = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const langDato = (d) => storForbokstav(datoFmt.format(d));

/** «14. januar» fra ÅÅÅÅ-MM-DD */
export function kortDato(iso) {
  const [, m, d] = iso.split('-').map(Number);
  return d + '. ' + MND[m - 1];
}

/** Perioden (fra oppsettfila) som gjelder for en dato. */
export function periodeFor(iso) {
  return (lag.sesong.perioder || []).find((p) => p.fra <= iso && iso <= p.til) || null;
}

export const initialer = (navn) => navn.split(/\s+/).filter(Boolean).map((n) => n[0]).slice(0, 2).join('').toUpperCase();

/** Høyde på søyler o.l.: CSS-variabler settes via CSSOM, som CSP tillater (ingen style="…" i HTML). */
export function settVariabler(rot) {
  rot.querySelectorAll('[data-h]').forEach((el) => el.style.setProperty('--h', el.dataset.h));
  rot.querySelectorAll('[data-v]').forEach((el) => el.style.setProperty('--v', el.dataset.v));
}

/** Adresse til en fil fra lagets mappe (logo o.l.), riktig også når appen ligger i en undermappe. */
export const fil = (navn) => import.meta.env.BASE_URL + navn;
