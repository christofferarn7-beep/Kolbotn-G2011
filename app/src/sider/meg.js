// Meg (C). Spiller: belastning per økt, mine økter (logg/endre), høyde med graf, samtykke-lås.
// Forelder: gi eller trekk samtykke for barnet. Trener: lenke til trenerverktøyene (meg/trener).
// Alle: slik bruker du appen, bytt passord, innstillinger, logg ut. Data og regler som i 2.0 (#/meg).
import lag from 'virtual:lag';
import { data, erDemo } from '../data/index.js';
import { esc, initialer } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp, rad } from './felles.js';
import { beskjedHtml, settBeskjed, kobleSkjema, kobleHandling, skjemaFeil, harSamtykke, SAMTYKKE_SELV, harModul } from './lag-felles.js';
import * as trener from './trener.js';
import { mindreValgt, settMindreBevegelse } from '../bevegelse.js';
import { stemmePa, settStemme } from '../plass/stemme.js';
import {
  md, dagInfo, kanLogges, sluttTid, LOGG_TYPER, SMERTE_NAVN, DAG_MS, ROLLE_NAVN, POSISJON_NAVN, cm, medFortegn, datoUtenAar, datoTekst,
  dagerSiden, idagStr, osloDatoStr, tallFraTekst, DATO_RE, sjekkPassord, periodeFor, periodeNavn, snitt, desimal, stor
} from '../lag/hjelp.js';
import { malSeksjon, kobleKommentarer } from './mal.js';
import { periodeStriper, periodeStripeHtml } from './periode.js';

const SAMTYKKE_VERSJON = '2026-11';

const bryter = (id, tittel, under, pa) => `<div class="rad"><span class="rad-tekst"><span class="rad-tittel" id="${id}">${tittel}</span><span class="rad-under">${under}</span></span>
  <button type="button" class="bryter" role="switch" aria-checked="${pa}" aria-labelledby="${id}" data-bryter="${id}"></button></div>`;

