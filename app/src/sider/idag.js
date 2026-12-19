// I dag (C): det viktigste først. Erstatter 2.0s Hjem og Denne uka.
// Som 2.0s Hjem: lagstripe og hilsen øverst, så neste økt som den ene store blokken.
// Spiller: neste økt, logg økta, høydepåminnelse, samtale, ukens fokus, resten av uka, feeden.
// Forelder: neste økt, samtale, feeden. Trener: neste økt, hvem har logget, varsler, feeden med «Del noe nytt».
// Undersider: i-dag/logg?okt= (spiller logger), i-dag/okt?id= (treneren ser loggene fra én økt).
import { data } from '../data/index.js';
import lag from 'virtual:lag';
import { esc, fil, langDato } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp, rad } from './felles.js';
import {
  beskjedHtml, settBeskjed, kobleSkjema, kobleHandling, skjemaFeil, harSamtykke, MANGLER_SAMTYKKE, harModul, nesteOkt, hendelseRad, oktTavle, kobleNedtelling,
  feedKort, monterFeed, param
} from './lag-felles.js';
import { samtaleKort } from './samtale.js';
import {
  dagInfo, tidTekst, kanLogges, minutterFor, sluttTid, mandagFor, dagerSiden, datoUtenAar, periodeFor, periodeNavn,
  idagStr, SMERTE_NAVN, BRA_EKSEMPEL, tekstFelt, heltall, DAG_MS
} from '../lag/hjelp.js';

const loggFor = (L, eventId) => (L.logger || []).find((l) => l.event_id === eventId) || null;
const loggbare = (L) => L.hendelser.filter(kanLogges).sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at));

