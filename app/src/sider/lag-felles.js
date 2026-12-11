// Felles byggeklosser for lagdelen fra 2.0 (økter, feed, kalender, skjema). Samme regler som 2.0, 3.0-stil.
import lag from 'virtual:lag';
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';
import { kildeFor, erVideo, beskjedRute } from '../lag/feed.js';
import {
  dagInfo, tidTekst, klokke, osloDatoStr, idagStr, sluttTid, HENDELSE_TYPE, KAL_KATEGORI, UKEDAG_LANG, pad,
  datoUtenAar, DAG_MS, isoUke, ukeTekst, mandagFor, datoFraStr, ruteParam
} from '../lag/hjelp.js';

// ---------- Beskjed etter lagring (vises på neste side, som UI.melding i 2.0) ----------
let beskjed = '';
export const settBeskjed = (t) => { beskjed = t; };
export function beskjedHtml() {
  const t = beskjed; beskjed = '';
  return t ? `<p class="melding-ok" role="status">${esc(t)}</p>` : '';
}

/** Kobler et skjema: samler feltene, viser feil i skjemaet, låser knappen mens det lagres. */
export function kobleSkjema(rot, navn, lagre) {
  rot.querySelectorAll(`form[data-skjema="${navn}"]`).forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const feil = f.querySelector('.feilmelding');
    const knapp = f.querySelector('button[type="submit"]');
    const d = {};
    new FormData(f).forEach((v, k) => { d[k] = typeof v === 'string' ? v : ''; });
    if (feil) feil.hidden = true;
    if (knapp) knapp.disabled = true;
    try {
      await lagre(d, f);
    } catch (err) {
      if (feil) { feil.textContent = err instanceof TypeError ? 'Fikk ikke kontakt med serveren. Sjekk nettet og prøv igjen.' : err.message; feil.hidden = false; feil.focus?.(); }
    } finally { if (knapp && f.isConnected) knapp.disabled = false; }
  }));
}
export const skjemaFeil = '<p class="feilmelding" role="alert" tabindex="-1" hidden></p>';

/** Knapper med data-handling. sporsmal: bekreftelse før handlingen (sletting o.l.). */
export function kobleHandling(rot, navn, gjor, sporsmal) {
  rot.querySelectorAll(`[data-handling="${navn}"]`).forEach((k) => k.addEventListener('click', async () => {
    const tekst = typeof sporsmal === 'function' ? sporsmal(k) : sporsmal;
    if (tekst && !window.confirm(tekst)) return;
    k.disabled = true;
    try { await gjor(k.dataset, k); } catch (err) {
      k.disabled = false;
      const p = document.createElement('p');
      p.className = 'feilmelding'; p.setAttribute('role', 'alert'); p.textContent = err.message;
      k.after(p);
    }
  }));
}

export const harSamtykke = (L, pid) => (L.samtykker || []).some((c) => c.player_id === pid && !c.withdrawn_at);
export const param = ruteParam;

// ---------- Økter ----------
export function nesteOkt(L) {
  const naa = new Date();
  return L.hendelser.find((h) => sluttTid(h) >= naa && h.status !== 'avlyst') || null;
}

const STATUS_MERKE = { avlyst: '<span class="merke varsel">Avlyst</span>', planlagt: '<span class="merke noytral">Planlagt</span>' };

