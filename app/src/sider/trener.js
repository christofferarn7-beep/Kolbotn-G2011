// Trenerverktøy (2.0 #/trener), under Meg: meg/trener. Ny konto og nytt passord (koder i invites), aktive koder,
// logg fra økter, annen belastning i dag, spillerne med konto/samtykke/vekstsone, og vekstsonene med tiltak.
import lag from 'virtual:lag';
import { data } from '../data/index.js';
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp } from './felles.js';
import { beskjedHtml, settBeskjed, kobleSkjema, kobleHandling, skjemaFeil, harModul } from './lag-felles.js';
import {
  ROLLE_NAVN, POSISJON_NAVN, SONE, SONE_REKKEFOLGE, LOGG_TYPER, KAL_KATEGORI, BELASTNING_KAT, DAG_MS, dagInfo, sluttTid, idagStr, datoFraStr,
  datoUtenAar, osloDatoStr, medFortegn, visKode, invitasjonTekst, snitt, desimal, apnePerioder
} from '../lag/hjelp.js';

let kodeResultat = null;

export async function vis(ctx) {
  const { L, meg } = ctx;
  const tilbake = { tilbake: 'meg', tilbakeNavn: 'Meg' };
  if (meg.rolle !== 'trener' || !L.trener) return { html: topp('Trener', '', tilbake) + '<p class="brod-2">Bare for trenere.</p>' };
  const t = L.trener;
  const navn = (id) => t.spillere.find((s) => s.id === id)?.full_name || 'Ukjent spiller';
  const profilNavn = (id) => t.profiler.find((p) => p.id === id)?.full_name || 'Ukjent';
  const gjelder = (k) => (k.purpose === 'nytt_passord' ? 'Nytt passord: ' + profilNavn(k.user_id)
    : k.role === 'spiller' ? 'Spiller: ' + navn(k.player_id)
      : k.role === 'forelder' ? `Forelder: ${k.full_name || ''} (til ${navn(k.player_id)})` : 'Trener: ' + (k.full_name || ''));
  const aktive = t.spillere.filter((s) => s.active);
  const harKonto = new Set(t.profiler.filter((p) => p.role === 'spiller').map((p) => p.player_id));
  const naa = Date.now();

  let html = topp('Trenerverktøy', 'Bare for trenere', tilbake) + beskjedHtml();
  if (kodeResultat) {
    html += `<section class="okt"><p class="okt-type">Ny kode</p><p class="okt-tid kode-stor">${esc(visKode(kodeResultat.kode))}</p><p>${esc(kodeResultat.gjelder)}. Gjelder i 14 dager.</p></section>
      <section class="tavle"><div class="felt"><label for="kodetekst">Melding du kan sende på SMS eller i lagets kanal</label><textarea class="inndata" id="kodetekst" readonly rows="5">${esc(kodeResultat.tekst)}</textarea></div>
      <div class="knapper-rad"><button type="button" class="knapp primar" data-handling="kopier">Kopier meldingen</button><button type="button" class="knapp tekst" data-handling="lukk-kode">Ferdig</button></div></section>`;
  }

  // Se appen som en spiller eller en forelder: samme sider med deres data, uten å kunne lagre noe.
  const forelderValg = t.lenker.map((l) => ({ l, p: t.profiler.find((p) => p.id === l.parent_id), s: aktive.find((x) => x.id === l.player_id) }))
    .filter((x) => x.p && x.s).sort((a, b) => a.s.full_name.localeCompare(b.s.full_name, 'nb'));
  html += `<section class="tavle" aria-labelledby="se-som"><h2 class="tavle-etikett" id="se-som">Se appen som spiller</h2>
    <p class="meta">Se appen slik en spiller eller forelder ser den, med deres data. Du kan ikke lagre noe mens du ser som en annen.</p>
    <form class="skjema" data-skjema="se-som" novalidate>
      <div class="felt"><label for="somvalg">Hvem</label><select class="inndata" id="somvalg" name="hvem"><option value="">Velg spiller eller forelder</option>
        <optgroup label="Spillere">${aktive.map((s) => `<option value="spiller:${esc(s.id)}">${esc(s.full_name)}</option>`).join('')}</optgroup>
        ${forelderValg.length ? `<optgroup label="Foreldre">${forelderValg.map(({ l, p, s }) => `<option value="forelder:${esc(l.player_id)}:${esc(p.id)}">En forelder til ${esc(s.full_name.split(' ')[0])} (${esc(p.full_name || '')})</option>`).join('')}</optgroup>` : ''}
      </select></div>
      ${skjemaFeil}<button class="knapp sekundar" type="submit">Se appen som denne</button></form></section>`;

  html += `<section class="tavle"><h2 class="tavle-etikett">Ny konto</h2><p class="meta">Lag en kode og send den til personen. Koden gjelder i 14 dager. Spiller: velg spilleren. Forelder: velg barnet og skriv forelderens navn. Trener: skriv navnet.</p>
    <form class="skjema" data-skjema="ny-kode" novalidate>
      <div class="felt"><label for="krolle">Rolle</label><select class="inndata" id="krolle" name="rolle"><option value="spiller">Spiller</option><option value="forelder">Forelder</option><option value="trener">Trener</option></select></div>
      <div class="felt"><label for="kspiller">Spiller</label><select class="inndata" id="kspiller" name="spiller"><option value="">Velg spiller</option>${aktive.map((s) => `<option value="${esc(s.id)}">${esc(s.full_name)}${harKonto.has(s.id) ? ' (har konto)' : ''}</option>`).join('')}</select></div>
      <div class="felt"><label for="knavn">Navn på forelder eller trener</label><input id="knavn" name="navn" autocomplete="off"></div>
      ${skjemaFeil}<button class="knapp primar" type="submit">Lag kode</button></form></section>
    <section class="tavle"><h2 class="tavle-etikett">Nytt passord</h2><p class="meta">Lag en kode til noen som har glemt passordet.</p>
    <form class="skjema" data-skjema="passord-kode" novalidate>
      <div class="felt"><label for="kbruker">Hvem</label><select class="inndata" id="kbruker" name="bruker"><option value="">Velg person</option>${t.profiler.map((p) => `<option value="${esc(p.id)}">${esc(p.full_name)} (${esc((ROLLE_NAVN[p.role] || p.role).toLowerCase())})</option>`).join('')}</select></div>
      ${skjemaFeil}<button class="knapp sekundar" type="submit">Lag kode</button></form></section>`;

  // Logg fra økter de siste 14 dagene
  const okter = L.hendelser.filter((h) => LOGG_TYPER.includes(h.kind) && h.status !== 'avlyst' && new Date(h.starts_at).getTime() <= naa && sluttTid(h).getTime() >= naa - 14 * DAG_MS)
    .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at));
  const medSamtykke = aktive.filter((s) => t.samtykker.some((c) => c.player_id === s.id && !c.withdrawn_at)).length;
  html += `<section class="seksjon"><h2 class="h3">Logg fra økter</h2>${okter.length ? `<nav class="liste">${okter.map((h) => {
    const d = dagInfo(h.starts_at);
    const lg = t.logger.filter((l) => l.event_id === h.id);
    const smerter = lg.filter((l) => l.pain !== 'nei').length;
    const opps = lg.length ? 'snitt ' + desimal(snitt(lg.map((l) => l.rpe))) + (smerter ? ' · ' + smerter + ' med smerter' : '') : 'Ingen har logget';
    return `<a class="rad" href="#/i-dag/okt?id=${esc(encodeURIComponent(h.id))}"><span class="dag-merke"><b>${esc(d.kort)}</b>${esc(d.dato)}</span>
      <span class="rad-tekst"><span class="rad-tittel">${lg.length} av ${medSamtykke} har logget</span><span class="rad-under">${esc(opps)}</span></span>${ikon('chevron', 'chevron')}</a>`;
  }).join('')}</nav>` : '<p class="tomt-tekst">Etter første økt ser du loggene til spillerne her.</p>'}</section>`;

  // Annen belastning i dag (kroppsøving, annen trening, kamp i spillernes kalender)
  const idag = idagStr();
  const idagNr = datoFraStr(idag).getUTCDay() || 7;
  const tidKort = (x) => (x ? String(x).slice(0, 5).replace(':', '.') : '');
  const iDag = (t.kalender || []).filter((o) => BELASTNING_KAT.includes(o.category) && ((o.weekdays && o.weekdays.includes(idagNr)) || o.on_date === idag))
    .sort((a, b) => tidKort(a.starts).localeCompare(tidKort(b.starts)));
  html += `<section class="seksjon"><div class="seksjon-hode"><h2 class="h3">Annen belastning i dag</h2><a class="knapp tekst" href="#/kalender/oppforing">Legg inn for spillere</a></div>
    ${iDag.length ? `<nav class="liste">${iDag.map((o) => `<a class="rad" href="#/utvikling/spiller/${esc(encodeURIComponent(o.player_id))}"><span class="rad-tekst"><span class="rad-tittel">${esc(navn(o.player_id))}</span>
      <span class="rad-under">${esc(KAL_KATEGORI[o.category].navn + (o.title ? ': ' + o.title : '') + ' · ' + tidKort(o.starts) + (o.ends ? '–' + tidKort(o.ends) : ''))}</span></span>${ikon('chevron', 'chevron')}</a>`).join('')}</nav>`
    : '<p class="tomt-tekst">Ingen har kroppsøving, annen trening eller kamp i kalenderen i dag.</p>'}</section>`;

  // Spillerne
  const soner = new Map(t.soner.map((s) => [s.player_id, s]));
  const apne = apnePerioder(L.perioder);
  html += `<section class="seksjon"><h2 class="h3">Spillere</h2><p class="meta">Trykk på en spiller for mål, ukeplan, logger og høyde.</p><nav class="liste">${aktive.map((s) => {
    const foreldre = t.lenker.filter((l) => l.player_id === s.id).length;
    const samtykke = t.samtykker.some((c) => c.player_id === s.id && !c.withdrawn_at);
    const sone = soner.get(s.id);
    const sk = sone && SONE[sone.sone];
    const mal = t.mal.filter((m) => m.player_id === s.id && apne.some((p) => p.id === m.period_id)).length;
    return `<a class="rad" href="#/utvikling/spiller/${esc(encodeURIComponent(s.id))}"><span class="rad-tekst"><span class="rad-tittel">${esc(s.full_name)}</span>
      <span class="rad-under">${esc([POSISJON_NAVN[s.position] || '', harKonto.has(s.id) ? 'har konto' : 'ingen konto', foreldre + (foreldre === 1 ? ' forelder' : ' foreldre'), mal ? mal + ' mål' : ''].filter(Boolean).join(' · '))}</span></span>
      ${samtykke ? '<span class="merke ok">Samtykke</span>' : '<span class="merke noytral">Uten samtykke</span>'}
      ${sk && sone.sone !== 'mangler' ? `<span class="merke ${sone.sone === 'rød' ? 'varsel' : sone.sone === 'gul' ? 'noytral' : 'ok'}">${esc(sk.navn)}</span>` : ''}</a>`;
  }).join('')}</nav></section>`;

  // Vekstsoner (av med "moduler": { "hoyde": false })
  if (harModul('hoyde')) {
    const malte = t.soner.filter((s) => s.sist_malt);
    html += '<section class="seksjon" id="vekstsoner"><h2 class="h3">Vekstsoner</h2>';
    html += !malte.length ? '<p class="tomt-tekst">Ingen høydemålinger ennå. Sonene vises når spillerne har lagt inn høyden minst to ganger.</p>'
      : `<div class="liste">${malte.slice().sort((a, b) => (SONE_REKKEFOLGE[a.sone] - SONE_REKKEFOLGE[b.sone]) || a.full_name.localeCompare(b.full_name, 'nb')).map((s) => {
        const sk = SONE[s.sone] || SONE.mangler;
        const deler = ['Sist målt ' + datoUtenAar(s.sist_malt)];
        if (s.vekst_siste_mnd != null) deler.push(medFortegn(s.vekst_siste_mnd) + ' cm siste mnd');
        if (s.snitt_per_mnd_3 != null) deler.push(medFortegn(s.snitt_per_mnd_3) + ' cm/mnd snitt 3 mnd');
        return `<div class="rad"><span class="rad-tekst"><span class="rad-tittel">${esc(s.full_name)}</span><span class="rad-under">${esc(deler.join(' · '))}</span></span>
          <span class="merke ${s.sone === 'rød' ? 'varsel' : s.sone === 'gul' ? 'noytral' : 'ok'}">${esc(sk.navn)}</span>${s.maling_forfalt ? '<span class="merke noytral">Måling forfalt</span>' : ''}</div>`;
      }).join('')}</div>`;
    html += `<div class="tavle"><h3 class="tavle-etikett">Tiltak fra skaderisikoplanen</h3><dl class="forklaringsliste">${['rød', 'gul', 'grønn'].map((n) => `<dt>${esc(SONE[n].navn)}</dt><dd>${esc(SONE[n].tiltak)}</dd>`).join('')}</dl>
      <p class="meta">Rød: over 1,0 cm siste måned eller over 0,6 cm per måned i snitt siste tre måneder. Gul: akkurat på en av grensene. Under tre måneders historikk brukes bare siste måned.</p></div></section>`;

  }

  // Aktive koder
  const koder = t.koder.filter((k) => !k.used_at && new Date(k.expires_at).getTime() > naa);
  html += `<section class="seksjon"><h2 class="h3">Aktive koder</h2>${koder.length ? `<div class="liste">${koder.map((k) => `<div class="rad"><span class="rad-tekst"><span class="rad-tittel">${esc(visKode(k.code))}</span>
    <span class="rad-under">${esc(gjelder(k))} · gjelder til ${esc(datoUtenAar(osloDatoStr(new Date(k.expires_at))))}</span></span>
    <button type="button" class="knapp tekst" data-handling="slett-kode" data-kode="${esc(k.code)}">Slett</button></div>`).join('')}</div>` : '<p class="tomt-tekst">Ingen ubrukte koder.</p>'}</section>`;

  const visKodeResultat = (k, type) => { kodeResultat = { kode: k.code, gjelder: gjelder(k), tekst: invitasjonTekst(k.code, type, lag.navn) }; ctx.oppfrisk(); };
  return {
    html,
    koble: (rot) => {
      kobleSkjema(rot, 'ny-kode', async (d) => {
        const rolle = d.rolle;
        if (!ROLLE_NAVN[rolle]) throw new Error('Velg rolle.');
        const kropp = { purpose: 'ny_konto', role: rolle, full_name: null, player_id: null };
        if (rolle === 'spiller' || rolle === 'forelder') {
          if (!d.spiller) throw new Error(rolle === 'spiller' ? 'Velg spilleren.' : 'Velg barnet til forelderen.');
          kropp.player_id = d.spiller;
        }
        if (rolle === 'forelder' || rolle === 'trener') {
          const n = String(d.navn || '').trim();
          if (n.length < 2) throw new Error('Skriv navnet til den som skal ha kontoen.');
          kropp.full_name = n;
        }
        if (rolle === 'spiller' && harKonto.has(d.spiller)) throw new Error('Spilleren har allerede konto. Bruk «Nytt passord» hvis passordet er glemt.');
        visKodeResultat(await data.nyKode(kropp), 'ny');
      });
      kobleSkjema(rot, 'se-som', async (d) => {
        const [rolle, spiller, forelder] = String(d.hvem || '').split(':');
        if (!spiller) throw new Error('Velg en spiller eller en forelder.');
        await ctx.seSom({ rolle, spiller, forelder });
      });
      kobleSkjema(rot, 'passord-kode', async (d) => {
        if (!d.bruker) throw new Error('Velg hvem som trenger nytt passord.');
        visKodeResultat(await data.nyKode({ purpose: 'nytt_passord', user_id: d.bruker }), 'passord');
      });
      kobleHandling(rot, 'slett-kode', async (d) => { await data.slettKode(d.kode); settBeskjed('Koden er slettet.'); ctx.oppfrisk(); }, 'Slette koden? Den kan ikke brukes etterpå.');
      kobleHandling(rot, 'lukk-kode', () => { kodeResultat = null; ctx.oppfrisk(); });
      kobleHandling(rot, 'kopier', async (_d, k) => {
        const felt = rot.querySelector('#kodetekst');
        try { await navigator.clipboard.writeText(felt.value); k.textContent = 'Kopiert'; } catch { felt.select(); }
        k.disabled = false;
      });
    }
  };
}