export async function vis(ctx, sti) {
  if (sti[0] === 'trener') return trener.vis(ctx);
  const { meg, L } = ctx;
  const s = meg.spiller;
  const rolle = meg.rolle;

  const profil = `<section class="profil" aria-label="Profil"><div class="mini-kort" aria-hidden="true">${esc(initialer(meg.navn || s?.navn || ''))}${meg.rolle === 'spiller' && s?.nr != null ? `<span class="kort-nr-merke">${esc(s.nr)}</span>` : ''}</div>
      <div class="rad-tekst"><span class="profil-navn">${esc(meg.navn || s?.navn || '')}</span>
      <span class="rad-under">${esc([rolle === 'spiller' ? (POSISJON_NAVN[s?.posisjon] || s?.posisjon || '') : ROLLE_NAVN[rolle], meg.brukernavn].filter(Boolean).join(' · '))}</span></div></section>`;

  let html = topp('Meg', lag.navn) + beskjedHtml() + profil;
  // Samme rekkefølge som 2.0: perioden så langt, belastning, mine mål, mine økter, høyde.
  if (rolle === 'spiller') html += harSamtykke(L, s?.id)
    ? periodeHtml(L) + belastningHtml(L) + malSeksjon(L, L.mal || [], s?.id, false) + okterHtml(L) + (harModul('hoyde') ? hoydeHtml(L) : '')
      + (SAMTYKKE_SELV ? samtykkeHtml(L, { id: s?.id, full_name: meg.navn || s?.navn || '' }, true) : '')
    : SAMTYKKE_SELV
      ? samtykkeHtml(L, { id: s?.id, full_name: meg.navn || s?.navn || '' }, true)
      : '<section class="tavle"><h2 class="tavle-etikett">Logg og høyde</h2><p>Foresatte må gi samtykke før du kan logge økter og legge inn høyden.</p><p class="meta">Be dem logge inn med koden de har fått fra treneren, og godkjenne under «Meg».</p></section>';
  if (rolle === 'forelder') html += forelderHtml(L);
  if (rolle === 'trener') {
    html += `<nav class="liste" aria-label="Laget">${rad('#/meg/trener', 'las', 'Trenerverktøy', 'Koder, kontoer, samtykker og vekstsoner')}
      ${rad('#/utvikling', 'utvikling', 'Spillerne', 'Mål, logger, høyde og kalender per spiller')}
      ${harModul('samtaler') ? rad('#/kalender/samtale', 'kalender', 'Spillersamtaler', 'Åpne påmelding og se timeplanen') : ''}</nav>`;
  }

  html += hjelpHtml(rolle)
    + `<details class="tavle"><summary class="knapp tekst">${ikon('las', 'ikon-liten')}Bytt passord</summary>
      <form class="skjema" data-skjema="bytt-passord" novalidate>
        ${meg.brukernavn ? `<p class="meta">Brukernavn: ${esc(meg.brukernavn)}</p>` : ''}
        <div class="felt"><label for="bpw">Nytt passord</label><input id="bpw" name="passord" type="password" autocomplete="new-password" required><span class="hjelp">Minst 8 tegn.</span></div>
        <div class="felt"><label for="bpw2">Gjenta passord</label><input id="bpw2" name="passord2" type="password" autocomplete="new-password" required></div>
        ${skjemaFeil}<button class="knapp sekundar" type="submit">Lagre passord</button></form></details>`
    + `<section class="seksjon" aria-labelledby="innst"><h2 class="h3" id="innst">Innstillinger</h2><div class="liste">
        ${bryter('b-stemme', 'Stemme i demoene', 'Treneren forklarer øvelsen · Stemme: ElevenLabs', stemmePa())}
        ${bryter('b-bevegelse', 'Mindre bevegelse', 'Følger telefonen, kan slås på her', mindreValgt())}
        ${erDemo || ctx.som ? '' : '<button type="button" class="rad knapp-rad" data-logg-ut><span class="rad-tekst"><span class="rad-tittel">Logg ut</span></span></button>'}
      </div></section>`
    + (erDemo && !ctx.som ? `<section class="demo-bar" aria-labelledby="demo-tittel"><h2 class="tavle-etikett" id="demo-tittel">Demo: vis appen som</h2>
      <div class="segment" role="group" aria-label="Rolle">${['spiller', 'forelder', 'trener'].map((r) =>
        `<button type="button" data-rolle="${r}" aria-pressed="${rolle === r}">${r[0].toUpperCase() + r.slice(1)}</button>`).join('')}</div>
      <button type="button" class="knapp tekst" data-nullstill>Nullstill demoen</button>
      <p class="meta">Oppdiktede data, lagres bare på denne enheten.</p></section>` : '');

  return {
    html,
    koble: (rot) => {
      kobleKommentarer(rot, ctx);
      rot.addEventListener('click', (e) => {
        const b = e.target.closest('[data-bryter]');
        if (b) {
          const pa = b.getAttribute('aria-checked') !== 'true';
          b.setAttribute('aria-checked', String(pa));
          if (b.dataset.bryter === 'b-stemme') settStemme(pa); else settMindreBevegelse(pa);
          return;
        }
        if (e.target.closest('[data-logg-ut]')) { ctx.loggUt(); return; }
        const r = e.target.closest('[data-rolle]');
        if (r) { data.settDemoRolle(r.dataset.rolle); ctx.oppfrisk(); return; }
        if (e.target.closest('[data-nullstill]')) { data.nullstillDemo(); localStorage.removeItem('lagappen-' + lag.id + '-sett-runde'); ctx.oppfrisk(); }
      });
      kobleSkjema(rot, 'bytt-passord', async (d, f) => {
        if (erDemo) throw new Error('Du kan ikke bytte passord i demoen.');
        sjekkPassord(d.passord, d.passord2);
        await data.byttPassord(d.passord);
        f.reset();
        settBeskjed('Passordet er byttet.');
        ctx.oppfrisk();
      });
      kobleSkjema(rot, 'hoyde', async (d) => {
        const v = tallFraTekst(d.cm);
        if (!Number.isFinite(v) || v < 120 || v > 230) throw new Error('Skriv høyden i cm, for eksempel 176,5.');
        const dato = String(d.dato || '');
        if (!DATO_RE.test(dato)) throw new Error('Velg dato.');
        if (dato > idagStr()) throw new Error('Datoen kan ikke være fram i tid.');
        await data.lagreHoyde(s.id, dato, Math.round(v * 10) / 10);
        settBeskjed('Høyden er lagret.');
        ctx.oppfrisk();
      });
      kobleHandling(rot, 'slett-hoyde', async (d) => { await data.slettHoyde(d.id); settBeskjed('Målingen er slettet.'); ctx.oppfrisk(); }, 'Slette målingen?');
      kobleHandling(rot, 'samtykke-gi', async (d) => {
        const finnes = L.samtykker.some((c) => c.player_id === d.spiller && c.version === SAMTYKKE_VERSJON);
        await data.giSamtykke(d.spiller, meg.id, SAMTYKKE_VERSJON, finnes);
        settBeskjed('Takk! Samtykket er gitt.');
        ctx.oppfrisk();
      });
      kobleHandling(rot, 'samtykke-trekk', async (d) => {
        await data.trekkSamtykke(d.spiller, meg.id);
        settBeskjed('Samtykket er trukket.');
        ctx.oppfrisk();
      }, SAMTYKKE_SELV && rolle === 'spiller' ? 'Trekke samtykket? Da kan du ikke logge økter eller legge inn høyde før du gir det på nytt.' : 'Trekke samtykket? Da kan ikke barnet logge økter eller legge inn høyde før det er gitt på nytt.');
    }
  };
}