/** Én økt i en liste, med detaljer (tema, hvorfor, opplegg) når den har det. Treneren får «Endre». */
export function hendelseRad(h, trener) {
  const d = dagInfo(h.starts_at);
  const avlyst = h.status === 'avlyst';
  const idag = osloDatoStr(new Date(h.starts_at)) === idagStr();
  const topp = `<span class="dag-merke${idag ? ' idag' : ''}"><b>${esc(d.kort)}</b>${esc(d.dato)}</span>
    <span class="rad-tekst"><span class="rad-tittel${avlyst ? ' avlyst' : ''}">${esc(h.title)}</span>
    <span class="rad-under">${esc([tidTekst(h), h.location, avlyst ? h.why : ''].filter(Boolean).join(' · '))}</span></span>${STATUS_MERKE[h.status] || ''}`;
  const fakta = [
    h.meet_at ? `<p>${ikon('klokke', 'ikon-liten')}Oppmøte ${esc(klokke(h.meet_at))}</p>` : '',
    h.opponent ? `<p>Motstander: ${esc(h.opponent)}</p>` : '',
    h.theme ? `<p><b>Tema:</b> ${esc(h.theme)}</p>` : '',
    h.why && !avlyst ? `<p><b>Hvorfor:</b> ${esc(h.why)}</p>` : '',
    h.details ? `<ul class="opplegg">${h.details.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '',
    trener ? `<a class="knapp tekst" href="#/kalender/okt?id=${esc(encodeURIComponent(h.id))}">Endre, avlys eller slett</a>` : ''
  ].filter(Boolean);
  if (!fakta.length) return `<div class="rad hendelse-rad">${topp}</div>`;
  return `<details class="hendelse-detaljer"><summary class="rad hendelse-rad">${topp}</summary><div class="detaljer">${fakta.join('')}</div></details>`;
}

/** Den store økt-tavla øverst på I dag. */
// ---------- Nedtelling til neste økt (samme regler som 2.0) ----------
export function nedtellingTekst(h, naa = Date.now()) {
  const start = new Date(h.starts_at).getTime();
  const slutt = sluttTid(h).getTime();
  if (naa >= start && naa <= slutt) return { tekst: 'Pågår nå', live: true };
  if (start < naa) return { tekst: 'Ferdig', live: false };
  const min = Math.max(1, Math.round((start - naa) / 60000));
  if (min < 60) return { tekst: 'Om ' + min + ' min', live: false };
  const timer = Math.floor(min / 60);
  if (timer < 24) {
    const rest = min % 60;
    return { tekst: 'Om ' + timer + ' t' + (rest ? ' ' + rest + ' min' : ''), live: false };
  }
  const dager = Math.round((datoFraStr(osloDatoStr(new Date(start))) - datoFraStr(idagStr())) / DAG_MS);
  return { tekst: dager <= 1 ? 'I morgen' : 'Om ' + dager + ' dager', live: false };
}
function nedtelling(h) {
  const n = nedtellingTekst(h);
  return `<span class="nedtelling${n.live ? ' live' : ''}" data-okt-start="${esc(h.starts_at)}" data-okt-slutt="${esc(sluttTid(h).toISOString())}">`
    + `<span class="prikk" aria-hidden="true"></span><span class="nt-tekst">${esc(n.tekst)}</span></span>`;
}
/** Oppdaterer nedtellingene hvert halve minutt mens siden er åpen. Gir tilbake en ryddefunksjon. */
export function kobleNedtelling(rot) {
  const oppdater = () => rot.querySelectorAll('.nedtelling[data-okt-start]').forEach((el) => {
    const n = nedtellingTekst({ starts_at: el.dataset.oktStart, ends_at: el.dataset.oktSlutt });
    const t = el.querySelector('.nt-tekst');
    if (t && t.textContent !== n.tekst) t.textContent = n.tekst;
    el.classList.toggle('live', n.live);
  });
  const id = setInterval(oppdater, 30000);
  const synlig = () => { if (!document.hidden) oppdater(); };
  document.addEventListener('visibilitychange', synlig);
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', synlig); };
}

export function oktTavle(h) {
  if (!h) return '<section class="tavle"><p>Ingen økter lagt inn de neste dagene.</p></section>';
  const d = dagInfo(h.starts_at);
  const idag = osloDatoStr(new Date(h.starts_at)) === idagStr();
  return `<section class="okt" aria-labelledby="neste">
    <div class="okt-topp"><p class="okt-type" id="neste">${esc(idag ? HENDELSE_TYPE[h.kind] + ' i dag' : d.lang)}</p>${nedtelling(h)}</div>
    <div><p class="okt-tid">${esc(tidTekst(h))}</p>
    <p class="okt-tittel">${esc(h.title)}</p></div>
    <div class="okt-info">
      ${h.location ? `<span>${ikon('sted', 'ikon-liten')}${esc(h.location)}</span>` : ''}
      ${h.meet_at ? `<span>${ikon('klokke', 'ikon-liten')}Oppmøte ${esc(klokke(h.meet_at))}</span>` : ''}
      ${h.theme ? `<span>${ikon('tavle', 'ikon-liten')}${esc(h.theme)}</span>` : ''}
    </div></section>`;
}

// ---------- Feed ----------
function feedHode(kilde, tid) {
  return `<header class="feed-hode"><span class="rad-ikon" aria-hidden="true">${ikon('ball')}</span><span class="rad-tekst"><span class="rad-tittel">Trenerne</span>
    <span class="rad-under">${esc(kilde + ' · ' + datoUtenAar(osloDatoStr(new Date(tid))))}</span></span></header>`;
}
export function feedKort(i, trener) {
  const slett = trener ? `<button type="button" class="knapp tekst" data-handling="slett-inspirasjon" data-id="${esc(i.id)}" data-bilde="${esc(i.image_id || '')}">Slett</button>` : '';
  if (!i.url) {
    const r = beskjedRute(i.route);
    return `<article class="feed-kort">${feedHode('Beskjed', i.created_at)}
      ${i.image_id ? `<div class="feed-media foto"><img data-bilde="${esc(i.image_id)}" alt=""></div>` : ''}
      <div class="feed-tekst"><h3 class="h3">${esc(i.title)}</h3>${i.note ? `<p>${esc(i.note)}</p>` : ''}</div>
      ${r ? `<a class="feed-lenke" href="#/${esc(r.rute)}">Gå til ${esc(r.navn)} ›</a>` : ''}${slett}</article>`;
  }
  const k = kildeFor(i.url);
  const lenke = ` href="${esc(i.url)}" target="_blank" rel="noopener noreferrer"`;
  const plakat = (k.bilde ? `<img src="${esc(k.bilde)}" alt="" loading="lazy">` : `<span class="feed-plakat">${esc(i.title)}</span>`)
    + `<span class="spill-merke" aria-hidden="true">${ikon('spill')}</span>`;
  const media = k.innbygg
    ? `<button type="button" class="feed-media ${esc(k.type)} ${esc(k.format || 'bred')}" data-handling="spill" data-innbygg="${esc(k.innbygg)}" aria-label="Spill av: ${esc(i.title)}">${plakat}</button>`
    : erVideo(k) ? `<a class="feed-media ${esc(k.type)} ${esc(k.format || 'bred')}"${lenke} aria-label="Åpne i ${esc(k.navn)}">${plakat}</a>` : '';
  return `<article class="feed-kort">${feedHode(k.navn, i.created_at)}${media}
    <div class="feed-tekst"><h3 class="h3">${esc(i.title)}</h3>${i.note ? `<p>${esc(i.note)}</p>` : ''}</div>
    <a class="feed-lenke"${lenke}>${erVideo(k) ? 'Åpne i ' + esc(k.navn) : (k.type === 'artikkel' ? 'Les artikkelen' : 'Les mer')} ›</a>${slett}</article>`;
}

/** Fyller inn krypterte bilder og kobler videoknappene (spilleren lastes først ved trykk, som i 2.0). */
export function monterFeed(rot, ferdig) {
  rot.querySelectorAll('img[data-bilde]').forEach((img) => {
    const boks = img.closest('.feed-media');
    data.hentBilde(img.dataset.bilde).then((b) => {
      if (b) { img.src = b.url; img.alt = b.alt; boks?.classList.add('lastet'); } else boks?.classList.add('feil');
    });
  });
  rot.querySelectorAll('[data-handling="spill"]').forEach((k) => k.addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = k.dataset.innbygg;
    f.title = k.getAttribute('aria-label') || 'Video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.setAttribute('allowfullscreen', '');
    f.className = 'feed-ramme';
    k.replaceWith(f);
  }));
  kobleHandling(rot, 'slett-inspirasjon', async (d) => { await data.slettInspirasjon(d.id, d.bilde || null); ferdig(); }, 'Slette innlegget for alle?');
}

// ---------- Ukeplan (lagets økter + egne oppføringer) ----------
export function ukeFra(p) { return mandagFor(/^\d{4}-\d{2}-\d{2}$/.test(p || '') ? datoFraStr(p) : new Date()); }
export function ukeNav(mandag, lenke) {
  const iso = (n) => new Date(mandag.getTime() + n * 7 * DAG_MS).toISOString().slice(0, 10);
  return `<div class="uke-nav"><a class="knapp sekundar liten" href="${esc(lenke + iso(-1))}" aria-label="Forrige uke">‹</a>
    <p class="rad-tekst"><span class="rad-tittel">Uke ${isoUke(mandag)}</span><span class="rad-under">${esc(ukeTekst(mandag))}</span></p>
    <a class="knapp sekundar liten" href="${esc(lenke + iso(1))}" aria-label="Neste uke">›</a></div>`;
}
const tidKort = (t) => (t ? String(t).slice(0, 5).replace(':', '.') : '');

/** meg: profil-id. For spilleren er det som er lagt inn av andre (treneren) ikke redigerbart. */
export function ukeplan(L, mandag, oppforinger, { redigerbar, megId, spiller }) {
  const idag = idagStr();
  let html = '<div class="ukeplan">';
  for (let i = 0; i < 7; i++) {
    const dag = new Date(mandag.getTime() + i * DAG_MS);
    const ds = dag.toISOString().slice(0, 10);
    const poster = [];
    for (const h of L.hendelser) {
      if (h.status === 'avlyst' || osloDatoStr(new Date(h.starts_at)) !== ds) continue;
      poster.push({ sort: klokke(h.starts_at), tid: tidTekst(h), navn: h.title, under: h.location || '', kat: 'lag' });
    }
    for (const o of oppforinger) {
      if (!((o.weekdays && o.weekdays.includes(i + 1)) || o.on_date === ds)) continue;
      const kat = KAL_KATEGORI[o.category] || KAL_KATEGORI.annet;
      const fraTrener = spiller && o.created_by && o.created_by !== megId;
      poster.push({ sort: tidKort(o.starts), tid: tidKort(o.starts) + (o.ends ? '–' + tidKort(o.ends) : ''), navn: o.title || kat.navn,
        under: [fraTrener ? 'Fra treneren' : '', o.title ? kat.navn : '', o.note || ''].filter(Boolean).join(' · '),
        kat: o.category || 'annet', id: fraTrener ? null : o.id, fast: !!o.weekdays });
    }
    poster.sort((a, b) => a.sort.localeCompare(b.sort));
    html += `<section class="dagblokk${ds === idag ? ' idag' : ''}"><h3 class="tavle-etikett">${esc(UKEDAG_LANG[i])} ${pad(dag.getUTCDate())}.${pad(dag.getUTCMonth() + 1)}${ds === idag ? ' · i dag' : ''}</h3>`
      + (poster.length ? `<ul class="dagliste">${poster.map((p) => {
        const inni = `<span class="tid">${esc(p.tid)}</span><span class="rad-tekst"><span class="rad-tittel">${esc(p.navn)}</span>${p.under ? `<span class="rad-under">${esc(p.under)}</span>` : ''}</span>${p.fast ? '<span class="meta" aria-label="Hver uke">↻</span>' : ''}`;
        return `<li class="post kat-${esc(p.kat)}">${redigerbar && p.id ? `<a href="#/kalender/oppforing?id=${esc(encodeURIComponent(p.id))}">${inni}</a>` : `<div>${inni}</div>`}</li>`;
      }).join('')}</ul>` : '<p class="meta">Ingenting lagt inn</p>')
      + '</section>';
  }
  return html + '</div>';
}

export const lagNavn = lag.navn;
