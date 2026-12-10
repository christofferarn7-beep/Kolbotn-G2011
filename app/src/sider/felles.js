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