export async function vis(ctx, sti) {
  if (sti[0] === 'logg') return visLogg(ctx);
  if (sti[0] === 'okt') return visOkt(ctx);
  const { meg, L } = ctx;
  const rolle = meg.rolle;
  const trener = rolle === 'trener';
  const spiller = rolle === 'spiller';
  const samtykke = spiller && harSamtykke(L, meg.spiller?.id);
  const p = periodeFor(L.perioder, idagStr());
  const meta = langDato(new Date()) + (p && p.start_date <= idagStr() ? ' · ' + periodeNavn(p).kort + ' ' + periodeNavn(p).navn : '');
  const neste = nesteOkt(L);
  const naa = new Date();

  // Toppen: lagets logo og navn, så en personlig hilsen (fornavn) med dato og periode under.
  const fornavn = String(meg.navn || '').trim().split(/\s+/)[0];
  let html = `<header class="topp-idag"><div class="lagstripe"><img src="${esc(fil(lag.logo))}" alt="${esc(lag.logoAlt)}">
      <div><b>${esc(lag.navn.replace(lag.kortnavn, '').trim() || lag.navn)}</b><span>${esc(lag.kortnavn)}</span></div></div>
    <h1 class="hilsen">${esc(fornavn ? 'Hei, ' + fornavn : 'I dag')}</h1><p class="meta">${esc(meta)}</p></header>`
    + beskjedHtml() + oktTavle(neste);

  if (spiller && samtykke) {
    const ulogget = loggbare(L).filter((h) => !loggFor(L, h.id));
    if (ulogget.length) {
      const h = ulogget[0];
      html += `<section class="logg" aria-labelledby="logg">
        <div class="logg-hode"><span class="rad-ikon">${ikon('klokke')}</span><div class="rad-tekst">
          <h2 class="rad-tittel" id="logg">Hvordan var økta ${esc(dagInfo(h.starts_at).lang.toLowerCase())}?</h2>
          <span class="rad-under">Belastning, minutter, smerter og bra/bedre. Tar ett minutt.</span></div></div>
        <a class="knapp primar hel" href="#/i-dag/logg?okt=${esc(encodeURIComponent(h.id))}">Logg økta</a>
        ${ulogget.length > 1 ? `<p class="meta">Du har ${ulogget.length - 1} ${ulogget.length === 2 ? 'økt' : 'økter'} til som ikke er logget. Se Meg.</p>` : ''}</section>`;
    }
    const siste = (L.hoyder || [])[0];
    if (harModul('hoyde') && (!siste || dagerSiden(siste.measured_on) >= 30)) {
      html += `<nav class="liste" aria-label="Påminnelse">${rad('#/meg', 'hoyde', 'Tid for å måle høyden', siste ? 'Siste måling var ' + datoUtenAar(siste.measured_on) + '.' : 'Du har ikke lagt inn høyden ennå.')}</nav>`;
    }
  }

  if (trener && L.trener) html += lagstatus(L);
  if (harModul('samtaler')) html += samtaleKort(L, rolle);

  if (spiller) {
    const d = await data.hentIDag();
    if (d.ukefokus) {
      html += `<section class="fokus-blokk" aria-labelledby="ukefokus"><div class="seksjon-hode"><h2 class="h3" id="ukefokus">Ukens fokus</h2><span class="kode liten">${esc(d.ukefokus.kode)}</span></div>
        <p>${esc(d.ukefokus.tekst)}</p><a class="meta lenke-trykk" href="#/trening">${esc(d.ukefokus.lenke)}</a></section>`;
    }
  }

  const mandag = mandagFor(naa).getTime();
  const resten = L.hendelser.filter((h) => h !== neste && sluttTid(h) >= naa && mandagFor(new Date(h.starts_at)).getTime() === mandag);
  if (resten.length) {
    html += `<section class="seksjon" aria-labelledby="uka"><h2 class="h3" id="uka">Resten av uka</h2><div class="liste">${resten.map((h) => hendelseRad(h, trener)).join('')}</div></section>`;
  }
  const kamp = L.hendelser.find((h) => (h.kind === 'kamp' || h.kind === 'cup') && h.status !== 'avlyst' && sluttTid(h) >= naa);
  if (kamp && kamp !== neste && !resten.includes(kamp)) {
    html += `<section class="seksjon" aria-labelledby="kamp"><h2 class="h3" id="kamp">Neste kamp</h2><div class="liste">${hendelseRad(kamp, trener)}</div></section>`;
  }

  html += `<section class="seksjon" aria-labelledby="feed"><h2 class="h3" id="feed">Fra trenerne</h2>`
    + (trener ? delSkjema(L.inspirasjon.length) : '')
    + (L.inspirasjon.length ? `<div class="feed">${L.inspirasjon.map((i) => feedKort(i, trener)).join('')}</div>`
      : '<p class="tomt-tekst">Her kommer videoer, innlegg og artikler trenerne deler med laget.</p>')
    + '</section>';

  return {
    html,
    koble: (rot) => {
      const ryddFeed = monterFeed(rot, ctx.oppfrisk);
      const ryddNedtelling = kobleNedtelling(rot);
      kobleSkjema(rot, 'inspirasjon', async (d) => {
        const url = tekstFelt(d.url);
        if (!url || !/^https?:\/\/\S+$/i.test(url)) throw new Error('Lim inn en lenke som starter med https://');
        if (url.length > 500) throw new Error('Lenken er for lang.');
        const tittel = tekstFelt(d.tittel);
        if (!tittel || tittel.length < 2) throw new Error('Skriv en kort tittel.');
        await data.delInspirasjon({ url, title: tittel, note: tekstFelt(d.notat) });
        settBeskjed('Delt med laget.');
        ctx.oppfrisk();
      });
      return () => { ryddNedtelling(); if (typeof ryddFeed === 'function') ryddFeed(); };
    }
  };
}

function delSkjema(harInnlegg) {
  return `<details class="tavle"${harInnlegg ? '' : ' open'}><summary class="knapp tekst">${ikon('pluss', 'ikon-liten')}Del noe nytt</summary>
    <form class="skjema" data-skjema="inspirasjon" novalidate>
      <div class="felt"><label for="iurl">Lenke</label><input id="iurl" name="url" type="url" inputmode="url" autocomplete="off" placeholder="https://"></div>
      <div class="felt"><label for="ititt">Tittel</label><input id="ititt" name="tittel" maxlength="140" autocomplete="off" placeholder="F.eks. Scanning før mottak"></div>
      <div class="felt"><label for="inotat">Hvorfor er dette verdt å se?</label><textarea id="inotat" name="notat" maxlength="500" rows="3"></textarea></div>
      ${skjemaFeil}<button class="knapp primar" type="submit">Del med laget</button></form></details>`;
}

