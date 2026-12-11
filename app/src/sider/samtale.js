// Spillersamtaler (2.0 #/samtale), nå under Kalender: kalender/samtale. Samme tabeller og rpc-er som 2.0.
// Spiller booker selv (først til mølla) eller svarer «annen løsning». Forelder ser barnets tid/svar.
// Trener: åpne/stenge påmelding, timeplan, sett inn spiller, frigjør tid, fjern svar, kopier timeplanen.
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { topp } from './felles.js';
import { beskjedHtml, settBeskjed, kobleSkjema, kobleHandling, skjemaFeil } from './lag-felles.js';
import { dagInfo, tidTekst, tekstFelt } from '../lag/hjelp.js';

const SAMTALE_VALG = { annen_dag: 'Annen dag', telefon: 'Telefon eller video', annet: 'Annet' };

const tiderFor = (r, kilde) => kilde.filter((t) => t.samtale_id === r.id).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
export function aktiveSamtaler(L) {
  const naa = Date.now();
  return L.samtaler.filter((r) => tiderFor(r, L.samtaleTider).some((t) => new Date(t.ends_at).getTime() > naa))
    .sort((a, b) => new Date(tiderFor(a, L.samtaleTider)[0].starts_at) - new Date(tiderFor(b, L.samtaleTider)[0].starts_at));
}
const dag = (r, L) => { const t = tiderFor(r, L.samtaleTider); return t.length ? dagInfo(t[0].starts_at).lang : ''; };
const sted = (r) => (r.location ? ' · ' + r.location : '');
function medPauser(tider) {
  const ut = [];
  tider.forEach((t, i) => {
    const f = tider[i - 1];
    if (f && new Date(t.starts_at) > new Date(f.ends_at)) ut.push({ pause: true, starts_at: f.ends_at, ends_at: t.starts_at });
    ut.push(t);
  });
  return ut;
}

/** Kortet på I dag: book tid, eller tiden du har. Trener: status. */
export function samtaleKort(L, rolle) {
  return aktiveSamtaler(L).map((r) => {
    if (rolle === 'trener') {
      const n = tall(r, L);
      return `<section class="tavle"><div class="seksjon-hode"><h2 class="tavle-etikett">${esc(r.title)}</h2>${r.apen ? '<span class="merke ok">Åpen</span>' : '<span class="merke noytral">Stengt</span>'}</div>
        <p><b>${esc(dag(r, L))}: ${n.medTid.size} av ${n.tider.length} tider booket</b></p><p class="meta">${n.svar.length} annen løsning · ${n.ikkeSvart.length} har ikke svart</p>
        <a class="knapp sekundar liten" href="#/kalender/samtale">${r.apen ? 'Se oversikten' : 'Åpne påmeldingen'}</a></section>`;
    }
    const tid = tiderFor(r, L.samtaleTider).find((t) => t.min);
    const svar = L.samtaleSvar.find((s) => s.samtale_id === r.id);
    if (tid) {
      return `<section class="tavle"><h2 class="tavle-etikett">${esc(r.title)}</h2><p><b>${rolle === 'spiller' ? 'Din tid' : 'Tiden til barnet ditt'}: ${esc(dagInfo(tid.starts_at).lang.toLowerCase())} kl. ${esc(tidTekst(tid))}</b></p>
        ${r.location ? `<p class="meta">${esc(r.location)}</p>` : ''}<a class="knapp tekst" href="#/kalender/samtale">${rolle === 'spiller' && r.apen ? 'Se eller bytt tid' : 'Se samtalen'}</a></section>`;
    }
    if (svar) {
      return `<section class="tavle"><h2 class="tavle-etikett">${esc(r.title)}</h2><p><b>${rolle === 'spiller' ? 'Du har svart' : 'Svar'}: ${esc(SAMTALE_VALG[svar.valg] || svar.valg)}</b></p>
        <p class="meta">Treneren tar kontakt for å avtale.</p><a class="knapp tekst" href="#/kalender/samtale">Se samtalen</a></section>`;
    }
    if (!r.apen || rolle !== 'spiller') return '';
    const tider = tiderFor(r, L.samtaleTider);
    const ledige = tider.filter((t) => t.ledig).length;
    return `<section class="tavle"><h2 class="tavle-etikett">${esc(r.title)}</h2><p><b>Book tid til samtalen</b></p>
      <p class="meta">${esc(dag(r, L) + sted(r))}. ${ledige ? `${ledige} av ${tider.length} tider er ledige. Først til mølla.` : 'Alle tidene er tatt. Si fra hva som passer.'}</p>
      <a class="knapp primar liten" href="#/kalender/samtale">${ledige ? 'Book tid' : 'Svar her'}</a></section>`;
  }).join('');
}

