// Trenerens visning av én spiller (2.0 #/spiller): merker, periodemål med kommentar, belastning per uke,
// siste logger, ukeplanen (egen kalender + lagets økter) og høyde. Vises under utvikling/spiller/<id>.
import { esc } from '../util.js';
import { malSeksjon } from './mal.js';
import { param, ukeFra, ukeNav, ukeplan } from './lag-felles.js';
import { SONE, SMERTE_NAVN, dagInfo, mandagFor, isoUke, belastning, snitt, desimal, cm, medFortegn, datoUtenAar } from '../lag/hjelp.js';

export function trenerSpillerHtml(L, id) {
  const t = L.trener;
  const s = t?.spillere.find((x) => x.id === id);
  if (!s) return '';
  const harKonto = t.profiler.some((p) => p.role === 'spiller' && p.player_id === s.id);
  const samtykke = t.samtykker.some((c) => c.player_id === s.id && !c.withdrawn_at);
  const sone = t.soner.find((z) => z.player_id === s.id);
  let html = `<div class="brikker"><span class="merke ${harKonto ? 'ok' : 'noytral'}">${harKonto ? 'Har konto' : 'Ingen konto'}</span>
    <span class="merke ${samtykke ? 'ok' : 'noytral'}">${samtykke ? 'Samtykke' : 'Uten samtykke'}</span>
    ${sone && sone.sone !== 'mangler' && SONE[sone.sone] ? `<span class="merke ${sone.sone === 'rød' ? 'varsel' : 'noytral'}">Vekst: ${esc(SONE[sone.sone].navn)}</span>` : ''}</div>`;

  html += malSeksjon(L, t.mal, s.id, true);

  const logger = t.logger.filter((l) => l.player_id === s.id).map((l) => ({ l, h: L.hendelser.find((x) => x.id === l.event_id) })).filter((x) => x.h)
    .sort((a, b) => new Date(b.h.starts_at) - new Date(a.h.starts_at));
  html += '<section class="seksjon"><h2 class="h3">Belastning</h2>';
  if (!logger.length) html += '<p class="tomt-tekst">Ingen logger ennå.</p>';
  else {
    const uker = [];
    for (const x of logger) {
      const m = mandagFor(new Date(x.h.starts_at)).getTime();
      let u = uker.find((y) => y.m === m);
      if (!u) { u = { m, sum: 0, okter: 0, rpe: [] }; uker.push(u); }
      u.sum += belastning(x.l); u.okter += 1; u.rpe.push(x.l.rpe);
    }
    html += `<div class="liste">${uker.slice(0, 6).map((u) => `<div class="rad"><span class="rad-tekst"><span class="rad-tittel">Uke ${isoUke(new Date(u.m))}</span>
      <span class="rad-under">${u.okter} ${u.okter === 1 ? 'økt' : 'økter'} · snitt ${desimal(snitt(u.rpe))}</span></span><span class="rpe-tall">${u.sum}</span></div>`).join('')}</div>
      <p class="meta">Belastning = hvor hard økta var (1–10) × minutter, lagt sammen per uke.</p>
      <h3 class="tavle-etikett">Siste logger</h3><div class="liste">${logger.slice(0, 8).map(({ l, h }) => `<details class="hendelse-detaljer"><summary class="rad">
        <span class="rad-tekst"><span class="rad-tittel">${esc(dagInfo(h.starts_at).lang)}</span><span class="rad-under">${l.minutes} min · belastning ${belastning(l)}${l.pain !== 'nei' ? ' · ' + esc(SMERTE_NAVN[l.pain]) + ' smerter' + (l.pain_where ? ': ' + esc(l.pain_where) : '') : ''}</span></span>
        <span class="rpe-tall" aria-label="Belastning ${l.rpe} av 10">${l.rpe}</span></summary>
        <div class="detaljer"><p><b>Bra:</b> ${esc([l.good_1, l.good_2, l.good_3].filter(Boolean).join(' · '))}</p>${l.improve ? `<p><b>Bli bedre på:</b> ${esc(l.improve)}</p>` : ''}</div></details>`).join('')}</div>`;
  }
  html += '</section>';

  const kal = (t.kalender || []).filter((o) => o.player_id === s.id);
  const mandag = ukeFra(param('uke'));
  html += `<section class="seksjon"><div class="seksjon-hode"><h2 class="h3">Ukeplan</h2><a class="knapp tekst" href="#/kalender/oppforing?spiller=${esc(encodeURIComponent(s.id))}">Legg til</a></div>
    ${kal.length ? '' : `<p class="meta">${esc(s.full_name.split(' ')[0])} har ikke lagt inn noe i Min kalender ennå.</p>`}
    ${ukeNav(mandag, '#/utvikling/spiller/' + encodeURIComponent(s.id) + '?uke=')}${ukeplan(L, mandag, kal, { redigerbar: true, megId: null, spiller: false })}</section>`;

  if (sone?.sist_malt) {
    html += `<section class="tavle"><h2 class="tavle-etikett">Høyde</h2><p><b>${esc(cm(sone.hoyde_cm))} cm</b> · målt ${esc(datoUtenAar(sone.sist_malt))}</p>
      ${sone.vekst_siste_mnd != null ? `<p class="meta">${esc(medFortegn(sone.vekst_siste_mnd))} cm siste måned</p>` : ''}</section>`;
  }
  return html;
}
