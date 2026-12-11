// Felles mediekomponent (bot 7): video fra YouTube/TikTok/Vimeo/Instagram og lagets krypterte bilder/video.
// Brukes av feeden på I dag, Treningsbanken, Spillmodellen og Sesongen.
//
// Personvern og fart: ingenting lastes fra YouTube/TikTok før brukeren trykker. Før det vises bare et
// miniatyrbilde (YouTube: i.ytimg.com, i CSP-ens img-src) eller en plakat med tittelen. Ved trykk byttes
// knappen ut med en iframe (youtube-nocookie.com, tiktok.com/embed/v2, …), som må stå i CSP-ens frame-src.
// Domenene står i lagets oppsettfil (lag/<id>.json, «csp»), ikke her. Ingen tredjeparts-skript i appen.
import lag from 'virtual:lag';
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';
import { kildeFor, erVideo } from '../lag/feed.js';
import './media.css';

// Linje som bare er en videolenke, eventuelt med «**Video:**» eller «**Lenke:**» foran (markdown fra sider-tabellen).
const VIDEOLINJE = /^\s*(?:[-*]\s*)?(?:\*\*(?:Video|Lenke):\*\*\s*)?(https?:\/\/[^\s<>"')]+)\s*$/i;

// Bare opphav som står i lagets CSP brukes. Mangler et (f.eks. et nytt lag uten «csp»), blir videoen en lenke ut
// i stedet for en spiller som CSP-en ville stoppet.
const iCsp = (adresse, liste) => !!adresse && (liste || []).some((o) => adresse.startsWith(o + '/'));
function kilde(url) {
  const k = kildeFor(url);
  return { ...k, innbygg: iCsp(k.innbygg, lag.media?.frame) ? k.innbygg : null, bilde: iCsp(k.bilde, lag.media?.img) ? k.bilde : null };
}

/** Kan lenken spilles inne i appen? */
export const kanSpilles = (url) => !!(url && kilde(url).innbygg);

/**
 * Videokort som HTML. Lenker som kan bygges inn blir en «trykk for å spille»-knapp; andre videolenker blir
 * en plakat som åpner lenken ute. Annet enn video gir ''.
 * valg.tittel: hva videoen viser (brukes i knappens og iframens navn).
 * valg.bildetekst: false i feeden, der kortet har egen tekst og lenke ut.
 */
export function videoKort(url, { tittel = '', bildetekst = true } = {}) {
  if (!url) return '';
  const k = kilde(url);
  if (!erVideo(k)) return '';
  const navn = tittel || 'Video fra ' + k.navn;
  const ut = ` href="${esc(url)}" target="_blank" rel="noopener noreferrer"`;
  const inni = `<span class="feed-plakat media-plakat">${esc(navn)}</span>`
    + (k.bilde ? `<img src="${esc(k.bilde)}" alt="" width="480" height="360" loading="lazy" decoding="async" data-plakat>` : '')
    + `<span class="media-kilde" aria-hidden="true">${esc(k.navn)}</span>`
    + `<span class="spill-merke" aria-hidden="true">${k.innbygg ? ikon('spill') : ikon('chevron')}</span>`;
  const klasse = `feed-media media-spill ${esc(k.type)} ${esc(k.format || 'bred')}`;
  const flate = k.innbygg
    ? `<button type="button" class="${klasse}" data-innbygg="${esc(k.innbygg)}" data-kilde="${esc(k.type)}" data-tittel="${esc(navn)}" aria-label="Spill av: ${esc(navn)} (${esc(k.navn)})">${inni}</button>`
    : `<a class="${klasse}"${ut} aria-label="Åpne i ${esc(k.navn)}: ${esc(navn)}">${inni}</a>`;
  if (!bildetekst) return flate;
  return `<figure class="media-video">${flate}<figcaption class="media-tekst">`
    + `<a class="feed-lenke"${ut}>Åpne i ${esc(k.navn)} ›</a></figcaption></figure>`;
}

/**
 * Trekker videolenker ut av en markdown-tekst (linjer som bare er en lenke). Gir { tekst, urler }.
 * Lenker som ikke er video blir stående i teksten.
 */
export function videoerITekst(tekst) {
  const urler = [];
  const rest = String(tekst || '').split('\n').filter((linje) => {
    const m = linje.match(VIDEOLINJE);
    if (m && erVideo(kildeFor(m[1]))) { urler.push(m[1]); return false; }
    return true;
  });
  return { tekst: rest.join('\n').trim(), urler };
}

/** Flere videoer etter hverandre (f.eks. under en fase i spillmodellen). */
export const videoListe = (urler, tittel) => (urler.length
  ? `<div class="media-liste">${urler.map((u, i) => videoKort(u, { tittel: urler.length > 1 ? `${tittel} (${i + 1})` : tittel })).join('')}</div>` : '');

// Bare én innebygd spiller om gangen: starter du en ny, går den forrige tilbake til plakaten (stopper lyden).
let aktiv = null;

// Korte TikTok-delelenker (vm.tiktok.com/…) har ingen video-id. TikToks oEmbed gir id-en (krever
// https://www.tiktok.com i csp.connect). Går det ikke, åpnes lenken utenfor appen som før.
const KORT = 'https://www.tiktok.com/embed/v2/?kort=';
async function losTikTok(knapp) {
  const original = decodeURIComponent(knapp.dataset.innbygg.slice(KORT.length));
  try {
    if (!(lag.media?.connect || []).includes('https://www.tiktok.com')) throw new Error('ingen tilgang');
    const svar = await fetch('https://www.tiktok.com/oembed?url=' + encodeURIComponent(original), { referrerPolicy: 'no-referrer', credentials: 'omit' });
    const id = String((await svar.json()).embed_product_id || '');
    if (!/^\d{8,25}$/.test(id)) throw new Error('fant ikke videoen');
    knapp.dataset.innbygg = 'https://www.tiktok.com/embed/v2/' + id + '?lang=nb-NO';
    return true;
  } catch {
    window.open(original, '_blank', 'noopener');
    return false;
  }
}

async function spill(knapp) {
  if (knapp.dataset.innbygg.startsWith(KORT)) {
    knapp.setAttribute('aria-busy', 'true');
    const ok = await losTikTok(knapp);
    knapp.removeAttribute('aria-busy');
    if (!ok) return;
  }
  if (aktiv && aktiv.ramme.isConnected) aktiv.ramme.replaceWith(aktiv.knapp);
  const f = document.createElement('iframe');
  f.src = knapp.dataset.innbygg;
  f.title = (knapp.dataset.tittel || 'Video') + ' – videospiller';
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  // Appen sender ingen referrer (index.html). YouTube krever opphavet for å spille innebygd (ellers feil 153),
  // så YouTube får bare opphavet (ingen sti). De andre får ingenting.
  f.referrerPolicy = knapp.dataset.kilde === 'youtube' ? 'strict-origin' : 'no-referrer';
  f.className = 'feed-ramme ' + [...knapp.classList].filter((c) => ['bred', 'staaende', 'insta', 'tiktok', 'youtube', 'vimeo', 'instagram'].includes(c)).join(' ');
  knapp.replaceWith(f);
  aktiv = { ramme: f, knapp };
  f.focus(); // tastaturet står ikke igjen på en knapp som er borte
}

function plakatFeil(img) {
  img.closest('.media-spill')?.classList.add('uten-plakat');
  img.remove();
}

/**
 * Kobler alt media i rot: dekrypterer lagets bilder (img[data-bilde]), spiller krypterte videoer ([data-video])
 * og bygger inn eksterne videoer ved trykk ([data-innbygg]). Trygt å kalle flere ganger.
 */
export function monterMedia(rot) {
  rot.querySelectorAll('img[data-bilde]:not([data-montert])').forEach((img) => {
    img.dataset.montert = '1';
    const boks = img.closest('.feed-media');
    data.hentBilde(img.dataset.bilde).then((b) => {
      if (b) { img.src = b.url; img.alt = b.alt; boks?.classList.add('lastet'); } else boks?.classList.add('feil');
    }).catch(() => boks?.classList.add('feil'));
  });
  rot.querySelectorAll('img[data-plakat]:not([data-montert])').forEach((img) => {
    img.dataset.montert = '1';
    // YouTube svarer med et grått 120×90-bilde når miniatyren mangler; da viser vi tittelen i stedet.
    const sjekk = () => { if (img.naturalWidth && img.naturalWidth <= 120) plakatFeil(img); };
    img.addEventListener('error', () => plakatFeil(img));
    if (img.complete) sjekk(); else img.addEventListener('load', sjekk);
  });
  rot.querySelectorAll('[data-innbygg]:not([data-montert])').forEach((k) => {
    k.dataset.montert = '1';
    k.addEventListener('click', () => spill(k));
  });
  rot.querySelectorAll('[data-video]:not([data-montert])').forEach((k) => {
    k.dataset.montert = '1';
    k.addEventListener('click', async () => {
      k.disabled = true;
      k.setAttribute('aria-busy', 'true');
      const v = await data.hentBilde(k.dataset.video).catch(() => null);
      if (!v) { k.disabled = false; k.removeAttribute('aria-busy'); k.classList.add('feil'); return; }
      const el = document.createElement('video');
      el.src = v.url; el.controls = true; el.autoplay = true; el.playsInline = true; el.className = 'galleri-video';
      el.setAttribute('aria-label', v.alt || k.getAttribute('aria-label') || 'Video');
      k.replaceWith(el);
      el.focus();
    });
  });
}
