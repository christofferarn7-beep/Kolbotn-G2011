// I dag (C): det viktigste først. Spiller: logg økta, neste økt med oppmøte, ukens fokus, beskjed.
// Forelder: neste økt og beskjeder. Trener: neste økt, hvem har logget og varsler.
import { data } from '../data/index.js';
import { esc, langDato } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp, kommentar, rad } from './felles.js';

export async function vis(ctx) {
  const d = await data.hentIDag();
  const rolle = ctx.meg.rolle;
  const html = topp('I dag', langDato(new Date()), { logo: true })
    + (rolle === 'spiller' && d.ikkeLogget ? `<section class="logg" aria-labelledby="logg">
        <div class="logg-hode"><span class="rad-ikon">${ikon('klokke')}</span><div class="rad-tekst">
          <h2 class="rad-tittel" id="logg">${esc(d.ikkeLogget.tittel)}</h2>
          <span class="rad-under">Belastning, minutter, smerter og bra/bedre. Tar ett minutt.</span></div></div>
        <button type="button" class="knapp primar hel" data-logg>Logg økta</button>
        <p class="meta" data-logg-tekst aria-live="polite"></p></section>` : '')
    + (rolle === 'trener' && d.lagstatus ? `<section class="logg" aria-labelledby="lagstatus">
        <div class="logg-hode"><span class="rad-ikon">${ikon('sjekk')}</span><div class="rad-tekst">
          <h2 class="rad-tittel" id="lagstatus">${d.lagstatus.logget} av ${d.lagstatus.av} har logget siste økt</h2>
          ${d.lagstatus.varsler.map((v) => `<span class="rad-under"><span class="merke varsel">Varsel</span> ${esc(v)}</span>`).join('')}</div></div></section>` : '')
    + (d.neste ? `<section class="okt" aria-labelledby="neste">
        <div><p class="okt-type" id="neste">${esc(d.neste.type)}</p><p class="okt-tid">${esc(d.neste.tid)}</p></div>
        <div class="okt-info">
          ${d.neste.sted ? `<span>${ikon('sted', 'ikon-liten')}${esc(d.neste.sted)}</span>` : ''}
          ${d.neste.info ? `<span>${ikon('klokke', 'ikon-liten')}${esc(d.neste.info)}</span>` : ''}
        </div>
        ${rolle === 'spiller' ? `<div class="valg-par" role="group" aria-label="Oppmøte">
          <button type="button" class="valg" data-oppmote="ja" aria-pressed="false">${ikon('sjekk', 'ikon-liten')}Kommer</button>
          <button type="button" class="valg" data-oppmote="nei" aria-pressed="false">Kommer ikke</button></div>` : ''}
      </section>` : '<section class="tavle"><p>Ingen økter de neste dagene.</p></section>')
    + (rolle === 'spiller' && d.ukefokus ? `<section class="fokus-blokk" aria-labelledby="ukefokus">
        <div class="seksjon-hode"><h2 class="h3" id="ukefokus">Ukens fokus</h2><span class="kode liten">${esc(d.ukefokus.kode)}</span></div>
        <p>${esc(d.ukefokus.tekst)}</p><a class="meta" href="#/trening">${esc(d.ukefokus.lenke)}</a></section>` : '')
    + kommentar(d.beskjed, 'Fra treneren')
    + (d.kommer.length ? `<nav class="liste" aria-label="Kommer">${d.kommer.map((k) => rad('#/kalender', 'ball', k.tittel, k.under)).join('')}</nav>` : '');

  return {
    html,
    koble: (rot) => {
      rot.querySelectorAll('[data-oppmote]').forEach((b) => b.addEventListener('click', () => {
        // TODO: oppmøte lagres i 2.0-tabellen for svar på økter. Nå bare på skjermen.
        rot.querySelectorAll('[data-oppmote]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }));
      rot.querySelector('[data-logg]')?.addEventListener('click', () => {
        // TODO: «Logg økta»-skuffen (belastning, minutter, smerter, bra/bedre) mot 2.0-tabellen session_logs.
        rot.querySelector('[data-logg-tekst]').textContent = 'Logging kommer i neste steg. Bruk 2.0-appen til da.';
      });
    }
  };
}
