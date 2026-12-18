// Kalender (B): lagets økter i årshjulet (2.0 #/kalender), Min kalender (2.0 #/kalender?vis=min) og spillersamtaler.
// Trener: ny/endre/avlys/slett økt (2.0 #/hendelse) og oppføringer for enkeltspillere (2.0 #/oppforing).
// Undersider: kalender/okt?id=, kalender/oppforing?id=, kalender/samtale.
import lag from 'virtual:lag';
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp } from './felles.js';
import { beskjedHtml, settBeskjed, kobleSkjema, kobleHandling, skjemaFeil, harSamtykke, MANGLER_SAMTYKKE, harModul, hendelseRad, param, ukeFra, ukeNav, ukeplan } from './lag-felles.js';
import * as samtale from './samtale.js';
import { periodeStripeHtml } from './periode.js';
import {
  idagStr, osloDatoStr, mandagFor, isoUke, ukeTekst, periodeFor, periodeNavn, periodeTekst, periodeMnd, HENDELSE_TYPE, HENDELSE_STATUS,
  STANDARD_TITTEL, NY_OKT, MAKS_UKER, DATO_RE, KAL_KATEGORI, UKEDAG_KORT, tekstFelt, tidVerdi, osloTidspunkt, ukentligeDatoer,
  periodeIdFor, standardTittel, klokke, dagInfo, tidTekst
} from '../lag/hjelp.js';

let valgtPeriode = null;

export async function vis(ctx, sti) {
  if (sti[0] === 'samtale' && harModul('samtaler')) return samtale.vis(ctx);
  if (sti[0] === 'okt') return visHendelse(ctx);
  if (sti[0] === 'oppforing') return visOppforing(ctx);
  const { L, meg } = ctx;
  const trener = meg.rolle === 'trener';
  const min = meg.rolle === 'spiller' && param('vis') === 'min';
  const harSamtale = harModul('samtaler') && samtale.aktiveSamtaler(L).length > 0;
  const valg = `<nav class="segment" aria-label="Velg kalender"><a href="#/kalender"${min ? '' : ' aria-current="page"'}>Laget</a>`
    + (meg.rolle === 'spiller' ? `<a href="#/kalender?vis=min"${min ? ' aria-current="page"' : ''}>Min kalender</a>` : '')
    + (harSamtale || (trener && harModul('samtaler')) ? '<a href="#/kalender/samtale">Samtale</a>' : '') + '</nav>';
  let html = topp('Kalender', min ? 'Lagets økter og det du har lagt inn selv' : 'Treninger, kamper og periodene i årshjulet') + beskjedHtml() + valg;

  if (min) {
    if (!harSamtykke(L, meg.spiller?.id)) {
      return { html: html + `<section class="tavle"><p>${MANGLER_SAMTYKKE}</p></section>` };
    }
    const mandag = ukeFra(param('uke'));
    html += ukeNav(mandag, '#/kalender?vis=min&uke=')
      + `<a class="knapp primar" href="#/kalender/oppforing">${ikon('pluss', 'ikon-liten')}Legg inn</a>`
      + ukeplan(L, mandag, L.kalender || [], { redigerbar: true, megId: meg.id, spiller: true })
      + '<p class="meta">Skole, annen trening, måltider og når du legger deg. Trykk på noe du har lagt inn for å endre det.</p>';
    return { html };
  }

  if (trener) {
    html += `<section class="tavle"><div class="knapper-rad"><a class="knapp primar liten" href="#/kalender/okt">${ikon('pluss', 'ikon-liten')}Ny økt for laget</a>
      <a class="knapp sekundar liten" href="#/kalender/oppforing">For enkeltspillere</a></div>
      <p class="meta">Ny økt vises for alle. «Enkeltspillere» havner i Min kalender til dem du velger. Trykk på en økt for å endre, avlyse eller slette.</p></section>`;
  }
  if (!L.perioder.length) {
    return { html: html + `<section class="seksjon"><div class="liste">${L.hendelser.filter((h) => new Date(h.starts_at) >= new Date(Date.now() - 864e5 * 7)).map((h) => hendelseRad(h, trener)).join('') || '<p class="tomt-tekst">Ingen aktiviteter lagt inn ennå.</p>'}</div></section>` };
  }
  const idag = idagStr();
  const standard = periodeFor(L.perioder, idag) || L.perioder[L.perioder.length - 1];
  const valgt = L.perioder.find((p) => p.id === (param('periode') || valgtPeriode)) || standard;
  valgtPeriode = valgt.id;
  html += `<section class="seksjon" aria-labelledby="arshjul"><h2 class="h3" id="arshjul">Årshjulet</h2><div class="chips">${L.perioder.map((p) =>
    `<a class="chip${p.start_date <= idag && idag <= p.end_date ? ' na' : ''}" href="#/kalender?periode=${esc(encodeURIComponent(p.id))}"${p.id === valgt.id ? ' aria-current="true"' : ''}>
      <b>${esc(periodeNavn(p).kort)}</b><span>${esc(periodeMnd(p))}</span></a>`).join('')}</div></section>`
    // Periodekortet som i 2.0: stor tittel, datoer, fokus, og én stripe per økt (egne logger for spilleren).
    + `<section class="tavle periode-kort"><h2 class="h2">${esc(periodeNavn(valgt).kort)} · ${esc(periodeNavn(valgt).navn)}</h2>
      <p class="meta">${esc(periodeTekst(valgt))}</p>${valgt.focus ? `<p class="periode-fokus">${esc(valgt.focus)}</p>` : ''}
      ${valgt.start_date <= idag ? periodeStripeHtml(L, valgt, ctx.meg.rolle === 'spiller' && harSamtykke(L, ctx.meg.spiller?.id), ' så langt') : ''}
      <a class="knapp tekst" href="#/trening/plan">Les utviklingsplanen</a></section>`;
  const hendelser = L.hendelser.filter((h) => {
    const d = osloDatoStr(new Date(h.starts_at));
    return h.period_id === valgt.id || (d >= valgt.start_date && d <= valgt.end_date);
  });
  if (!hendelser.length) {
    return { html: html + `<section class="tavle"><p><b>Ingen aktiviteter lagt inn ennå</b></p><p class="meta">${trener ? 'Trykk «Ny økt for laget» for å legge inn.' : 'Treninger og kamper kommer her når tidene er klare.'}</p></section>` };
  }
  const uker = new Map();
  for (const h of hendelser) {
    const m = mandagFor(new Date(h.starts_at));
    const k = m.toISOString().slice(0, 10);
    if (!uker.has(k)) uker.set(k, { m, liste: [] });
    uker.get(k).liste.push(h);
  }
  for (const u of uker.values()) {
    html += `<section class="seksjon"><div class="seksjon-hode"><h2 class="h3">Uke ${isoUke(u.m)}</h2><span class="meta">${esc(ukeTekst(u.m))}</span></div>
      <div class="liste">${u.liste.map((h) => hendelseRad(h, trener)).join('')}</div></section>`;
  }
  return { html };
}