// ---------- Spiller ----------
// ---------- Perioden så langt (som 2.0): en setning med egne tall og én stripe per økt ----------
function periodeHtml(L) {
  const p = periodeFor(L.perioder, idagStr());
  if (!p || p.start_date > idagStr()) return '';
  const striper = periodeStripeHtml(L, p, true);
  if (!striper) return '';
  const { logger } = periodeStriper(L, p, true);
  const minutter = logger.reduce((sum, l) => sum + (l.minutes || 0), 0);
  const smerter = logger.filter((l) => l.pain !== 'nei').length;
  const deler = [];
  if (logger.length) deler.push('snitt belastning ' + desimal(snitt(logger.map((l) => l.rpe))));
  if (minutter) deler.push(minutter + ' minutter');
  if (logger.length) deler.push(smerter ? 'smerter etter ' + smerter + (smerter === 1 ? ' økt' : ' økter') : 'ingen smerter');
  return `<section class="tavle periode-kort" aria-labelledby="periode"><h2 class="h2" id="periode">${esc(periodeNavn(p).kort + ' så langt')}</h2>
    ${striper}${deler.length ? `<p class="meta">${esc(stor(deler.join(' · ')))}</p>` : ''}</section>`;
}

function belastningHtml(L) {
  const rader = (L.logger || []).map((l) => ({ l, h: L.hendelser.find((x) => x.id === l.event_id) })).filter((x) => x.h)
    .sort((a, b) => new Date(a.h.starts_at) - new Date(b.h.starts_at)).slice(-8);
  if (rader.length < 2) return '<section class="tavle"><h2 class="tavle-etikett">Belastning per økt</h2><p class="meta">Etter to loggede økter ser du belastningen din her, økt for økt.</p></section>';
  const B = 320, topp = 22, bunn = 136, v = 6, h = 300;
  const steg = (h - v) / rader.length;
  const bredde = Math.min(26, steg * 0.56);
  const y = (x) => bunn - (x / 10) * (bunn - topp);
  const svg = `<svg class="graf" viewBox="0 0 ${B} 176" role="img" aria-label="${esc('Belastning per økt: ' + rader.map((r) => dagInfo(r.h.starts_at).kort + ' ' + dagInfo(r.h.starts_at).dato + ' ' + r.l.rpe).join(', '))}">
    <line class="rutenett" x1="${v}" x2="${h}" y1="${y(5)}" y2="${y(5)}"/><line class="rutenett" x1="${v}" x2="${h}" y1="${y(10)}" y2="${y(10)}"/>
    <text x="${h + 6}" y="${y(10) + 4}">10</text><text x="${h + 6}" y="${y(5) + 4}">5</text><line class="akse" x1="${v}" x2="${h}" y1="${bunn}" y2="${bunn}"/>
    ${rader.map((r, i) => {
      const d = dagInfo(r.h.starts_at);
      const x = v + steg * i + steg / 2;
      const hh = Math.max(4, bunn - y(r.l.rpe));
      return `<rect class="soyle rpe-${Math.min(10, Math.max(1, Math.round(r.l.rpe)))}" x="${(x - bredde / 2).toFixed(1)}" y="${(bunn - hh).toFixed(1)}" width="${bredde.toFixed(1)}" height="${hh.toFixed(1)}" rx="5"/>
        <text class="verdi" x="${x.toFixed(1)}" y="${(bunn - hh - 7).toFixed(1)}" text-anchor="middle">${r.l.rpe}</text>
        <text x="${x.toFixed(1)}" y="${bunn + 17}" text-anchor="middle">${esc(d.kort)}</text><text x="${x.toFixed(1)}" y="${bunn + 31}" text-anchor="middle">${esc(d.dato)}</text>`;
    }).join('')}</svg>`;
  return `<section class="tavle"><h2 class="tavle-etikett">Belastning per økt</h2>${svg}<p class="meta">Hvor hard økta var for deg, fra 1 (veldig lett) til 10 (maks). Trenerne bruker det til å justere mengden.</p></section>`;
}