function tall(r, L) {
  const t = L.trener;
  const tider = tiderFor(r, t?.samtaleTider || []);
  const svar = L.samtaleSvar.filter((s) => s.samtale_id === r.id);
  const medTid = new Set(tider.filter((x) => x.player_id).map((x) => x.player_id));
  const medSvar = new Set(svar.map((s) => s.player_id));
  const aktive = (t?.spillere || []).filter((s) => s.active);
  return { tider, svar, medTid, medSvar, aktive, ikkeSvart: aktive.filter((s) => !medTid.has(s.id) && !medSvar.has(s.id)) };
}

export async function vis(ctx) {
  const { L, meg } = ctx;
  const trener = meg.rolle === 'trener';
  const hode = topp('Spillersamtale', trener ? 'Bare for trenere' : meg.rolle === 'forelder' ? 'Samtale med treneren' : 'Book tid', { tilbake: 'kalender', tilbakeNavn: 'Kalender' }) + beskjedHtml();
  if (L.samtaleFeil) return { html: hode + '<section class="tavle"><p>Fikk ikke hentet tidene. Last siden på nytt.</p></section>' };
  const runder = aktiveSamtaler(L);
  if (!runder.length) return { html: hode + `<section class="tavle"><p>${trener ? 'Ingen kommende samtaler.' : 'Det er ingen samtaler å booke akkurat nå.'}</p></section>` };
  const html = hode + runder.map((r) => (trener ? forTrener(r, L) : meg.rolle === 'forelder' ? forForelder(r, L) : forSpiller(r, L))).join('');
  const ferdig = (t) => { settBeskjed(t); ctx.oppfrisk(); };
  return {
    html,
    koble: (rot) => {
      kobleHandling(rot, 'book-samtale', async (d) => { await data.bookSamtale(d.id); ferdig('Tiden er din. Vi ses!'); },
        (k) => (k.dataset.har ? `Bytte fra ${k.dataset.har} til ${k.dataset.tid}?` : ''));
      kobleHandling(rot, 'avbestill-samtale', async (d) => { await data.avbestillSamtale(d.samtale); ferdig('Tiden er gitt fra deg.'); }, 'Gi fra deg tiden? Da kan andre ta den.');
      kobleSkjema(rot, 'samtale-annen', async (d) => {
        if (!SAMTALE_VALG[d.valg]) throw new Error('Velg hva som passer best.');
        const merknad = tekstFelt(d.merknad);
        if (merknad && merknad.length > 300) throw new Error('Skriv litt kortere (maks 300 tegn).');
        if (d.har && !window.confirm(`Da gir du fra deg tiden ${d.har}. Vil du det?`)) throw new Error(`Svaret er ikke sendt. Du har fortsatt tiden ${d.har}.`);
        await data.samtaleAnnen(d.samtale, d.valg, merknad);
        ferdig('Takk! Treneren tar kontakt for å avtale.');
      });
      kobleHandling(rot, 'samtale-apen', async (d) => { await data.settSamtaleApen(d.id, d.apen === 'ja'); ferdig(d.apen === 'ja' ? 'Påmeldingen er åpnet.' : 'Påmeldingen er stengt.'); });
      kobleHandling(rot, 'samtale-frigjor', async (d) => { await data.frigjorSamtaletid(d.id); ferdig('Tiden er frigjort.'); }, 'Frigjøre tiden? Spilleren mister den.');
      kobleHandling(rot, 'samtale-fjern-svar', async (d) => { await data.fjernSamtaleSvar(d.samtale, d.spiller); ferdig('Svaret er fjernet.'); }, 'Fjerne svaret? Da havner han under «Ikke svart».');
      kobleSkjema(rot, 'samtale-sett-inn', async (d) => {
        if (!d.spiller) throw new Error('Velg spiller.');
        if (!d.tid) throw new Error('Velg tid.');
        await data.bookSamtale(d.tid, d.spiller);
        ferdig('Spilleren er satt inn.');
      });
      kobleHandling(rot, 'kopier', async (d, k) => {
        const tekst = rot.querySelector('#' + d.kilde).value;
        try { await navigator.clipboard.writeText(tekst); k.textContent = 'Kopiert'; } catch { rot.querySelector('#' + d.kilde).select(); }
        k.disabled = false;
      });
    }
  };
}

