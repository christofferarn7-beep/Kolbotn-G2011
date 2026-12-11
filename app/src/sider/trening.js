// Trening (B, demoflate i mørk A): egentrening koblet til prioriteringene, 3D-demo med stemme, programmene fra 2.0
// (#/egentrening), treningsbanken (#/treningsbank), spillmodellen (#/spillmodell), utviklingsplanen (#/plan)
// og sesongen med bilder (#/sesong). Forelder og trener ser det samme.
import lag from 'virtual:lag';
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp } from './felles.js';
import { monterMedia, videoKort, videoerITekst, videoListe, kanSpilles } from '../plass/media.js';
import { param } from './lag-felles.js';
import { kobleDemoer, antallDemoer } from '../lag/apne-demo.js';
import {
  md, mdInline, seksjoner, listepunkter, PROGRAM_GRUPPER, SPESIELLE_SEKSJONER, periodeNavn, periodeTekst, idagStr, datoFraStr, DAG_MS
} from '../lag/hjelp.js';

const FANER = [['', 'Egentrening'], ['bank', 'Treningsbank'], ['spillmodell', 'Spillmodell'], ['plan', 'Plan']];
const segment = (valgt) => `<nav class="segment" aria-label="Trening">${FANER.map(([id, navn]) =>
  `<a href="#/trening${id ? '/' + id : ''}"${id === valgt ? ' aria-current="page"' : ''}>${navn}</a>`).join('')}</nav>`;

export async function vis(ctx, sti) {
  const L = ctx.L;
  switch (sti[0]) {
    case 'program': return visProgram(L);
    case 'bank': return visBank(L);
    case 'spillmodell': return visSpillmodell(L);
    case 'plan': return visPlan(L);
    case 'sesong': return visSesong(L);
    default: return visEgentrening(ctx);
  }
}

// ---------- Egentrening: 3D-demoen og prioriteringene (3.0) + programmene (2.0) ----------
async function visEgentrening(ctx) {
  const L = ctx.L;
  const t = await data.hentTrening(ctx.meg.spiller?.id);
  const grupper = PROGRAM_GRUPPER.filter(([k]) => L.programmer.some((p) => p.category === k));
  const filter = grupper.some(([k]) => k === param('filter')) ? param('filter') : 'alle';
  const chip = (k, navn, n) => `<a class="chip" href="#/trening${k === 'alle' ? '' : '?filter=' + k}"${filter === k ? ' aria-current="true"' : ''}><b>${esc(navn)}</b><span>${n}</span></a>`;
  // Som i 2.0: programmene først, og 3D-øvelsene ligger inne i hvert program (åpnes fra programsiden).
  // Ingen egen liste med alle 3D-øvelser her – det gjorde siden uoversiktlig.
  const html = topp('Trening', ctx.meg.rolle === 'spiller' ? 'Koblet til prioriteringene dine' : 'Egentrening, treningsbank og spillmodell') + segment('')
    + `<section class="seksjon" aria-labelledby="programmer"><h2 class="h3" id="programmer">Programmer</h2>
        <p class="meta">Opplegg du kan gjøre alene eller med en makker. Trykk på et program for hele økta med øvelsene i 3D.</p>`
    + (!L.programmer.length ? '<p class="tomt-tekst">Programmene kommer her.</p>'
      : `<div class="chips" role="group" aria-label="Vis programmer">${chip('alle', 'Alle', L.programmer.length)}${grupper.map(([k, n]) => chip(k, n, L.programmer.filter((p) => p.category === k).length)).join('')}</div>`
        + grupper.filter(([k]) => filter === 'alle' || filter === k).map(([k, navn]) => `<h3 class="h3 program-gruppe">${esc(navn)}</h3><nav class="liste">${L.programmer.filter((p) => p.category === k).map(programRad).join('')}</nav>`).join(''))
    + '</section>'
    + (t.tilPrioriteringer.length ? `<section class="seksjon" aria-labelledby="prio"><h2 class="h3" id="prio">${ctx.meg.rolle === 'spiller' ? 'Til prioriteringene dine' : 'Til prioriteringene'}</h2>
        <nav class="liste">${t.tilPrioriteringer.map((p) => `<a class="rad" href="${esc(p.lenke || '#/trening')}"><span class="kode">${esc(p.kode)}</span><span class="rad-tekst"><span class="rad-tittel">${esc(p.tittel)}</span><span class="rad-under">${esc(p.under)}</span></span>${ikon('chevron', 'chevron')}</a>`).join('')}</nav></section>` : '');

  return {
    html,
    koble: (rot) => {
      monterMedia(rot);
      return kobleDemoer(rot);
    }
  };
}