function okterHtml(L) {
  const naa = Date.now();
  const okter = L.hendelser.filter((h) => LOGG_TYPER.includes(h.kind) && h.status !== 'avlyst' && new Date(h.starts_at).getTime() <= naa && sluttTid(h).getTime() >= naa - 28 * DAG_MS)
    .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at)).slice(0, 10);
  if (!okter.length) return '<section class="seksjon"><h2 class="h3">Mine økter</h2><p class="tomt-tekst">Etter hver økt logger du belastning og tre ting som var bra her.</p></section>';
  return `<section class="seksjon" aria-labelledby="okter"><h2 class="h3" id="okter">Mine økter</h2><div class="liste">${okter.map((h) => {
    const d = dagInfo(h.starts_at);
    const l = (L.logger || []).find((x) => x.event_id === h.id);
    const under = l ? l.minutes + ' min' + (l.pain !== 'nei' ? ' · ' + SMERTE_NAVN[l.pain].toLowerCase() + ' smerter' : '') : kanLogges(h) ? 'Ikke logget ennå' : 'Ikke logget, fristen er ute';
    return `<div class="rad"><span class="dag-merke"><b>${esc(d.kort)}</b>${esc(d.dato)}</span><span class="rad-tekst"><span class="rad-tittel">${esc(h.title)}</span><span class="rad-under">${esc(under)}</span></span>
      ${l ? `<span class="rpe-tall" aria-label="Belastning ${l.rpe} av 10">${l.rpe}</span>` : ''}
      ${kanLogges(h) ? `<a class="knapp tekst" href="#/i-dag/logg?okt=${esc(encodeURIComponent(h.id))}">${l ? 'Endre' : 'Logg'}</a>` : ''}</div>`;
  }).join('')}</div></section>`;
}