// ---------- Ny / endre økt (trener) ----------
const tid = (ts) => (ts ? klokke(ts).replace('.', ':') : '');
const valgknapper = (navn, valg, verdi) => Object.entries(valg).map(([k, n]) =>
  `<label class="valg-boks"><input type="radio" name="${navn}" value="${esc(k)}"${k === verdi ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('');

function visHendelse(ctx) {
  const { L, meg } = ctx;
  const tilbake = { tilbake: 'kalender', tilbakeNavn: 'Kalender' };
  if (meg.rolle !== 'trener') return { html: topp('Økt', '', tilbake) + '<p class="brod-2">Bare trenere kan endre lagets kalender.</p>' };
  const id = param('id');
  const h = id ? L.hendelser.find((x) => x.id === id) : null;
  if (id && !h) return { html: topp('Endre økt', '', tilbake) + '<section class="tavle"><p>Fant ikke økta. Den kan være slettet.</p></section>' };
  const v = h ? { type: h.kind, navn: h.title, motstander: h.opponent || '', dato: osloDatoStr(new Date(h.starts_at)), oppmote: tid(h.meet_at), start: tid(h.starts_at),
    slutt: tid(h.ends_at), sted: h.location || '', tema: h.theme || '', hvorfor: h.why || '', opplegg: h.details || '', status: h.status }
    : { type: 'trening', navn: '', motstander: '', dato: idagStr(), oppmote: NY_OKT.oppmote, start: NY_OKT.start, slutt: NY_OKT.slutt, sted: lag.sted || '', tema: '', hvorfor: '', opplegg: '', status: 'bekreftet' };
  const logget = h && L.trener ? L.trener.logger.filter((l) => l.event_id === h.id).length : 0;
  const felt = (navn, etikett, attr = '') => `<div class="felt"><label for="h-${navn}">${etikett}</label><input id="h-${navn}" name="${navn}" ${attr} value="${esc(v[navn])}" autocomplete="off"></div>`;
  const html = topp(h ? 'Endre økt' : 'Ny økt', h ? dagInfo(h.starts_at).lang + ' · ' + tidTekst(h) + ' · ' + h.title : 'Vises med en gang for alle spillerne', tilbake)
    + `<form class="skjema" data-skjema="hendelse" novalidate><input type="hidden" name="id" value="${esc(h?.id || '')}">
      <section class="tavle"><fieldset class="felt"><legend class="tavle-etikett">Hva slags</legend><div class="boks-rad">${valgknapper('type', HENDELSE_TYPE, v.type)}</div></fieldset>
        ${felt('navn', 'Navn (valgfritt)', 'maxlength="80" placeholder="Fellestrening"')}<p class="hjelp">Tomt blir «Fellestrening», «Kamp mot …» og så videre.</p>
        ${felt('motstander', 'Motstander (kamp)', 'maxlength="80"')}</section>
      <section class="tavle">${felt('dato', 'Dato', 'type="date" required')}
        <div class="tre-kol">${felt('oppmote', 'Oppmøte', 'type="time"')}${felt('start', 'Start', 'type="time" required')}${felt('slutt', 'Slutt', 'type="time"')}</div>
        ${felt('sted', 'Sted', 'maxlength="80"')}
        ${h ? '' : `<div class="felt"><label for="h-gjenta">Gjenta hver uke til og med (valgfritt)</label><input id="h-gjenta" name="gjenta" type="date"><p class="hjelp">Samme ukedag og tid hver uke, maks ${MAKS_UKER} uker.</p></div>`}</section>
      <section class="tavle">${felt('tema', 'Tema (valgfritt)', 'maxlength="120"')}${felt('hvorfor', 'Hvorfor (valgfritt)', 'maxlength="200"')}
        <div class="felt"><label for="h-opplegg">Opplegg (valgfritt)</label><textarea class="inndata" id="h-opplegg" name="opplegg" maxlength="4000" rows="4">${esc(v.opplegg)}</textarea>
        <p class="hjelp">Spillerne ser tema, hvorfor og opplegg når de trykker på økta.</p></div></section>
      <section class="tavle"><fieldset class="felt"><legend class="tavle-etikett">Status</legend><div class="boks-rad">${valgknapper('status', HENDELSE_STATUS, v.status)}</div></fieldset>
        <p class="meta">Planlagt betyr ikke bekreftet ennå. Avlyst blir stående med strek over og kan ikke logges.</p></section>
      ${skjemaFeil}<button class="knapp primar hel" type="submit">${h ? 'Lagre endringer' : 'Legg inn'}</button></form>`
    + (h ? (logget ? `<p class="meta">${logget} ${logget === 1 ? 'spiller har' : 'spillere har'} logget denne økta, så den kan ikke slettes. Velg «Avlyst» hvis den ikke blir noe av.</p>
        <a class="knapp tekst" href="#/i-dag/okt?id=${esc(encodeURIComponent(h.id))}">Se loggene</a>`
      : `<button type="button" class="knapp tekst" data-handling="slett-hendelse" data-id="${esc(h.id)}">Slett økta</button>`) : '');
  return {
    html,
    koble: (rot) => {
      kobleSkjema(rot, 'hendelse', async (d) => {
        const type = HENDELSE_TYPE[d.type] ? d.type : '';
        if (!type) throw new Error('Velg hva slags aktivitet det er.');
        const dato = tekstFelt(d.dato);
        if (!dato || !DATO_RE.test(dato)) throw new Error('Velg dato.');
        const start = tidVerdi(d.start, 'Starttiden er ikke gyldig.');
        if (!start) throw new Error('Skriv når den starter.');
        const slutt = tidVerdi(d.slutt, 'Sluttiden er ikke gyldig.');
        const oppmote = tidVerdi(d.oppmote, 'Oppmøtetiden er ikke gyldig.');
        if (slutt && slutt <= start) throw new Error('Slutt må være etter start.');
        if (oppmote && oppmote > start) throw new Error('Oppmøte kan ikke være etter start.');
        let datoer = [dato];
        const gjenta = d.id ? null : tekstFelt(d.gjenta);
        if (gjenta) {
          if (!DATO_RE.test(gjenta)) throw new Error('Datoen under «Gjenta» er ikke gyldig.');
          if (gjenta < dato) throw new Error('«Gjenta til og med» kan ikke være før datoen.');
          datoer = ukentligeDatoer(dato, gjenta);
          if (datoer.length > MAKS_UKER) throw new Error(`Du kan legge inn maks ${MAKS_UKER} uker om gangen.`);
        }
        const motstander = tekstFelt(d.motstander);
        const felles = { kind: type, title: tekstFelt(d.navn) || standardTittel(type, motstander), location: tekstFelt(d.sted), opponent: motstander,
          theme: tekstFelt(d.tema), why: tekstFelt(d.hvorfor), details: tekstFelt(d.opplegg), status: HENDELSE_STATUS[d.status] ? d.status : 'bekreftet' };
        const rader = datoer.map((ds) => ({ ...felles, starts_at: osloTidspunkt(ds, start).toISOString(), ends_at: slutt ? osloTidspunkt(ds, slutt).toISOString() : null,
          meet_at: oppmote ? osloTidspunkt(ds, oppmote).toISOString() : null, period_id: periodeIdFor(L.perioder, ds) }));
        await data.lagreHendelse(d.id || null, rader);
        if (rader[0].period_id) valgtPeriode = rader[0].period_id;
        settBeskjed(d.id ? 'Endringene er lagret. Spillerne ser dem nå.' : rader.length === 1 ? 'Økta er lagt inn. Spillerne ser den nå.' : `${rader.length} økter er lagt inn.`);
        ctx.gaTil('kalender');
      });
      kobleHandling(rot, 'slett-hendelse', async (d) => { await data.slettHendelse(d.id); settBeskjed('Økta er slettet.'); ctx.gaTil('kalender'); }, 'Slette økta for alle?');
    }
  };
}

// ---------- Egen oppføring (spiller) eller for enkeltspillere (trener) ----------
function visOppforing(ctx) {
  const { L, meg } = ctx;
  const trener = meg.rolle === 'trener';
  const tilbake = { tilbake: trener ? 'kalender' : 'kalender?vis=min', tilbakeNavn: 'Kalender' };
  if (meg.rolle === 'forelder') return { html: topp('Min kalender', '', tilbake) + '<p class="brod-2">Bare spilleren og treneren legger inn her.</p>' };
  if (!trener && !harSamtykke(L, meg.spiller?.id)) return { html: topp('Min kalender', '', tilbake) + `<section class="tavle"><p>${MANGLER_SAMTYKKE}</p></section>` };
  const liste = trener ? L.trener?.kalender || [] : L.kalender || [];
  const id = param('id');
  const o = id ? liste.find((x) => x.id === id) : null;
  if (id && !o) return { html: topp('Min kalender', '', tilbake) + '<section class="tavle"><p>Fant ikke oppføringen.</p></section>' };
  const v = o || { category: 'skole', title: '', weekdays: null, on_date: '', starts: '', ends: '', note: '' };
  const spillere = trener ? (L.trener?.spillere || []).filter((s) => s.active) : [];
  const html = topp(o ? 'Endre' : trener ? 'For enkeltspillere' : 'Legg inn', trener ? 'Havner i Min kalender til dem du velger' : 'Bare du og trenerne ser dette', tilbake)
    + `<form class="skjema" data-skjema="oppforing" novalidate><input type="hidden" name="id" value="${esc(o?.id || '')}"><input type="hidden" name="spiller" value="${esc(o?.player_id || '')}">
      ${trener && !o ? `<section class="tavle"><fieldset class="felt"><legend class="tavle-etikett">Spillere</legend><div class="boks-rad">${spillere.map((s) =>
        `<label class="valg-boks"><input type="checkbox" name="sp-${esc(s.id)}" value="1"${param('spiller') === s.id ? ' checked' : ''}><span>${esc(s.full_name)}</span></label>`).join('')}</div></fieldset></section>` : ''}
      <section class="tavle"><fieldset class="felt"><legend class="tavle-etikett">Hva gjelder det?</legend><div class="boks-rad">${Object.entries(KAL_KATEGORI).map(([k, x]) =>
        `<label class="valg-boks"><input type="radio" name="kat" value="${k}"${v.category === k ? ' checked' : ''}><span>${esc(x.navn)}</span></label>`).join('')}</div></fieldset>
        <div class="felt"><label for="o-navn">Navn (valgfritt)</label><input id="o-navn" name="navn" maxlength="80" value="${esc(v.title || '')}" autocomplete="off"></div></section>
      <section class="tavle"><fieldset class="felt"><legend class="tavle-etikett">Faste dager hver uke</legend><div class="boks-rad">${UKEDAG_KORT.map((n, i) =>
        `<label class="valg-boks"><input type="checkbox" name="dag${i + 1}" value="1"${v.weekdays?.includes(i + 1) ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
        <div class="felt"><label for="o-dato">… eller én bestemt dag</label><input id="o-dato" name="dato" type="date" value="${esc(v.on_date || '')}"></div>
        <div class="to-kol"><div class="felt"><label for="o-fra">Fra</label><input id="o-fra" name="fra" type="time" value="${esc(String(v.starts || '').slice(0, 5))}" required></div>
        <div class="felt"><label for="o-til">Til (valgfritt)</label><input id="o-til" name="til" type="time" value="${esc(String(v.ends || '').slice(0, 5))}"></div></div>
        <div class="felt"><label for="o-notat">Notat (valgfritt)</label><input id="o-notat" name="notat" maxlength="200" value="${esc(v.note || '')}" autocomplete="off"></div></section>
      ${skjemaFeil}<button class="knapp primar hel" type="submit">Lagre</button></form>
      ${o ? `<button type="button" class="knapp tekst" data-handling="slett-oppforing" data-id="${esc(o.id)}">Slett</button>` : ''}`;
  return {
    html,
    koble: (rot) => {
      kobleSkjema(rot, 'oppforing', async (d) => {
        const valgte = Object.keys(d).filter((k) => k.startsWith('sp-') && d[k]).map((k) => k.slice(3));
        if (trener && !d.id && !valgte.length) throw new Error('Velg minst én spiller.');
        if (!KAL_KATEGORI[d.kat]) throw new Error('Velg hva det gjelder.');
        const dager = [1, 2, 3, 4, 5, 6, 7].filter((i) => d['dag' + i]);
        const dato = tekstFelt(d.dato);
        if (!dager.length && !dato) throw new Error('Velg hvilke dager det gjelder hver uke, eller én bestemt dag.');
        if (dager.length && dato) throw new Error('Velg enten faste dager eller én bestemt dag, ikke begge.');
        if (dato && !DATO_RE.test(dato)) throw new Error('Datoen er ikke gyldig.');
        const fra = tekstFelt(d.fra);
        if (!fra || !/^\d{2}:\d{2}(:\d{2})?$/.test(fra)) throw new Error('Skriv når det starter.');
        const til = tekstFelt(d.til);
        if (til && !/^\d{2}:\d{2}(:\d{2})?$/.test(til)) throw new Error('Sluttiden er ikke gyldig.');
        const kropp = { category: d.kat, title: tekstFelt(d.navn), weekdays: dager.length ? dager : null, on_date: dager.length ? null : dato,
          starts: fra.slice(0, 5), ends: til ? til.slice(0, 5) : null, note: tekstFelt(d.notat) };
        const uke = dato ? '&uke=' + mandagFor(new Date(dato + 'T12:00:00Z')).toISOString().slice(0, 10) : '';
        if (trener) {
          await data.lagreOppforing(d.id || null, kropp, d.id ? null : valgte);
          settBeskjed(d.id ? 'Lagret.' : `Lagt inn i kalenderen til ${valgte.length} ${valgte.length === 1 ? 'spiller' : 'spillere'}.`);
          ctx.gaTil(d.spiller ? 'utvikling/spiller/' + d.spiller : 'kalender');
          return;
        }
        if (!d.id) kropp.player_id = meg.spiller.id;
        await data.lagreOppforing(d.id || null, kropp, null);
        settBeskjed('Lagret i kalenderen.');
        ctx.gaTil('kalender?vis=min' + uke);
      });
      kobleHandling(rot, 'slett-oppforing', async (d) => { await data.slettOppforing(d.id); settBeskjed('Slettet.'); ctx.gaTil(trener ? 'kalender' : 'kalender?vis=min'); }, 'Slette dette fra kalenderen?');
    }
  };
}
