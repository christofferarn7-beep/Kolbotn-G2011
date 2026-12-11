// Lagappen 3.0 – skallet: innlogging, fanebar og ruter. Alt lagspesifikt kommer fra virtual:lag (oppsettfila).
import './tokens.css';
import 'virtual:lag.css';
import './app.css';
import './tema-mork.css';
import lag from 'virtual:lag';
// Lagets stil fra oppsettfila («tema»: "mork" | "lys"). Settes før noe tegnes, så siden ikke blinker.
document.documentElement.dataset.tema = lag.tema || 'lys';
import { data, erDemo, som } from './data/index.js';
import { megSom } from './data/som.js';
import { leggInnIkoner, ikon } from './ikoner.js';
import { esc } from './util.js';
import { lastOppstart, oppstartFeilHtml } from './oppstart.js';
import { visInngang, sendInngang } from './sider/inngang.js';
import * as idag from './sider/idag.js';
import * as utvikling from './sider/utvikling.js';
import * as egenevaluering from './sider/egenevaluering.js';
import * as plan from './sider/plan.js';
import * as maned from './sider/maned.js';
import * as trening from './sider/trening.js';
import * as kalender from './sider/kalender.js';
import * as meg from './sider/meg.js';
import * as mal from './sider/mal.js';

const app = document.getElementById('app');

const FANER = [
  ['i-dag', 'I dag', 'idag'],
  ['utvikling', 'Utvikling', 'utvikling'],
  ['trening', 'Trening', 'trening'],
  ['kalender', 'Kalender', 'kalender'],
  ['meg', 'Meg', 'meg']
];

// Rute -> side. Parametre etter rutenavnet sendes videre (f.eks. utvikling/spiller/<id>).
const SIDER = {
  'i-dag': idag, utvikling, 'utvikling/egenevaluering': egenevaluering, 'utvikling/plan': plan,
  'utvikling/maned': maned, 'utvikling/mal': mal, trening, kalender, meg
};

// Gamle 2.0-adresser (bokmerker, lenker i meldinger) sendes til riktig sted i 3.0. Spørreparametrene følger med.
const GAMLE = {
  hjem: 'i-dag', uke: 'i-dag', inspirasjon: 'i-dag', logg: 'i-dag/logg', okt: 'i-dag/okt',
  kalender: 'kalender', hendelse: 'kalender/okt', oppforing: 'kalender/oppforing', samtale: 'kalender/samtale',
  plan: 'trening/plan', spillmodell: 'trening/spillmodell', treningsbank: 'trening/bank', sesong: 'trening/sesong', mer: 'trening',
  egentrening: 'trening', trener: 'meg/trener', mal: 'utvikling/mal', spiller: 'utvikling/spiller'
};
function nyAdresse(r) {
  const [sti, sporring = ''] = r.split('?');
  if (!(sti in GAMLE) || sti === 'kalender') return null; // kalender og kalender?vis=min finnes også i 3.0
  const q = new URLSearchParams(sporring);
  if (sti === 'egentrening' && q.get('id')) return 'trening/program?id=' + encodeURIComponent(q.get('id'));
  if (sti === 'spiller') { const id = q.get('id'); return id ? 'utvikling/spiller/' + encodeURIComponent(id) : 'utvikling'; }
  if (sti === 'treningsbank' && q.get('nr')) return 'trening/bank?nr=' + encodeURIComponent(q.get('nr'));
  return GAMLE[sti] + (sporring ? '?' + sporring : '');
}

let ctx = null;
let rydd = () => {};
// «Se appen som spiller»: trenerens egen ctx tas vare på her mens ctx viser spilleren/forelderen.
// Bare i minnet: omlasting gjør treneren til seg selv igjen.
let trenerCtx = null;

function nullstill() { ctx = null; trenerCtx = null; som.slutt(); }

async function loggUt() {
  try { await data.loggUt(); } catch (e) { console.warn(e); } // logg ut lokalt selv uten nett
  nullstill();
  if (location.hash === '#/logg-inn') vis(); else location.hash = '#/logg-inn';
}
function oppfrisk() {
  if (trenerCtx) { vis(); return; } // ingenting er lagret i «se som», så ingenting å lese på nytt
  ctx = null; data.glemLag?.(); vis();
}

/** valg = { rolle: 'spiller'|'forelder', spiller: id, forelder?: profil-id }. Bare treneren. */
async function seSom(valg) {
  if (ctx?.meg.rolle !== 'trener' || !ctx.L.trener) throw new Error('Bare for trenere.');
  const meg = await megSom(data, ctx.L.trener, valg);
  const L = await data.lastLag(meg);
  trenerCtx = ctx;
  som.start({ rolle: meg.rolle, navn: meg.navn });
  const fornavn = String(valg.rolle === 'forelder' ? meg.spiller.navn : meg.navn).split(' ')[0];
  ctx = { ...trenerCtx, meg, L, som: { rolle: meg.rolle, tekst: valg.rolle === 'forelder' ? 'en forelder til ' + fornavn : fornavn } };
  gaTil('i-dag');
}
function avsluttSom() {
  if (!trenerCtx) return;
  ctx = trenerCtx; trenerCtx = null;
  som.slutt();
  gaTil('meg/trener');
}
const somStripe = (s) => `<aside class="som-stripe" aria-label="Du ser appen som en annen"><span>Du ser appen som <b>${esc(s.tekst)}</b></span>
  <button type="button" class="som-avslutt" data-avslutt-som>Avslutt</button></aside>`;

