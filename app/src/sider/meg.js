// Meg (C): kortbilde, belastning, høyde, samtykke, innstillinger. Forelder: barnets profil og samtykke.
// Trener: spillere og koder (fra 2.0 inntil videre), innstillinger.
import lag from 'virtual:lag';
import { data, erDemo } from '../data/index.js';
import { esc, initialer } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp, rad } from './felles.js';
import { mindreValgt, settMindreBevegelse } from '../bevegelse.js';
import { stemmePa, settStemme } from '../plass/stemme.js';

const bryter = (id, tittel, under, pa) => `<div class="rad"><span class="rad-tekst"><span class="rad-tittel" id="${id}">${tittel}</span><span class="rad-under">${under}</span></span>
  <button type="button" class="bryter" role="switch" aria-checked="${pa}" aria-labelledby="${id}" data-bryter="${id}"></button></div>`;

export async function vis(ctx) {
  const { meg } = ctx;
  const s = meg.spiller;
  const m = s ? await data.hentMegData(s.id) : null;
  const sum = m ? m.belastning.reduce((a, b) => a + b.min, 0) : 0;
  const maks = m ? Math.max(1, ...m.belastning.map((b) => b.min)) : 1;

  const profil = s ? `<section class="profil" aria-label="Profil">
      <div class="mini-kort" aria-hidden="true">${esc(initialer(s.navn))}${s.nr != null ? `<span class="kort-nr-merke">${esc(s.nr)}</span>` : ''}</div>
      <div class="seksjon">
        <div class="rad-tekst"><span class="h3">${esc(s.navn)}</span><span class="rad-under">${esc([s.posisjon, s.nr != null ? 'nr. ' + s.nr : ''].filter(Boolean).join(', '))}</span></div>
        ${meg.rolle !== 'trener' ? `<div class="brikker"><button type="button" class="knapp sekundar liten" data-bilde>${ikon('kamera', 'ikon-liten')}${meg.rolle === 'forelder' ? 'Fjern bilde' : 'Bytt kortbilde'}</button></div>` : ''}
      </div></section>` : `<section class="profil" aria-label="Profil"><div class="mini-kort" aria-hidden="true">${esc(initialer(meg.navn))}</div>
      <div class="rad-tekst"><span class="h3">${esc(meg.navn)}</span><span class="rad-under">Trener</span></div></section>`;

  const belastning = meg.rolle === 'spiller' && m?.belastning.length ? `<section class="seksjon" aria-labelledby="belastning">
      <div class="seksjon-hode"><h2 class="h3" id="belastning">Belastning denne uka</h2><span class="meta">${sum} min</span></div>
      <div class="liste"><div class="rad"><div class="belastning rad-tekst" role="img" aria-label="Minutter per dag: ${esc(m.belastning.map((b) => `${b.dag} ${b.min || 'hvile'}`).join(', '))}">
        ${m.belastning.map((b) => `<div class="belastning-dag">${b.min ? `<i data-h="${Math.round(b.min / maks * 100)}"></i><b>${b.min}</b>` : '<i class="tom"></i><b>&nbsp;</b>'}<small>${esc(b.dag)}</small></div>`).join('')}
      </div></div></div></section>` : '';

  const kropp = m && meg.rolle !== 'trener' ? `<nav class="liste" aria-label="Kropp og samtykke">
      ${m.hoyde ? rad('#/meg', 'hoyde', `Høyde ${String(m.hoyde.cm).replace('.', ',')} cm`, `Målt ${m.hoyde.dato}, ${m.hoyde.endring}`) : ''}
      ${m.samtykke ? rad('#/meg', 'skjold', 'Samtykke til bilde', m.samtykke.tekst, m.samtykke.status === 'ok' ? '<span class="merke ok">Ja</span>' : '<span class="merke varsel">Venter</span>') : ''}
    </nav>` : '';

  const trener = meg.rolle === 'trener' ? `<nav class="liste" aria-label="Laget">
      ${rad('#/utvikling', 'utvikling', 'Spillerne', 'Kort, prioriteringer og kommentarer')}
      ${rad('#/meg', 'las', 'Koder og innstillinger for laget', 'Bruk 2.0-appen inntil videre')}</nav>` : '';

  const demo = erDemo ? `<section class="demo-bar" aria-labelledby="demo-tittel">
      <h2 class="tavle-etikett" id="demo-tittel">Demo: vis appen som</h2>
      <div class="segment" role="group" aria-label="Rolle">${['spiller', 'forelder', 'trener'].map((r) =>
        `<button type="button" data-rolle="${r}" aria-pressed="${meg.rolle === r}">${r[0].toUpperCase() + r.slice(1)}</button>`).join('')}</div>
      <button type="button" class="knapp tekst" data-nullstill>Nullstill demoen</button>
      <p class="meta">Oppdiktede data, lagres bare på denne enheten.</p></section>` : '';

  const html = topp('Meg', lag.navn) + profil + belastning + kropp + trener
    + `<section class="seksjon" aria-labelledby="innst"><h2 class="h3" id="innst">Innstillinger</h2><div class="liste">
        ${bryter('b-stemme', 'Stemme i demoene', 'Treneren forklarer øvelsen', stemmePa())}
        ${bryter('b-bevegelse', 'Mindre bevegelse', 'Følger telefonen, kan slås på her', mindreValgt())}
        ${erDemo ? '' : '<button type="button" class="rad knapp-rad" data-logg-ut><span class="rad-tekst"><span class="rad-tittel">Logg ut</span></span></button>'}
      </div></section>`
    + '<p class="meta" data-melding aria-live="polite"></p>' + demo;

  return {
    html,
    koble: (rot) => {
      rot.querySelectorAll('[data-h]').forEach((el) => el.style.setProperty('--h', el.dataset.h));
      rot.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-bryter]');
        if (b) {
          const pa = b.getAttribute('aria-checked') !== 'true';
          b.setAttribute('aria-checked', String(pa));
          if (b.dataset.bryter === 'b-stemme') settStemme(pa); else settMindreBevegelse(pa);
          return;
        }
        if (e.target.closest('[data-bilde]')) {
          // TODO: bildevalg (beskjæres til kortformat, kryptert lagring, bare med samtykke) kommer.
          rot.querySelector('[data-melding]').textContent = 'Bilder kommer når samtykke og kryptert lagring er klart.';
          return;
        }
        if (e.target.closest('[data-logg-ut]')) return ctx.loggUt();
        const r = e.target.closest('[data-rolle]');
        if (r) { data.settDemoRolle(r.dataset.rolle); return ctx.oppfrisk(); }
        if (e.target.closest('[data-nullstill]')) { data.nullstillDemo(); localStorage.removeItem('lagappen-' + lag.id + '-sett-runde'); return ctx.oppfrisk(); }
      });
    }
  };
}