const info = (r, L) => `<section class="tavle"><h2 class="h3">${esc(r.title)}</h2><p class="meta">${esc(dag(r, L) + sted(r))}</p>${r.details ? `<p>${esc(r.details)}</p>` : ''}</section>`;

function forSpiller(r, L) {
  const tider = tiderFor(r, L.samtaleTider);
  const tid = tider.find((t) => t.min);
  const svar = L.samtaleSvar.find((s) => s.samtale_id === r.id);
  const ledige = tider.filter((t) => t.ledig).length;
  let html = info(r, L);
  if (tid) {
    html += `<section class="okt"><p class="okt-type">Din tid</p><p class="okt-tid">${esc(tidTekst(tid))}</p><p>${esc(dagInfo(tid.starts_at).lang + sted(r))}</p>
      ${r.apen ? `<p class="meta">Vil du bytte, trykker du på en annen ledig tid under.</p><button type="button" class="knapp sekundar" data-handling="avbestill-samtale" data-samtale="${esc(r.id)}">Gi fra meg tiden</button>` : '<p class="meta">Må du endre noe, send en melding til treneren.</p>'}</section>`;
  } else if (svar) {
    html += `<section class="tavle"><h2 class="tavle-etikett">Ditt svar</h2><p><b>${esc(SAMTALE_VALG[svar.valg] || svar.valg)}</b></p>${svar.merknad ? `<p>${esc(svar.merknad)}</p>` : ''}
      <p class="meta">Treneren tar kontakt for å avtale.${r.apen && ledige ? ' Vil du heller ha en av tidene, velger du en ledig tid under.' : ''}</p></section>`;
  }
  if (!r.apen) return html + (!tid && !svar ? '<section class="tavle"><p><b>Påmeldingen åpner snart</b></p><p class="meta">Du får beskjed når du kan booke.</p></section>' : '');
  const har = tid ? tidTekst(tid) : '';
  html += `<section class="seksjon" aria-label="Velg tid"><div class="seksjon-hode"><h2 class="h3">Velg tid</h2><span class="meta">${ledige ? `${ledige} av ${tider.length} ledige` : 'Alle er tatt'}</span></div>
    <div class="liste">${medPauser(tider).map((t) => {
      const kl = `<span class="tid">${esc(tidTekst(t))}</span>`;
      if (t.pause) return `<div class="rad samtale-tid pause">${kl}<span class="rad-under">Pause</span></div>`;
      if (t.min) return `<div class="rad samtale-tid">${kl}<span class="rad-tittel">Din tid</span><span class="merke ok">Booket</span></div>`;
      if (!t.ledig) return `<div class="rad samtale-tid">${kl}<span class="rad-under">Opptatt</span></div>`;
      return `<button type="button" class="rad samtale-tid ledig" data-handling="book-samtale" data-id="${esc(t.id)}" data-tid="${esc(tidTekst(t))}"${har ? ` data-har="${esc(har)}"` : ''}>${kl}<span class="rad-under">Ledig</span><span class="merke noytral">Book</span></button>`;
    }).join('')}</div>${ledige ? '<p class="meta">Først til mølla.</p>' : ''}</section>`;
  const skjema = `<form class="skjema" data-skjema="samtale-annen" novalidate><input type="hidden" name="samtale" value="${esc(r.id)}">${har ? `<input type="hidden" name="har" value="${esc(har)}">` : ''}
    <fieldset class="felt"><legend class="tavle-etikett">Hva passer best?</legend><div class="boks-rad">${Object.entries(SAMTALE_VALG).map(([k, n]) =>
      `<label class="valg-boks"><input type="radio" name="valg" value="${k}"${svar?.valg === k ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
    <div class="felt"><label for="sm-${esc(r.id)}">Når passer det? (valgfritt)</label><input id="sm-${esc(r.id)}" name="merknad" maxlength="300" autocomplete="off" value="${esc(svar?.merknad || '')}"></div>
    ${skjemaFeil}<button class="knapp sekundar" type="submit">Send svar</button></form>`;
  return html + (tid || svar ? `<details class="tavle"><summary class="knapp tekst">${tid ? 'Passer det ikke likevel?' : 'Endre svaret'}</summary>${skjema}</details>`
    : `<section class="tavle"><h2 class="tavle-etikett">Passer ikke?</h2><p class="meta">Si hva som passer, så avtaler treneren med deg.</p>${skjema}</section>`);
}

function forForelder(r, L) {
  const mine = tiderFor(r, L.samtaleTider).filter((t) => t.min);
  const svar = L.samtaleSvar.filter((s) => s.samtale_id === r.id);
  return info(r, L) + (mine.length
    ? `<section class="okt"><p class="okt-type">Tiden til barnet ditt</p>${mine.map((t) => `<p class="okt-tid">${esc(tidTekst(t))}</p><p>${esc(dagInfo(t.starts_at).lang + sted(r))}</p>`).join('')}</section>`
    : svar.length ? `<section class="tavle"><h2 class="tavle-etikett">Barnet ditt har svart</h2>${svar.map((s) => `<p><b>${esc(SAMTALE_VALG[s.valg] || s.valg)}</b>${s.merknad ? ': ' + esc(s.merknad) : ''}</p>`).join('')}<p class="meta">Treneren tar kontakt for å avtale.</p></section>`
      : `<section class="tavle"><p>${r.apen ? 'Barnet ditt har ikke booket tid ennå. Spillerne booker selv i appen.' : 'Påmeldingen er ikke åpnet ennå.'}</p></section>`);
}

function forTrener(r, L) {
  const n = tall(r, L);
  const navn = (id) => n.aktive.find((s) => s.id === id)?.full_name || L.trener.spillere.find((s) => s.id === id)?.full_name || 'Ukjent';
  const timeplan = [`Timeplan for samtalene ${dag(r, L).toLowerCase()}${r.location ? ', ' + r.location : ''}:`, '',
    ...medPauser(n.tider).map((x) => tidTekst(x) + '  ' + (x.pause ? 'Pause' : x.player_id ? navn(x.player_id).split(' ')[0] : 'Ledig')),
    '', 'Har du ikke fått tid, tar jeg kontakt for å avtale.'].join('\n');
  const kandidater = n.aktive.filter((s) => !n.medTid.has(s.id));
  const ledige = n.tider.filter((x) => !x.player_id);
  return `<section class="tavle"><div class="seksjon-hode"><h2 class="h3">${esc(r.title)}</h2>${r.apen ? '<span class="merke ok">Åpen</span>' : '<span class="merke noytral">Stengt</span>'}</div>
      <p class="meta">${esc(dag(r, L) + sted(r))}. ${r.apen ? 'Spillerne kan booke, bytte og svare nå.' : 'Spillerne ser «Påmeldingen åpner snart» til du åpner.'}</p>
      <button type="button" class="knapp ${r.apen ? 'sekundar' : 'primar'}" data-handling="samtale-apen" data-id="${esc(r.id)}" data-apen="${r.apen ? 'nei' : 'ja'}">${r.apen ? 'Steng påmeldingen' : 'Åpne påmeldingen'}</button></section>
    <div class="tall-rad"><div><b>${n.medTid.size}/${n.tider.length}</b><span>har booket</span></div><div><b>${n.svar.length}</b><span>annen løsning</span></div><div><b>${n.ikkeSvart.length}</b><span>ikke svart</span></div></div>
    <section class="seksjon"><h2 class="h3">Timeplan</h2><div class="liste">${medPauser(n.tider).map((x) => `<div class="rad samtale-tid"><span class="tid">${esc(tidTekst(x))}</span>`
      + (x.pause ? '<span class="rad-under">Pause</span></div>' : !x.player_id ? '<span class="rad-under">Ledig</span></div>'
        : `<span class="rad-tittel">${esc(navn(x.player_id))}</span><button type="button" class="knapp tekst" data-handling="samtale-frigjor" data-id="${esc(x.id)}">Frigjør</button></div>`)).join('')}</div></section>`
    + (kandidater.length && ledige.length ? `<section class="tavle"><h2 class="tavle-etikett">Sett inn en spiller</h2><p class="meta">For eksempel en som har ringt deg. Virker også når påmeldingen er stengt.</p>
      <form class="skjema" data-skjema="samtale-sett-inn" novalidate>
        <div class="felt"><label for="sis-${esc(r.id)}">Spiller</label><select class="inndata" id="sis-${esc(r.id)}" name="spiller"><option value="">Velg spiller</option>${kandidater.map((s) => `<option value="${esc(s.id)}">${esc(s.full_name)}${n.medSvar.has(s.id) ? ' (annen løsning)' : ''}</option>`).join('')}</select></div>
        <div class="felt"><label for="sit-${esc(r.id)}">Tid</label><select class="inndata" id="sit-${esc(r.id)}" name="tid"><option value="">Velg tid</option>${ledige.map((x) => `<option value="${esc(x.id)}">${esc(tidTekst(x))}</option>`).join('')}</select></div>
        ${skjemaFeil}<button class="knapp sekundar" type="submit">Sett inn</button></form></section>` : '')
    + `<section class="seksjon"><h2 class="h3">Annen løsning</h2>${n.svar.length ? `<div class="liste">${n.svar.map((s) => `<div class="rad"><span class="rad-tekst"><span class="rad-tittel">${esc(navn(s.player_id))}</span>
        <span class="rad-under">${esc((SAMTALE_VALG[s.valg] || s.valg) + (s.merknad ? ': ' + s.merknad : ''))}</span></span>
        <button type="button" class="knapp tekst" data-handling="samtale-fjern-svar" data-samtale="${esc(r.id)}" data-spiller="${esc(s.player_id)}">Fjern</button></div>`).join('')}</div>` : '<p class="meta">Ingen har valgt annen løsning.</p>'}</section>
    <section class="seksjon"><h2 class="h3">Ikke svart</h2>${n.ikkeSvart.length ? `<p class="brod-2">${esc(n.ikkeSvart.map((s) => s.full_name).join(', '))}</p>` : '<p class="meta">Alle har svart.</p>'}</section>
    <section class="tavle"><div class="felt"><label for="st-${esc(r.id)}">Timeplan til meldingen til laget</label><textarea class="inndata" id="st-${esc(r.id)}" readonly rows="8">${esc(timeplan)}</textarea></div>
      <button type="button" class="knapp sekundar" data-handling="kopier" data-kilde="st-${esc(r.id)}">Kopier timeplanen</button></section>`;
}