const rute = () => location.hash.replace(/^#\/?/, '');
const gaTil = (r) => { if (rute() === r) vis(); else location.hash = '#/' + r; };

function fanebar(aktiv) {
  return `<nav class="fanebar" aria-label="Hovedmeny">${FANER.map(([r, navn, id]) =>
    `<a class="fane" href="#/${r}"${r === aktiv ? ' aria-current="page"' : ''}><span class="fane-ikon">${ikon(id)}</span>${navn}</a>`).join('')}</nav>`;
}

function finnSide(r) {
  const deler = r.split('/');
  for (let n = deler.length; n > 0; n--) {
    const navn = deler.slice(0, n).join('/');
    if (SIDER[navn]) return { side: SIDER[navn], param: deler.slice(n) };
  }
  return null;
}

async function vis() {
  rydd(); rydd = () => {};
  const gammel = nyAdresse(rute());
  if (gammel) { location.replace('#/' + gammel); return; }
  const r = rute().split('?')[0];
  let inne = false;
  try { inne = await data.innlogget(); } catch (e) { console.warn(e); }
  if (!inne) {
    nullstill();
    app.innerHTML = visInngang(r, { gaTil: start });
    return;
  }
  // Hvem jeg er + lagdelen fra 2.0 (økter, logger, høyde, samtykker, samtaler, feed …), én gang per innlogging.
  if (!ctx?.L) {
    const o = await lastOppstart(data);
    if (o.feil) {
      console.error(o.feil);
      nullstill();
      app.innerHTML = oppstartFeilHtml(o.feil.message, esc);
      app.querySelector('[data-proev-igjen]').addEventListener('click', () => { data.glemLag?.(); vis(); });
      app.querySelector('[data-logg-ut]').addEventListener('click', loggUt);
      app.querySelector('h1').focus();
      return;
    }
    ctx = { meg: o.meg, L: o.L, gaTil, lag, loggUt, oppfrisk, seSom, avsluttSom };
  }
  const treff = finnSide(r) || { side: idag, param: [] };
  const fane = r.split('/')[0] in SIDER ? r.split('/')[0] : 'i-dag';
  try {
    const { html, koble } = await treff.side.vis(ctx, treff.param);
    app.innerHTML = (ctx.som ? somStripe(ctx.som) : '') + `<main class="skjerm" id="innhold">${html}</main>${fanebar(fane)}`;
    rydd = (koble && koble(app.querySelector('#innhold'))) || (() => {});
  } catch (e) {
    console.error(e);
    app.innerHTML = `<main class="skjerm"><h1 class="h1" tabindex="-1">Noe gikk galt</h1><p class="feilmelding" role="alert">${esc(e.message)}</p>
      <a class="knapp sekundar" href="#/i-dag">Til I dag</a></main>${fanebar(fane)}`;
    if (ctx?.som) app.insertAdjacentHTML('afterbegin', somStripe(ctx.som));
  }
  // Ny side: til toppen og fokus på overskriften (ingen animasjon på fanebytte).
  window.scrollTo(0, 0);
  const h1 = app.querySelector('h1');
  if (h1 && document.activeElement !== document.body) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
}

async function start(r = 'i-dag') {
  nullstill();
  gaTil(r);
}

leggInnIkoner();
window.addEventListener('hashchange', vis);
// Stripa i «se som»: tegnes av vis(), så klikket fanges her.
app.addEventListener('click', (e) => { if (e.target.closest('[data-avslutt-som]')) avsluttSom(); });
// Skjemaene på innloggingssidene håndteres her, siden de vises før ctx finnes.
app.addEventListener('submit', async (e) => {
  const skjema = e.target.closest('form[data-inngang]');
  if (!skjema) return;
  e.preventDefault();
  const feltFeil = skjema.querySelector('.feilmelding');
  const knapp = skjema.querySelector('button[type="submit"]');
  knapp.disabled = true;
  feltFeil.hidden = true;
  try {
    const d = Object.fromEntries(new FormData(skjema));
    const neste = await sendInngang(skjema.dataset.inngang, d);
    start(neste);
  } catch (err) {
    feltFeil.textContent = err instanceof TypeError ? 'Fikk ikke kontakt med serveren. Sjekk nettet og prøv igjen.' : err.message;
    feltFeil.hidden = false;
    knapp.disabled = false;
  }
});
if (erDemo) document.documentElement.dataset.demo = '1';
vis();