// Fargede kategorimerker som i 2.0 (ball blå, sprint oransje, styrke grønn).
const KAT_IKON = { ball: "ball", sprint: "lyn", styrke: "vekt", annet: "balanse" };
function katMerke(kat) {
  const k = KAT_IKON[kat] ? kat : "annet";
  return `<span class="kat-merke kat-${k}" aria-hidden="true">${ikon(KAT_IKON[k])}</span>`;
}

function programRad(p) {
  const n = antallDemoer(p.body);
  // Som 2.0s programBoks: navn, tid og kort tekst, hensikt, og hvor mange øvelser som kan ses i 3D.
  return `<a class="rad program-rad" href="#/trening/program?id=${esc(encodeURIComponent(p.id))}">${katMerke(p.category)}<span class="rad-tekst"><span class="rad-tittel">${esc(p.title)}</span>
    <span class="rad-under program-meta">${esc([p.minutes ? p.minutes + ' min' : '', p.summary || ''].filter(Boolean).join(' · '))}</span>
    ${p.purpose ? `<span class="rad-under">${esc(p.purpose)}</span>` : ''}</span>
    ${n ? `<span class="merke">${ikon('spill', 'ikon-liten')}${n} i 3D</span>` : ''}${ikon('chevron', 'chevron')}</a>`;
}

function visProgram(L) {
  const tilbake = { tilbake: 'trening', tilbakeNavn: 'Trening' };
  const p = L.programmer.find((x) => x.id === param('id'));
  if (!p) return { html: topp('Fant ikke programmet', '', tilbake) };
  const gruppe = (PROGRAM_GRUPPER.find(([k]) => k === p.category) || [null, 'Annet'])[1];
  const n = antallDemoer(p.body);
  const brikker = [p.minutes ? `${ikon('klokke', 'ikon-liten')}${p.minutes} min` : '', esc(gruppe), n ? `${ikon('spill', 'ikon-liten')}${n} ${n === 1 ? 'øvelse' : 'øvelser'} i 3D` : '']
    .filter(Boolean).map((b) => `<span class="brikke">${b}</span>`).join('');
  return {
    html: topp(p.title, p.summary || '', tilbake) + `<div class="brikker">${brikker}</div>`
      + (p.purpose ? `<section class="tavle"><h2 class="tavle-etikett">Hensikt</h2><p>${esc(p.purpose)}</p></section>` : '')
      + `<section class="tavle tekst-md">${md(p.body)}</section>`,
    koble: (rot) => kobleDemoer(rot)
  };
}