function hoydeGraf(hoyder) {
  const verdier = hoyder.map((x) => Number(x.height_cm));
  const min = Math.min(...verdier) - 0.5, maks = Math.max(...verdier) + 0.5;
  const v = 40, h = 280, topp = 16, bunn = 110;
  const x = (i) => v + (hoyder.length === 1 ? 0 : (i / (hoyder.length - 1)) * (h - v));
  const y = (c) => bunn - ((c - min) / (maks - min || 1)) * (bunn - topp);
  const punkter = hoyder.map((m, i) => `${x(i).toFixed(1)},${y(m.height_cm).toFixed(1)}`).join(' ');
  return `<svg class="graf" viewBox="0 0 320 140" role="img" aria-label="${esc('Høyde: ' + hoyder.map((m) => datoUtenAar(m.measured_on) + ' ' + cm(m.height_cm) + ' cm').join(', '))}">
    <line class="akse" x1="${v}" x2="${h}" y1="${bunn}" y2="${bunn}"/><polyline class="linje" points="${punkter}"/>
    ${hoyder.map((m, i) => `<circle class="punkt" cx="${x(i).toFixed(1)}" cy="${y(m.height_cm).toFixed(1)}" r="4"/><text x="${x(i).toFixed(1)}" y="${bunn + 20}" text-anchor="middle">${esc(datoUtenAar(m.measured_on))}</text>`).join('')}</svg>`;
}

function hoydeHtml(L) {
  // Nyeste først uansett hvilken rekkefølge dataene kommer i (grafen tegnes eldst til venstre).
  const H = [...(L.hoyder || [])].sort((a, b) => String(b.measured_on).localeCompare(String(a.measured_on)));
  const [siste, forrige] = H;
  let html = `<section class="tavle" aria-labelledby="hoyde"><div class="seksjon-hode"><h2 class="tavle-etikett" id="hoyde">Høyde</h2>${siste && dagerSiden(siste.measured_on) < 30 ? '' : '<span class="merke varsel">Tid for måling</span>'}</div>`;
  if (siste) {
    html += `<p class="stort-tall">${esc(cm(siste.height_cm))}<small> cm</small></p>${forrige ? `<p class="meta">${esc(medFortegn(siste.height_cm - forrige.height_cm))} cm siden ${esc(datoUtenAar(forrige.measured_on))}</p>` : ''}
      <p class="meta">Målt ${esc(datoTekst(siste.measured_on))}</p>${H.length >= 2 ? hoydeGraf(H.slice(0, 8).reverse()) : ''}`;
  }
  html += `<p class="meta">Mål stående høyde hjemme én gang i måneden, uten sko, med samme utstyr og omtrent samme tid på dagen.</p>
    <form class="skjema" data-skjema="hoyde" novalidate><div class="to-kol">
      <div class="felt"><label for="hcm">Høyde i cm</label><input id="hcm" name="cm" inputmode="decimal" placeholder="f.eks. 176,5" autocomplete="off" required></div>
      <div class="felt"><label for="hdato">Dato</label><input id="hdato" name="dato" type="date" value="${esc(idagStr())}" max="${esc(idagStr())}" required></div></div>
      ${skjemaFeil}<button class="knapp primar" type="submit">${ikon('hoyde', 'ikon-liten')}Lagre høyde</button></form></section>`;
  if (H.length) {
    html += `<details class="tavle"><summary class="knapp tekst">Tidligere målinger (${H.length})</summary><div class="liste">${H.slice(0, 8).map((m, i) => {
      const n = H[i + 1];
      const kanSlette = Date.now() - new Date(m.created_at).getTime() < 7 * DAG_MS;
      return `<div class="rad"><span class="rad-tekst"><span class="rad-tittel">${esc(cm(m.height_cm))} cm</span><span class="rad-under">${esc(datoTekst(m.measured_on))}${n ? ' · ' + esc(medFortegn(m.height_cm - n.height_cm)) + ' cm' : ''}</span></span>
        ${kanSlette ? `<button type="button" class="knapp tekst" data-handling="slett-hoyde" data-id="${esc(m.id)}">Slett</button>` : ''}</div>`;
    }).join('')}</div></details>`;
  }
  return html;
}

// ---------- Forelder ----------
function forelderHtml(L) {
  if (!L.barn?.length) return '<section class="tavle"><p>Kontoen din er ikke koblet til en spiller ennå. Ta kontakt med treneren.</p></section>';
  return L.barn.map((b) => samtykkeHtml(L, b, false)).join('');
}