/** Trener: siste økt som kan logges, hvor mange som har logget, og varsler (smerter siste uke, vekstsoner). */
function lagstatus(L) {
  const t = L.trener;
  const aktive = t.spillere.filter((s) => s.active);
  const h = loggbare(L)[0];
  const logget = h ? new Set(t.logger.filter((l) => l.event_id === h.id).map((l) => l.player_id)).size : 0;
  const uke = Date.now() - 7 * DAG_MS;
  const smerter = new Set(t.logger.filter((l) => l.pain !== 'nei' && new Date(l.created_at).getTime() >= uke).map((l) => l.player_id)).size;
  const vekst = harModul('hoyde') ? t.soner.filter((s) => s.sone === 'rød' || s.sone === 'gul').length : 0;
  const varsler = [smerter ? `${smerter} ${smerter === 1 ? 'spiller har' : 'spillere har'} meldt smerter siste uke` : '',
    vekst ? `${vekst} i gul eller rød vekstsone` : ''].filter(Boolean);
  return `<section class="logg" aria-labelledby="lagstatus"><div class="logg-hode"><span class="rad-ikon">${ikon('sjekk')}</span><div class="rad-tekst">
    <h2 class="rad-tittel" id="lagstatus">${h ? `${logget} av ${aktive.length} har logget ${esc(dagInfo(h.starts_at).lang.toLowerCase())}` : 'Ingen økt å logge nå'}</h2>
    ${varsler.map((v) => `<span class="rad-under"><span class="merke varsel">Varsel</span> ${esc(v)}</span>`).join('')}</div></div>
    ${h ? `<a class="knapp sekundar" href="#/i-dag/okt?id=${esc(encodeURIComponent(h.id))}">Se loggene</a>` : ''}
    ${vekst ? '<a class="knapp tekst" href="#/meg/trener">Vekstsoner</a>' : ''}</section>`;
}