// ---------- Treningsbank (sider.treningsbank, én ## per øvelse) ----------
const OVELSE_META = /^\*\*(Type|Bane|Video|Lenke):\*\*\s*(.+)$/i;
export function ovelser(L) {
  const side = L.sider.treningsbank;
  if (!side?.body) return [];
  const liste = [];
  for (const d of seksjoner(side.body)) {
    const m = d.tittel.match(/^Øvelse\s+(\d{1,3})\s*[–-]\s*(.+)$/i);
    if (!m) continue;
    const meta = {};
    const rest = [];
    for (const linje of d.tekst.split('\n')) {
      const t = linje.trim().match(OVELSE_META);
      if (t) meta[t[1].toLowerCase()] = t[2].trim(); else rest.push(linje);
    }
    const tekst = rest.join('\n').trim();
    const forste = (tekst.split(/\n\s*\n/)[0] || '').trim();
    const ingress = forste && !/^[-*|#]/.test(forste) ? forste : '';
    liste.push({ nr: m[1].padStart(2, '0'), navn: m[2].trim(), type: meta.type || '', bane: meta.bane || '', video: meta.video || '', lenke: meta.lenke || '',
      ingress, tekst: ingress ? tekst.slice(forste.length).trim() : tekst });
  }
  return liste.sort((a, b) => Number(a.nr) - Number(b.nr));
}

function visBank(L) {
  const liste = ovelser(L);
  const nr = param('nr');
  if (nr) {
    const tilbake = { tilbake: 'trening/bank', tilbakeNavn: 'Treningsbank' };
    const o = liste.find((x) => x.nr === String(nr).padStart(2, '0'));
    if (!o) return { html: topp('Fant ikke øvelsen', '', tilbake) };
    const url = (o.video || o.lenke).match(/https?:\/\/[^\s)<>"]+/);
    // Videoen spilles i appen (plass/media.js); andre lenker, og video som ikke kan bygges inn, åpnes ute.
    const video = url && videoKort(url[0], { tittel: o.navn });
    const iTekst = videoerITekst(o.tekst);
    const tekst = md(iTekst.tekst).replace(/<p><strong>Tenk på:<\/strong>\s*([\s\S]*?)<\/p>/g, '<div class="tenk-pa"><p><strong>Tenk på</strong> $1</p></div>');
    return {
      html: topp(o.navn, 'Øvelse ' + o.nr, tilbake)
        + ([o.type, o.bane].some(Boolean) ? `<div class="brikker">${[o.type, o.bane].filter(Boolean).map((b) => `<span class="brikke">${esc(b)}</span>`).join('')}</div>` : '')
        + (o.ingress ? `<section class="tavle"><h2 class="tavle-etikett">Dette trener vi</h2><p>${mdInline(esc(o.ingress.replace(/\s*\n\s*/g, ' ')))}</p></section>` : '')
        + (video ? `<section class="seksjon" aria-label="Video">${video}</section>` : '')
        + (iTekst.tekst ? `<section class="tavle tekst-md">${tekst}</section>` : '')
        + videoListe(iTekst.urler, o.navn)
        + (url && !video ? `<a class="knapp primar" href="${esc(url[0])}" target="_blank" rel="noopener noreferrer">${ikon('spill', 'ikon-liten')}${o.video ? 'Se videoen' : 'Åpne lenken'}</a>` : ''),
      koble: (rot) => { monterMedia(rot); return kobleDemoer(rot); }
    };
  }
  let html = topp('Trening', 'Øvelsene vi bruker på trening') + segment('bank');
  if (!liste.length) return { html: html + '<p class="tomt-tekst">Øvelsene kommer her.</p>' };
  const typer = [...new Set(liste.map((o) => o.type).filter(Boolean))];
  const valgt = typer.includes(param('type')) ? param('type') : 'alle';
  if (typer.length > 1) {
    html += `<div class="chips" role="group" aria-label="Vis øvelser">${[['alle', 'Alle', liste.length], ...typer.map((t) => [t, t, liste.filter((o) => o.type === t).length])].map(([k, n, a]) =>
      `<a class="chip" href="#/trening/bank${k === 'alle' ? '' : '?type=' + encodeURIComponent(k)}"${valgt === k ? ' aria-current="true"' : ''}><b>${esc(n)}</b><span>${a}</span></a>`).join('')}</div>`;
  }
  const vist = valgt === 'alle' ? liste : liste.filter((o) => o.type === valgt);
  return {
    html: html + `<nav class="liste">${vist.map((o) => `<a class="rad" href="#/trening/bank?nr=${esc(o.nr)}"><span class="kode">${esc(o.nr)}</span>
      <span class="rad-tekst"><span class="rad-tittel">${esc(o.navn)}</span><span class="rad-under">${esc([o.type, (o.ingress || o.bane).replace(/\s*\n\s*/g, ' ')].filter(Boolean).join(' · '))}</span></span>${kanSpilles((o.video.match(/https?:\/\/\S+/) || [])[0]) ? `<span class="merke merke-video">${ikon('spill', 'ikon-liten')}Video</span>` : ''}${ikon('chevron', 'chevron')}</a>`).join('')}</nav>`
  };
}

// ---------- Spillmodell (sider.spillmodell). Tekstene fra 2.0; de animerte tavlene er ikke flyttet ennå. ----------
function banner(L, hvor) {
  let d = {};
  try { d = JSON.parse(L.sider['sesong-bilder']?.body || '{}'); } catch { d = {}; }
  const id = d.topp?.[hvor];
  return typeof id === 'string' ? `<div class="feed-media foto banner"><img data-bilde="${esc(id)}" alt=""></div>` : '';
}

function visSpillmodell(L) {
  const side = L.sider.spillmodell;
  let html = topp('Trening', 'Slik spiller ' + lag.navn) + segment('spillmodell') + banner(L, 'spillmodell');
  if (!side) return { html: html + '<p class="tomt-tekst">Spillmodellen er ikke lagt inn ennå.</p>' };
  const deler = seksjoner(side.body);
  const finn = (navn) => deler.find((d) => d.tittel.toLowerCase() === navn);
  const faser = deler.filter((d) => d.tittel && !SPESIELLE_SEKSJONER.includes(d.tittel.toLowerCase()));
  const valgt = faser.find((f) => f.tittel === param('fase')) || faser[0];
  const grunn = finn('grunnformasjon');
  if (grunn) { const g = videoerITekst(grunn.tekst); html += `<section class="tavle"><h2 class="tavle-etikett">Grunnformasjon</h2><div class="tekst-md">${md(g.tekst)}</div></section>${videoListe(g.urler, 'Grunnformasjon')}`; }
  if (valgt) {
    html += `<section class="seksjon"><h2 class="h3">Prinsipper</h2><div class="chips" role="group" aria-label="Velg fase">${faser.map((f) =>
      `<a class="chip" href="#/trening/spillmodell?fase=${esc(encodeURIComponent(f.tittel))}"${f === valgt ? ' aria-current="true"' : ''}><b>${esc(f.tittel)}</b></a>`).join('')}</div>
      <div class="tavle"><h3 class="h3">${esc(valgt.tittel)}</h3><div class="tekst-md">${md(videoerITekst(valgt.tekst).tekst)}</div></div>${videoListe(videoerITekst(valgt.tekst).urler, valgt.tittel)}</section>`;
  }
  const sprak = finn('felles språk');
  if (sprak) {
    html += `<section class="seksjon"><h2 class="h3">Felles språk</h2><p class="meta">Ordene trenerne bruker på feltet</p>
      <div class="brikker">${sprak.tekst.split(/[·\n,]/).map((o) => o.trim()).filter(Boolean).map((o) => `<span class="brikke">${esc(o)}</span>`).join('')}</div></section>`;
  }
  const std = finn('tekniske standarder');
  if (std) {
    const punkter = listepunkter(std.tekst);
    html += `<section class="seksjon"><h2 class="h3">Tekniske standarder</h2><div class="tavle">${punkter.length
      ? `<ul class="sjekkliste">${punkter.map((p) => `<li>${ikon('sjekk', 'ikon-liten')}<span>${mdInline(esc(p))}</span></li>`).join('')}</ul>` : `<div class="tekst-md">${md(std.tekst)}</div>`}</div></section>`;
  }
  return { html: html + '<a class="knapp sekundar" href="#/trening/plan">Utviklingsplanen</a>', koble: (rot) => { monterMedia(rot); return kobleDemoer(rot); } };
}

// ---------- Utviklingsplan (sider.utviklingsplan) med årshjulet ----------
function visPlan(L) {
  const side = L.sider.utviklingsplan;
  let html = topp('Trening', side ? side.title : 'Utviklingsplan') + segment('plan');
  if (side?.body) html += `<section class="tavle tekst-md">${md(side.body)}</section>`;
  if (L.perioder.length) {
    const idag = idagStr();
    html += `<section class="seksjon"><h2 class="h3">Årshjulet</h2><ol class="arshjul">${L.perioder.map((p) => {
      const pn = periodeNavn(p);
      const naa = p.start_date <= idag && idag <= p.end_date;
      let dager = '';
      if (naa) {
        const totalt = Math.round((datoFraStr(p.end_date) - datoFraStr(p.start_date)) / DAG_MS) + 1;
        const gaatt = Math.round((datoFraStr(idag) - datoFraStr(p.start_date)) / DAG_MS) + 1;
        // En strek per dag, som i 2.0: dagene som har gått er lyse, i dag er uthevet.
        dager = `<span class="dagstriper" aria-hidden="true">${Array.from({ length: totalt }, (_, i) => `<i class="${i + 1 < gaatt ? 'gatt' : i + 1 === gaatt ? 'idag' : ''}"></i>`).join('')}</span><span class="meta">Dag ${gaatt} av ${totalt}</span>`;
      }
      return `<li class="${naa ? 'na' : p.end_date < idag ? 'ferdig' : ''}"><span class="kode">${esc(pn.kort)}</span><div class="rad-tekst"><b>${esc(pn.navn)}</b>
        <span class="rad-under">${esc(periodeTekst(p))}</span>${p.focus ? `<span>${esc(p.focus)}</span>` : ''}${dager}</div></li>`;
    }).join('')}</ol></section>`;
  }
  return { html: html + (lag.resultater ? '<a class="knapp sekundar" href="#/trening/sesong">' + esc(lag.resultater.tittel) + '</a>' : '') };
}

// ---------- Sesongen (resultater fra oppsettfila, offentlige; ingen spillernavn) og bildene (kryptert media) ----------
const galleri = (liste, flis) => (liste.length ? `<div class="galleri">${liste.map(flis).join('')}</div>` : '');

function visSesong(L) {
  const r = lag.resultater;
  const tilbake = { tilbake: 'trening/plan', tilbakeNavn: 'Trening' };
  let html = topp(r?.tittel || 'Sesongen', lag.navn, tilbake) + banner(L, 'sesong');
  if (r?.serie) {
    const s = r.serie;
    html += `<section class="okt"><p class="okt-type">Seriegull</p><p>${esc(s.navn)}. ${esc(s.tekst || '')}</p>
      <div class="tall-rad">${[[s.kamper, 'kamper'], [s.seire, 'seire'], [s.uavgjort, 'uavgjort'], [s.tap, 'tap'], [s.mal, 'mål'], [s.poeng, 'poeng']]
        .map(([t, n]) => `<div><b>${esc(String(t))}</b><span>${n}</span></div>`).join('')}</div></section>`;
  }
  if (r?.cuper?.length) {
    html += `<section class="seksjon"><h2 class="h3">Cupene</h2><div class="liste">${r.cuper.map(([klasse, merke, navn, plass, tekst]) =>
      `<div class="rad"><span class="medalje ${esc(klasse)}" aria-hidden="true">${esc(merke)}</span><span class="rad-tekst"><span class="rad-tittel">${esc(navn)} · ${esc(plass)}</span><span class="rad-under">${esc(tekst)}</span></span></div>`).join('')}</div></section>`;
  }
  let g = {};
  try { g = JSON.parse(L.sider['sesong-bilder']?.body || '{}'); } catch { g = {}; }
  const kapitler = (Array.isArray(g.kapitler) ? g.kapitler : []).map((k) => ({ tittel: String(k?.tittel || ''), tekst: String(k?.tekst || ''),
    elementer: (Array.isArray(k?.elementer) ? k.elementer : []).filter((e) => e && (typeof e.bilde === 'string' || (typeof e.video === 'string' && typeof e.plakat === 'string') || (typeof e.lenke === 'string' && kanSpilles(e.lenke)))) }))
    .filter((k) => k.elementer.length);
  for (const k of kapitler) {
    html += `<section class="seksjon"><h2 class="h3">${esc(k.tittel)}</h2>${k.tekst ? `<p class="meta">${esc(k.tekst)}</p>` : ''}${galleri(k.elementer.filter((e) => !e.lenke), (e) => (e.video
      ? `<button type="button" class="feed-media foto galleri-flis video" data-video="${esc(e.video)}" aria-label="Spill av video"><img data-bilde="${esc(e.plakat)}" alt=""><span class="spill-merke" aria-hidden="true">${ikon('spill')}</span></button>`
      : `<div class="feed-media foto galleri-flis"><img data-bilde="${esc(e.bilde)}" alt=""></div>`))}`
      + `${k.elementer.filter((e) => e.lenke).map((e) => videoKort(e.lenke, { tittel: String(e.tittel || k.tittel) })).join('')}</section>`;
  }
  if (r?.kilder) html += `<p class="meta">${esc(r.kilder)}</p>`;
  return {
    html,
    koble: (rot) => monterMedia(rot)
  };
}