/** Samtykkeboksen. selv = spilleren samtykker for seg selv (oppsettfila "samtykke": "spiller"). */
function samtykkeHtml(L, b, selv) {
  const tekst = L.sider.samtykke ? md(L.sider.samtykke.body) : '<p>Samtykketeksten er ikke lagt inn ennå.</p>';
  {
    const gitt = (L.samtykker || []).find((c) => c.player_id === b.id && !c.withdrawn_at);
    return `<section class="tavle"><div class="seksjon-hode"><h2 class="tavle-etikett">${selv ? 'Ditt samtykke' : 'Samtykke for ' + esc(b.full_name.split(' ')[0])}</h2>
      ${gitt ? `<span class="merke ok">Gitt ${esc(datoUtenAar(osloDatoStr(new Date(gitt.accepted_at))))}</span>` : '<span class="merke varsel">Ikke gitt</span>'}</div>
      <p class="meta">${esc(b.full_name)}</p>
      <details><summary class="knapp tekst">Les hva samtykket gjelder</summary><div class="tekst-md">${tekst}</div></details>
      ${gitt ? `<button type="button" class="knapp sekundar" data-handling="samtykke-trekk" data-spiller="${esc(b.id)}">Trekk samtykket</button>`
        : `${selv ? '<p>Før du kan logge økter og legge inn høyden, må du samtykke til at laget lagrer det.</p>' : ''}<button type="button" class="knapp primar" data-handling="samtykke-gi" data-spiller="${esc(b.id)}">Jeg samtykker</button>`}</section>`;
  }
}

// ---------- Slik bruker du appen ----------
function hjelpHtml(rolle) {
  const punkter = {
    spiller: [
      ['I dag', 'Neste økt, logg økta etter trening, samtaler du kan booke, og det trenerne deler.'],
      ['Utvikling', 'Kortet ditt, prioriteringene og målene dine for perioden.'],
      ['Trening', 'Egentrening med 3D-demoer, treningsbanken, spillmodellen og utviklingsplanen.'],
      ['Kalender', 'Lagets kalender, og Min kalender der du legger inn skole, annen trening, måltider og søvn.'],
      ['Meg', 'Øktene du har logget, belastningen din og høyden din. Bare du og trenerne ser dette.']
    ],
    forelder: [
      ['I dag', 'Neste økt, samtaletiden til barnet ditt, og det trenerne deler med laget.'],
      ['Kalender', 'Treninger, kamper og periodene i årshjulet.'],
      ['Trening', 'Egentrening, treningsbanken, spillmodellen og utviklingsplanen.'],
      ['Meg', 'Her gir eller trekker du samtykke for barnet ditt.']
    ],
    trener: [
      ['I dag', 'Hvem som har logget siste økt, varsler, og «Del noe nytt» til feeden.'],
      ['Kalender', 'Ny økt, endre, avlyse, oppføringer for enkeltspillere og spillersamtaler.'],
      ['Utvikling', 'Lagsoversikten og hver spiller med mål, logger, høyde og kalender.'],
      ['Meg', 'Trenerverktøy: koder til nye kontoer og nytt passord, samtykker og vekstsoner.']
    ]
  }[rolle] || [];
  return `<details class="tavle"><summary class="knapp tekst">${ikon('bok', 'ikon-liten')}Slik bruker du appen</summary>
    <dl class="forklaringsliste">${punkter.map(([n, t]) => `<dt>${esc(n)}</dt><dd>${esc(t)}</dd>`).join('')}
    <dt>Stemme</dt><dd>Stemme: ElevenLabs. Den brukes når treneren forklarer øvelsene i 3D-demoene.</dd>
    <dt>Tips</dt><dd>Legg siden til på Hjem-skjermen, så funker den som en app. På iPhone: Del-knappen i Safari, deretter «Legg til på Hjem-skjerm».</dd></dl></details>`;
}
