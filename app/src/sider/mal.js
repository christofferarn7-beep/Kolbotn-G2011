// Periodemål (2.0 goals, #/mal og «Mine mål» på Meg), nå under Utvikling: utvikling/mal?id= | ?periode= | ?spiller=.
// Maks 3 mål per periode. Spilleren evaluerer (status, hvordan det gikk) til 14 dager etter perioden. Treneren kommenterer.
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { topp } from './felles.js';
import { settBeskjed, kobleSkjema, kobleHandling, skjemaFeil, param } from './lag-felles.js';
import { MAL_STATUS, apnePerioder, periodeTittel, periodeNavn, periodeKortTekst, dagerSiden, tekstFelt } from '../lag/hjelp.js';

const statusMerke = (s) => {
  const st = MAL_STATUS[s] || MAL_STATUS.aktiv;
  return `<span class="merke ${s === 'nådd' ? 'ok' : s === 'ikke_nådd' ? 'varsel' : 'noytral'}">${esc(st.navn)}</span>`;
};
const kanEvaluere = (L, periodeId) => { const p = L.perioder.find((x) => x.id === periodeId); return !!p && dagerSiden(p.end_date) <= 14; };

/** Ett mål. Spilleren og treneren ser det samme; treneren kan kommentere direkte. */
export function malBlokk(m, lenke, kommentar) {
  return `<div class="mal-blokk"><div class="seksjon-hode"><p class="rad-tittel">${esc(m.goal)}</p>${statusMerke(m.status)}</div>
    ${m.how ? `<p class="meta">Slik: ${esc(m.how)}</p>` : ''}${m.reflection ? `<p class="meta">Hvordan det gikk: ${esc(m.reflection)}</p>` : ''}
    ${m.coach_comment && !kommentar ? `<p class="trener-kommentar"><b>Trener:</b> ${esc(m.coach_comment)}</p>` : ''}
    ${kommentar ? `<form class="skjema" data-skjema="trenerkommentar" novalidate><input type="hidden" name="id" value="${esc(m.id)}">
      <div class="felt"><label for="k-${esc(m.id)}">Kommentar fra trener</label><textarea class="inndata" id="k-${esc(m.id)}" name="kommentar" maxlength="400" rows="2">${esc(m.coach_comment || '')}</textarea></div>
      ${skjemaFeil}<button class="knapp sekundar liten" type="submit">Lagre kommentar</button></form>` : ''}
    ${lenke ? `<a class="knapp tekst" href="${esc(lenke)}">Endre</a>` : ''}</div>`;
}

/** «Mine mål» (spilleren) eller målene til én spiller (treneren). */
export function malSeksjon(L, mal, spillerId, trener) {
  const apne = apnePerioder(L.perioder);
  const egne = mal.filter((m) => m.player_id === spillerId || !trener);
  let html = `<section class="seksjon" aria-labelledby="mal-${esc(spillerId)}"><h2 class="h3" id="mal-${esc(spillerId)}">${trener ? 'Periodemål' : 'Mine mål'}</h2>`;
  if (!apne.length) html += '<p class="tomt-tekst">Ingen periode å sette mål for akkurat nå.</p>';
  apne.forEach((p, i) => {
    const her = egne.filter((m) => m.period_id === p.id);
    if (i > 0 && !her.length && !trener) return;
    const pn = periodeNavn(p);
    html += `<div class="tavle"><h3 class="tavle-etikett">${esc(pn.kort + ' · ' + pn.navn)}</h3><p class="meta">${esc(periodeKortTekst(p))}${p.focus ? ' · Fokus: ' + esc(p.focus) : ''}</p>
      ${her.length ? her.map((m) => malBlokk(m, '#/utvikling/mal?id=' + encodeURIComponent(m.id), trener)).join('')
        : `<p>${trener ? 'Ingen mål ennå.' : 'Ingen mål ennå. Velg én til tre ting du vil bli bedre på i perioden.'}</p>`}
      ${her.length < 3 ? `<a class="knapp primar liten" href="#/utvikling/mal?periode=${esc(encodeURIComponent(p.id))}${trener ? '&spiller=' + esc(encodeURIComponent(spillerId)) : ''}">Nytt mål</a>` : ''}</div>`;
  });
  const tidligere = egne.filter((m) => !apne.some((p) => p.id === m.period_id));
  if (tidligere.length) {
    const perioder = [...new Set(tidligere.map((m) => m.period_id))];
    html += `<details class="tavle"${perioder.some((id) => kanEvaluere(L, id)) && !trener ? ' open' : ''}><summary class="knapp tekst">Tidligere mål (${tidligere.length})</summary>
      ${perioder.map((id) => `<p class="tavle-etikett">${esc(periodeTittel(L.perioder, id))}</p>${kanEvaluere(L, id) && !trener ? '<p class="meta">Perioden er over. Gi hvert mål en status og skriv kort hvordan det gikk.</p>' : ''}
        ${tidligere.filter((m) => m.period_id === id).map((m) => malBlokk(m, kanEvaluere(L, id) || trener ? '#/utvikling/mal?id=' + encodeURIComponent(m.id) : null, false)).join('')}`).join('')}</details>`;
  }
  return html + '</section>';
}

export function kobleKommentarer(rot, ctx) {
  kobleSkjema(rot, 'trenerkommentar', async (d) => {
    await data.kommenterMal(d.id, tekstFelt(d.kommentar));
    settBeskjed('Kommentaren er lagret.');
    ctx.oppfrisk();
  });
}

