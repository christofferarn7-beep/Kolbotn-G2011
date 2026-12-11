import lag from 'virtual:lag';
import { esc, fil, kortDato } from '../util.js';
import { ikon } from '../ikoner.js';

export function topp(tittel, meta = '', { tilbake = '', tilbakeNavn = '', logo = false } = {}) {
  const h1 = `<h1 class="h1">${esc(tittel)}</h1>`;
  return `<header class="topp"><div class="topp-tekst">
    ${tilbake ? `<div class="topp-rad"><a class="tilbake" href="#/${tilbake}" aria-label="Tilbake til ${esc(tilbakeNavn)}">${ikon('tilbake')}</a>${h1}</div>` : h1}
    ${meta ? `<p class="meta">${esc(meta)}</p>` : ''}</div>
    ${logo ? `<img class="topp-logo" src="${esc(fil(lag.logo))}" alt="${esc(lag.logoAlt)}">` : ''}</header>`;
}

export const kommentar = (k, etikett = 'Trenerens kommentar') => k
  ? `<section class="kommentar" aria-label="${esc(etikett)}">${ikon('kommentar', 'kommentar-ikon')}<div>
      <p>${esc(k.tekst)}</p><p class="hvem">${esc(k.hvem)}, ${esc(/^\d{4}-/.test(k.dato) ? kortDato(k.dato) : k.dato)}</p></div></section>`
  : '';

export const brikker = (prio) => `<ul class="brikker">${prio.map((p) =>
  `<li class="brikke"><span class="kode">${esc(p.kode)}</span>${esc(p.navn)}</li>`).join('')}</ul>`;

export const rad = (href, ikonId, tittel, under, slutt = ikon('chevron', 'chevron')) =>
  `<a class="rad" href="${href}">${ikonId ? `<span class="rad-ikon">${ikon(ikonId)}</span>` : ''}<span class="rad-tekst"><span class="rad-tittel">${esc(tittel)}</span>${under ? `<span class="rad-under">${esc(under)}</span>` : ''}</span>${slutt}</a>`;

export const lesMerke = '<span class="merke noytral les-merke">Bare lese</span>';

/** Trenerens kommentarfelt (treneren setter ingen tall, men kan skrive en kommentar). */
export const kommentarSkjema = (hva, spillerId) => `<form class="tavle" data-kommentar="${esc(hva)}" data-spiller="${esc(spillerId)}">
  <div class="felt"><label class="tavle-etikett" for="komm-${esc(hva)}">Skriv en kommentar</label>
  <textarea class="felt-tekst" id="komm-${esc(hva)}" name="tekst" rows="2" required></textarea></div>
  <p class="lagret" aria-live="polite"></p>
  <button class="knapp sekundar liten" type="submit">Lagre kommentar</button></form>`;

export function kobleKommentar(rot, data, ferdig) {
  rot.querySelectorAll('form[data-kommentar]').forEach((f) => f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tekst = f.tekst.value.trim();
    const status = f.querySelector('.lagret');
    if (!tekst) return;
    status.dataset.tilstand = 'lagrer'; status.textContent = 'Lagrer…';
    try {
      await data.lagreKommentar(f.dataset.spiller, f.dataset.kommentar, tekst);
      ferdig();
    } catch (err) {
      status.dataset.tilstand = 'feil'; status.textContent = err.message;
    }
  }));
}

/** Avkrysningsboks for et fokuspunkt. gjort == null: ikke lagret i databasen, vises uten boks.
 *  Bare spilleren selv kan krysse av (knapp); andre ser en stille boks. */
export function boks(punkt, i, kanEndre) {
  if (punkt.gjort == null) return '';
  const inni = punkt.gjort ? ikon('sjekk', 'ikon-liten') : '';
  if (!kanEndre) return `<span class="boks${punkt.gjort ? ' pa' : ''}" aria-hidden="true">${inni}</span>`;
  return `<button type="button" class="boks${punkt.gjort ? ' pa' : ''}" data-avkryss="${i}" aria-pressed="${punkt.gjort}" aria-label="${esc(punkt.tekst)}">${inni}</button>`;
}

/** Kobler boksene til lagring. Endrer med en gang, angrer hvis lagringen feiler. */
export function kobleAvkrysning(rot, data, liste, status, etter = () => {}) {
  rot.querySelectorAll('[data-avkryss]').forEach((k) => k.addEventListener('click', async () => {
    const punkt = liste[Number(k.dataset.avkryss)];
    const vis = (gjort) => { k.classList.toggle('pa', gjort); k.setAttribute('aria-pressed', String(gjort)); k.innerHTML = gjort ? ikon('sjekk', 'ikon-liten') : ''; };
    const ny = !punkt.gjort;
    vis(ny);
    k.disabled = true;
    try {
      await data.lagreAvkrysning(punkt.mal, ny);
      punkt.gjort = ny;
      etter();
      if (status) { status.dataset.tilstand = 'ok'; status.textContent = 'Lagret'; }
    } catch (err) {
      vis(punkt.gjort);
      if (status) { status.dataset.tilstand = 'feil'; status.textContent = err.message; }
    } finally { k.disabled = false; }
  }));
}