// ---------- Logg økta (spiller, som #/logg i 2.0) ----------
function visLogg(ctx) {
  const { L, meg } = ctx;
  const tilbake = { tilbake: 'i-dag', tilbakeNavn: 'I dag' };
  if (meg.rolle !== 'spiller') return { html: topp('Logg økta', '', tilbake) + '<p class="brod-2">Bare spilleren logger økta.</p>' };
  if (!harSamtykke(L, meg.spiller?.id)) return { html: topp('Logg økta', '', tilbake) + `<section class="tavle"><p>${MANGLER_SAMTYKKE}</p></section>` };
  const h = L.hendelser.find((x) => x.id === param('okt'));
  if (!h || !kanLogges(h)) return { html: topp('Logg økta', '', tilbake) + '<section class="tavle"><p>Denne økta kan ikke logges lenger. Du kan logge i sju dager etter økta.</p></section>' };
  const l = loggFor(L, h.id);
  const v = (n) => esc(l?.[n] ?? '');
  const html = topp('Logg økta', dagInfo(h.starts_at).lang + ' · ' + tidTekst(h), tilbake)
    + `<form class="skjema tavle" data-skjema="logg" novalidate>
      <fieldset class="felt"><legend class="tavle-etikett">Hvor hard var økta? (1 = veldig lett, 10 = maks)</legend>
        <div class="rpe-valg">${Array.from({ length: 10 }, (_, i) => `<label class="rpe"><input type="radio" name="rpe" value="${i + 1}"${l?.rpe === i + 1 ? ' checked' : ''}><span>${i + 1}</span></label>`).join('')}</div></fieldset>
      <div class="felt"><label for="lmin">Minutter du var med</label><input id="lmin" name="minutter" inputmode="numeric" value="${l ? v('minutes') : minutterFor(h)}" required></div>
      <fieldset class="felt"><legend class="tavle-etikett">Smerter?</legend><div class="boks-rad">
        ${Object.entries(SMERTE_NAVN).map(([k, n]) => `<label class="valg-boks"><input type="radio" name="smerte" value="${k}"${(l?.pain || 'nei') === k ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
      <div class="felt"><label for="lhvor">Hvor? (hvis smerter)</label><input id="lhvor" name="hvor" maxlength="200" value="${v('pain_where')}" autocomplete="off"></div>
      ${[1, 2, 3].map((n) => `<div class="felt"><label for="lbra${n}">Bra ${n}</label><input id="lbra${n}" name="bra${n}" maxlength="200" value="${v('good_' + n)}" placeholder="${esc(BRA_EKSEMPEL[n - 1])}" autocomplete="off"></div>`).join('')}
      <div class="felt"><label for="lbedre">Én ting å bli bedre på</label><input id="lbedre" name="bedre" maxlength="200" value="${v('improve')}" autocomplete="off"></div>
      ${skjemaFeil}<button class="knapp primar hel" type="submit">${l ? 'Lagre endringene' : 'Logg økta'}</button>
      ${l ? `<button type="button" class="knapp tekst" data-handling="slett-logg" data-id="${esc(l.id)}">Slett loggen</button>` : ''}</form>`;
  return {
    html,
    koble: (rot) => {
      kobleSkjema(rot, 'logg', async (d) => {
        const rpe = Number(d.rpe);
        if (!(rpe >= 1 && rpe <= 10)) throw new Error('Velg hvor hard økta var, fra 1 til 10.');
        const minutter = heltall(d.minutter);
        if (!(minutter >= 1 && minutter <= 240)) throw new Error('Skriv hvor mange minutter du var med, for eksempel 75.');
        const bra = [d.bra1, d.bra2, d.bra3].map(tekstFelt);
        if (bra.some((s) => !s || s.length < 2)) throw new Error('Skriv tre ting som var bra.');
        const bedre = tekstFelt(d.bedre);
        if (!bedre || bedre.length < 2) throw new Error('Skriv én ting du vil bli bedre på.');
        const smerte = SMERTE_NAVN[d.smerte] ? d.smerte : 'nei';
        await data.lagreLogg({ player_id: meg.spiller.id, event_id: h.id, rpe, minutes: minutter, pain: smerte,
          pain_where: smerte === 'nei' ? null : tekstFelt(d.hvor), good_1: bra[0], good_2: bra[1], good_3: bra[2], improve: bedre });
        settBeskjed(smerte === 'mye' ? 'Takk! Økta er logget. Si fra til treneren om smertene.' : 'Takk! Økta er logget.');
        ctx.gaTil('i-dag');
      });
      kobleHandling(rot, 'slett-logg', async (d) => { await data.slettLogg(d.id); settBeskjed('Loggen er slettet.'); ctx.gaTil('meg'); }, 'Slette loggen fra denne økta?');
    }
  };
}

// ---------- Logg fra økta (trener, som #/okt i 2.0) ----------
function visOkt(ctx) {
  const { L } = ctx;
  const tilbake = { tilbake: 'i-dag', tilbakeNavn: 'I dag' };
  if (ctx.meg.rolle !== 'trener' || !L.trener) return { html: topp('Logg fra økta', '', tilbake) + '<p class="brod-2">Bare for trenere.</p>' };
  const h = L.hendelser.find((x) => x.id === param('id'));
  if (!h) return { html: topp('Logg fra økta', '', tilbake) + '<p class="brod-2">Fant ikke økta.</p>' };
  const t = L.trener;
  const logger = t.logger.filter((l) => l.event_id === h.id);
  const navn = (pid) => t.spillere.find((s) => s.id === pid)?.full_name || 'Ukjent';
  const mangler = t.spillere.filter((s) => s.active && !logger.some((l) => l.player_id === s.id));
  const snitt = logger.length ? (logger.reduce((a, l) => a + l.rpe, 0) / logger.length).toFixed(1).replace('.', ',') : '–';
  const html = topp('Logg fra økta', dagInfo(h.starts_at).lang + ' · ' + h.title, tilbake)
    + `<section class="tavle"><p><b>${logger.length}</b> har logget. Snitt belastning <b>${snitt}</b> av 10.</p></section>`
    + (logger.length ? `<section class="seksjon" aria-labelledby="logger"><h2 class="h3" id="logger">Loggene</h2><div class="liste">${logger.map((l) => `<details class="hendelse-detaljer">
        <summary class="rad"><span class="rad-tekst"><a class="rad-tittel" href="#/utvikling/spiller/${esc(l.player_id)}">${esc(navn(l.player_id))}</a>
        <span class="rad-under">${l.minutes} min${l.pain !== 'nei' ? ' · ' + esc(SMERTE_NAVN[l.pain].toLowerCase()) + ' smerter' + (l.pain_where ? ' (' + esc(l.pain_where) + ')' : '') : ''}</span></span>
        <span class="rpe-tall" aria-label="Belastning ${l.rpe} av 10">${l.rpe}</span>${l.pain === 'mye' ? '<span class="merke varsel">Smerter</span>' : ''}</summary>
        <div class="detaljer"><p><b>Bra:</b> ${esc([l.good_1, l.good_2, l.good_3].filter(Boolean).join(' · '))}</p><p><b>Bedre:</b> ${esc(l.improve || '')}</p></div></details>`).join('')}</div></section>` : '')
    + (mangler.length ? `<section class="seksjon" aria-labelledby="mangler"><h2 class="h3" id="mangler">Ikke logget (${mangler.length})</h2>
        <p class="brod-2">${esc(mangler.map((s) => s.full_name).join(', '))}</p></section>` : '');
  return { html };
}