export async function vis(ctx) {
  const { L, meg } = ctx;
  const trener = meg.rolle === 'trener';
  if (meg.rolle === 'forelder') return { html: topp('Mål', '', { tilbake: 'utvikling', tilbakeNavn: 'Utvikling' }) + '<p class="brod-2">Spilleren setter målene sine selv.</p>' };
  const kilde = trener ? L.trener?.mal || [] : L.mal || [];
  const id = param('id');
  const m = id ? kilde.find((x) => x.id === id) : null;
  const spillerId = m ? m.player_id : trener ? param('spiller') : meg.spiller?.id;
  const apne = apnePerioder(L.perioder);
  const periodeId = m ? m.period_id : param('periode') || apne[0]?.id || '';
  const periode = L.perioder.find((p) => p.id === periodeId);
  const tilbakeRute = trener ? 'utvikling/spiller/' + encodeURIComponent(spillerId || '') : 'utvikling';
  const spillerNavn = trener ? L.trener?.spillere.find((s) => s.id === spillerId)?.full_name || '' : '';
  const hode = topp(m ? 'Endre mål' : 'Nytt mål', [periode ? periodeTittel(L.perioder, periode.id) : 'Periodemål', spillerNavn].filter(Boolean).join(' · '), { tilbake: tilbakeRute, tilbakeNavn: 'Tilbake' });
  if ((id && !m) || !periode || (trener && !spillerId)) return { html: hode + '<section class="tavle"><p>Fant ikke målet eller perioden.</p></section>' };
  const aapen = apne.some((p) => p.id === periode.id);
  if (!trener && !m && !aapen) return { html: hode + '<section class="tavle"><p>Perioden er over. Du kan sette mål for perioden nå og den neste.</p></section>' };
  if (!trener && m && !aapen && !kanEvaluere(L, periode.id)) return { html: hode + `<section class="tavle">${malBlokk(m, null, false)}</section><p class="meta">Perioden er over, så målet kan ikke endres lenger.</p>` };
  if (!m && kilde.filter((x) => x.player_id === spillerId && x.period_id === periode.id).length >= 3) {
    return { html: hode + '<section class="tavle"><p>Det er allerede tre mål i denne perioden. Endre eller slett et av dem først.</p></section>' };
  }
  const v = m || {};
  const html = hode
    + (periode.focus ? `<section class="tavle"><h2 class="tavle-etikett">Periodens fokus</h2><p>${esc(periode.focus)}</p>
      <p class="meta">Et godt mål er noe treneren kan se på trening og i kamp. For eksempel: «Bruke svak fot i pasningsøvelser og småbanespill».</p></section>` : '')
    + `<form class="skjema tavle" data-skjema="mal" novalidate><input type="hidden" name="id" value="${esc(v.id || '')}">
      <div class="felt"><label for="mmal">${trener ? 'Målet' : 'Hva vil du bli bedre på?'}</label><textarea class="inndata" id="mmal" name="mal" maxlength="160" rows="2" placeholder="F.eks. scanne før jeg får ballen">${esc(v.goal || '')}</textarea></div>
      <div class="felt"><label for="mhvordan">Slik jobber ${trener ? 'spilleren' : 'jeg'} med det</label><textarea class="inndata" id="mhvordan" name="hvordan" maxlength="240" rows="3">${esc(v.how || '')}</textarea></div>
      ${m ? `<fieldset class="felt"><legend class="tavle-etikett">Status</legend><div class="boks-rad">${Object.entries(MAL_STATUS).map(([k, s]) =>
        `<label class="valg-boks"><input type="radio" name="status" value="${esc(k)}"${v.status === k ? ' checked' : ''}><span>${esc(s.navn)}</span></label>`).join('')}</div></fieldset>
      <div class="felt"><label for="mrefl">Hvordan gikk det?</label><textarea class="inndata" id="mrefl" name="refleksjon" maxlength="300" rows="3">${esc(v.reflection || '')}</textarea></div>` : ''}
      ${trener ? `<div class="felt"><label for="mkomm">Kommentar fra trener</label><textarea class="inndata" id="mkomm" name="kommentar" maxlength="400" rows="3">${esc(v.coach_comment || '')}</textarea></div>`
        : v.coach_comment ? `<p class="trener-kommentar"><b>Trener:</b> ${esc(v.coach_comment)}</p>` : ''}
      ${skjemaFeil}<button class="knapp primar hel" type="submit">Lagre målet</button></form>`
    + (m && (trener || aapen) ? `<button type="button" class="knapp tekst" data-handling="slett-mal" data-id="${esc(m.id)}">Slett målet</button>` : '');
  return {
    html,
    koble: (rot) => {
      kobleSkjema(rot, 'mal', async (d) => {
        const tekst = tekstFelt(d.mal);
        if (!tekst || tekst.length < 3) throw new Error('Skriv målet med noen få ord.');
        const kropp = { goal: tekst, how: tekstFelt(d.hvordan) };
        if (d.id) {
          if (MAL_STATUS[d.status]) kropp.status = d.status;
          kropp.reflection = tekstFelt(d.refleksjon);
        } else {
          kropp.period_id = periode.id;
          if (trener) kropp.player_id = spillerId;
        }
        if (trener) kropp.coach_comment = tekstFelt(d.kommentar);
        await data.lagreMal(d.id || null, kropp);
        settBeskjed('Målet er lagret.');
        ctx.gaTil(tilbakeRute);
      });
      kobleHandling(rot, 'slett-mal', async (d) => { await data.slettMal(d.id); settBeskjed('Målet er slettet.'); ctx.gaTil(tilbakeRute); }, 'Slette målet?');
    }
  };
}
