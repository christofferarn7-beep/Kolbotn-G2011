// Egenevalueringen (B Garderobetavla): ett punkt om gangen, nivå nå og ønsket nivå om 6 måneder.
// C-punkter med høyre og venstre har to verdier, og svak fot vises tydelig. Lagres for hvert valg.
// Til slutt: maks 3 prioriteringer og resultatmål, så leveres runden. Bare spilleren setter nivå.
import { data } from '../data/index.js';
import { NIVAER as RESERVE_NIVAER, sideLenke } from '../data/punkter.js';
import { esc } from '../util.js';
import { ikon } from '../ikoner.js';
import { topp } from './felles.js';

const SIDE_NAVN = { hoyre: 'Høyre', venstre: 'Venstre' };
// Nivåtekstene leses fra databasen (v3.nivaskala); reserven er bare «Nivå 1» … «Nivå 5».
let NIVAER = RESERVE_NIVAER;

export async function vis(ctx) {
  if (ctx.meg.rolle !== 'spiller' || !ctx.meg.spiller) {
    return { html: topp('Egenevaluering', '', { tilbake: 'utvikling', tilbakeNavn: 'Utvikling' }) + '<p class="brod-2">Bare spilleren fyller ut egenevalueringen. Du kan lese den under Utvikling.</p>' };
  }
  let omrader, utkast, fritt;
  try {
    [omrader, utkast, NIVAER, fritt] = await Promise.all([data.hentOmrader(), data.hentUtkast(ctx.meg.spiller.id), data.hentNivaer(), data.hentFritt()]);
  } catch (err) {
    // F.eks. når v3 ennå ikke er slått på i databasen: rolig beskjed, ikke feilsiden.
    return { html: topp('Egenevaluering', '', { tilbake: 'utvikling', tilbakeNavn: 'Utvikling' }) + `<section class="tavle"><p>${esc(err.message)}</p></section>` };
  }
  const steg = omrader.flatMap((o) => o.punkter.map((p, i) => ({ type: 'punkt', omrade: o, punkt: p, nr: i + 1 })));
  if (fritt?.length) steg.push({ type: 'fritt', punkter: fritt });
  steg.push({ type: 'prioriteringer' }, { type: 'resultatmal' });
  // Fortsett der spilleren slapp: første punkt uten svar.
  let i = steg.findIndex((s) => s.type === 'punkt' && !utkast.svar[s.punkt.kode]);
  if (i < 0) i = steg.length - 2;

  return {
    html: '<div data-evaluering></div>',
    koble: (rot) => {
      const boks = rot.querySelector('[data-evaluering]');
      const tegn = (fokus) => {
        boks.innerHTML = visSteg(steg[i], utkast, omrader, steg.length);
        boks.querySelectorAll('[data-n]').forEach((el) => el.style.setProperty('--n', el.dataset.n));
        boks.querySelectorAll('[data-v]').forEach((el) => el.style.setProperty('--v', el.dataset.v));
        window.scrollTo(0, 0);
        if (fokus) { const h1 = boks.querySelector('h1'); h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
      };
      const status = (tilstand, tekst) => {
        const el = boks.querySelector('.lagret');
        el.dataset.tilstand = tilstand;
        el.innerHTML = (tilstand === 'ok' ? ikon('sjekk', 'ikon-liten') : '') + esc(tekst);
      };

      boks.addEventListener('click', async (e) => {
        const m = e.target.closest('.magnet');
        if (m) return velg(m);
        const nav = e.target.closest('[data-steg]');
        if (nav) {
          i = Math.max(0, Math.min(steg.length - 1, i + Number(nav.dataset.steg)));
          return tegn(true);
        }
        if (e.target.closest('[data-lever]')) return lever(e.target.closest('[data-lever]'));
        if (e.target.closest('[data-lagre-fritt]')) return lagreFritt();
      });
      boks.addEventListener('keydown', (e) => {
        const m = e.target.closest('.magnet');
        if (!m || !['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
        const alle = [...m.parentElement.querySelectorAll('.magnet')];
        const j = alle.indexOf(m) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1);
        if (alle[j]) { e.preventDefault(); alle[j].focus(); velg(alle[j]); }
      });
      boks.addEventListener('change', (e) => {
        if (!e.target.matches('[name="prio"]')) return;
        const valgt = [...boks.querySelectorAll('[name="prio"]:checked')].map((x) => x.value);
        utkast.prioriteringer = valgt;
        boks.querySelectorAll('[name="prio"]').forEach((x) => { x.disabled = !x.checked && valgt.length >= 3; });
        boks.querySelector('[data-antall]').textContent = valgt.length + ' av 3 valgt';
      });
      boks.addEventListener('input', (e) => {
        if (e.target.name === 'resultatmal') utkast.resultatmal = e.target.value;
        if (e.target.name === 'fritt') utkast.fritt = { ...utkast.fritt, tekst: e.target.value };
      });

      async function velg(m) {
        const gruppe = m.parentElement;
        gruppe.querySelectorAll('.magnet').forEach((x) => { x.setAttribute('aria-checked', String(x === m)); x.tabIndex = x === m ? 0 : -1; });
        const tekst = boks.querySelector('#' + gruppe.dataset.tekst);
        const v = Number(m.textContent);
        if (tekst) tekst.innerHTML = `<b>${v}</b> ${esc(NIVAER[v - 1])}`;
        const { kode, side, felt } = gruppe.dataset;
        const svar = structuredClone(utkast.svar[kode] || {});
        if (side) (svar[side] ||= {})[felt] = v; else svar[felt] = v;
        utkast.svar[kode] = svar;
        if (side) oppdaterFot(boks, svar);
        status('lagrer', 'Lagrer…');
        try {
          // Runden lages ved første svar; id-en kommer tilbake og brukes videre.
          utkast.id = (await data.lagreSvar(utkast.id, kode, svar)) || utkast.id;
          status('ok', 'Lagret');
        } catch (err) {
          status('feil', 'Ikke lagret: ' + err.message);
        }
      }

      async function lagreFritt() {
        const delt = !!boks.querySelector('[name="delt"]')?.checked;
        utkast.fritt = { tekst: boks.querySelector('[name="fritt"]').value, delt };
        status('lagrer', 'Lagrer…');
        try { utkast.id = (await data.lagreOmgivelser(utkast.id, utkast.fritt.tekst.trim(), delt)) || utkast.id; status('ok', 'Lagret'); } catch (err) { status('feil', 'Ikke lagret: ' + err.message); }
      }

      async function lever(knapp) {
        knapp.disabled = true;
        status('lagrer', 'Leverer…');
        try {
          await data.leverRunde(utkast.id, { prioriteringer: utkast.prioriteringer, resultatmal: (utkast.resultatmal || '').trim() });
          ctx.gaTil('utvikling');
        } catch (err) {
          status('feil', err.message);
          knapp.disabled = false;
        }
      }

      tegn(false);
    }
  };
}

function visSteg(s, utkast, omrader, antallSteg) {
  const hode = topp('Egenevaluering', utkast.navn, { tilbake: 'utvikling', tilbakeNavn: 'Utvikling' });
  if (s.type === 'fritt') return hode + frittFelt(s.punkter, utkast) + bunn(true, false);
  if (s.type === 'prioriteringer') return hode + prioriteringer(utkast, omrader) + bunn(true, false);
  if (s.type === 'resultatmal') return hode + resultatmal(utkast) + bunn(true, true);
  const { omrade, punkt, nr } = s;
  const n = omrade.punkter.length;
  const fremdrift = Array.from({ length: n }, (_, j) => `<i${j + 1 < nr ? ' class="ferdig"' : j + 1 === nr ? ' class="her"' : ''}></i>`).join('');
  return hode + `<div class="seksjon">
      <div class="seksjon-hode"><span class="tavle-etikett">${esc(omrade.kode)} ${esc(omrade.navn)}</span><span class="meta">Punkt ${nr} av ${n}</span></div>
      <div class="fremdrift" data-n="${n}" aria-hidden="true">${fremdrift}</div>
    </div>
    <section class="tavle" aria-labelledby="punkt-navn">
      <div class="tavle-hode"><span class="kode">${esc(punkt.kode)}</span><h2 class="h3" id="punkt-navn">${esc(punkt.navn)}</h2></div>
      ${punkt.sporsmal ? `<p class="brod-2">${esc(punkt.sporsmal)}</p>` : ''}
      ${(punkt.lenker || []).filter((l) => l.type === 'spillmodell').map((l) => `<a class="knapp tekst" href="${esc(sideLenke(l.ref))}">${ikon('tavle', 'ikon-liten')}${esc(l.navn || 'Se spillmodellen')}</a>`).join('')}
      ${punkt.sider ? fotBlokker(punkt, utkast) : nivaer(punkt.kode, null, utkast.svar[punkt.kode], utkast.forrigeSvar[punkt.kode])}
    </section>` + bunn(nr > 1 || omrade.kode !== omrader[0].kode, false);
}

function magneter(kode, side, felt, valgt, forrige, etikett, tekstId, ekstraKlasse = '') {
  const knapper = [1, 2, 3, 4, 5].map((v) => {
    const pa = v === valgt;
    const tab = pa || (!valgt && v === 1) ? 0 : -1;
    return `<button type="button" class="magnet${ekstraKlasse}${forrige === v ? ' forrige-runde' : ''}" role="radio" aria-checked="${pa}" tabindex="${tab}"${forrige === v ? ' aria-description="Forrige runde"' : ''}>${v}</button>`;
  }).join('');
  return `<div class="niva-rad" role="radiogroup" aria-label="${esc(etikett)}" data-kode="${esc(kode)}"${side ? ` data-side="${side}"` : ''} data-felt="${felt}" data-tekst="${tekstId}">${knapper}</div>
    <p class="niva-tekst" id="${tekstId}" aria-live="polite">${valgt ? `<b>${valgt}</b> ${esc(NIVAER[valgt - 1])}` : 'Ikke valgt ennå'}</p>`;
}

function nivaer(kode, side, svar = {}, forrige = {}, ekstraKlasse = '') {
  const id = kode + (side || '');
  return `<fieldset class="niva"><legend><span class="tavle-etikett">Nivå nå</span>${forrige?.na ? '<span class="meta">Prikken viser forrige runde</span>' : ''}</legend>
      ${magneter(kode, side, 'na', svar?.na, forrige?.na, (side ? SIDE_NAVN[side] + ' fot, ' : '') + 'nivå nå', 't-na-' + id, ekstraKlasse)}</fieldset>
    <fieldset class="niva"><legend><span class="tavle-etikett">Ønsket nivå om 6 måneder</span></legend>
      ${magneter(kode, side, 'mal', svar?.mal, null, (side ? SIDE_NAVN[side] + ' fot, ' : '') + 'ønsket nivå om 6 måneder', 't-mal-' + id, ' mal')}</fieldset>`;
}

/** Svak fot: den foten som er minst ett nivå under den andre. */
const svakSide = (s) => (s?.hoyre?.na && s?.venstre?.na && s.hoyre.na !== s.venstre.na ? (s.hoyre.na < s.venstre.na ? 'hoyre' : 'venstre') : null);

function fotBlokker(punkt, utkast) {
  const s = utkast.svar[punkt.kode] || {};
  const f = utkast.forrigeSvar[punkt.kode] || {};
  const svak = svakSide(s);
  const blokk = (side) => `<div class="fot${svak === side ? ' svak' : ''}" data-fot="${side}">
      <div class="fot-hode"><span class="tavle-etikett">${SIDE_NAVN[side]} fot</span>
        <span class="merke varsel" data-svak-merke${svak === side ? '' : ' hidden'}>${ikon('pil-opp', 'ikon-liten')}Svak fot</span></div>
      ${nivaer(punkt.kode, side, s[side], f[side], svak === side ? ' svak' : '')}
    </div>`;
  return `<div class="fot-sammenlign" aria-hidden="true">
      <span>Høyre</span><span class="fot-strek${svak === 'hoyre' ? ' svak' : ''}" data-strek="hoyre"><i data-v="${s.hoyre?.na || 0}"></i></span><b data-tall="hoyre">${s.hoyre?.na || '–'}</b>
      <span>Venstre</span><span class="fot-strek${svak === 'venstre' ? ' svak' : ''}" data-strek="venstre"><i data-v="${s.venstre?.na || 0}"></i></span><b data-tall="venstre">${s.venstre?.na || '–'}</b>
    </div>${blokk('hoyre')}${blokk('venstre')}
    <p class="meta" data-svak-tekst>${svak ? svakTekst(s, svak) : ''}</p>`;
}

const svakTekst = (s, svak) => `${SIDE_NAVN[svak]} er ${Math.abs(s.hoyre.na - s.venstre.na)} nivå${Math.abs(s.hoyre.na - s.venstre.na) > 1 ? 'er' : ''} under ${svak === 'hoyre' ? 'venstre' : 'høyre'}. Velg den som prioritering, så foreslår appen egentrening.`;

function oppdaterFot(boks, s) {
  const svak = svakSide(s);
  for (const side of ['hoyre', 'venstre']) {
    const blokk = boks.querySelector(`[data-fot="${side}"]`);
    blokk.classList.toggle('svak', svak === side);
    blokk.querySelector('[data-svak-merke]').hidden = svak !== side;
    blokk.querySelectorAll('.magnet:not(.mal)').forEach((m) => m.classList.toggle('svak', svak === side));
    const strek = boks.querySelector(`[data-strek="${side}"]`);
    strek.classList.toggle('svak', svak === side);
    strek.querySelector('i').style.setProperty('--v', s[side]?.na || 0);
    boks.querySelector(`[data-tall="${side}"]`).textContent = s[side]?.na || '–';
  }
  boks.querySelector('[data-svak-tekst]').textContent = svak ? svakTekst(s, svak) : '';
}

function prioriteringer(utkast, omrader) {
  const valgt = new Set(utkast.prioriteringer);
  const fullt = valgt.size >= 3;
  const valg = (nokkel, kode, navn, s) => `<label class="valgrad"><input type="checkbox" name="prio" value="${esc(nokkel)}"${valgt.has(nokkel) ? ' checked' : fullt ? ' disabled' : ''}>
      <span class="rad-tekst"><span class="rad-tittel"><span class="kode liten">${esc(kode)}</span> ${esc(navn)}</span>
      ${s?.na ? `<span class="rad-under">Nivå ${s.na}${s.mal ? ' → ' + s.mal : ''}</span>` : ''}</span></label>`;
  return `<section class="seksjon" aria-labelledby="velg-prio">
      <div class="seksjon-hode"><h2 class="h3" id="velg-prio">Velg 3 prioriteringer</h2><span class="merke noytral" data-antall aria-live="polite">${valgt.size} av 3 valgt</span></div>
      <p class="brod-2">De tre punktene du vil jobbe mest med de neste 6 månedene. Appen foreslår månedsplan og egentrening ut fra dem.</p>
    </section>` + omrader.map((o) => `<fieldset class="tavle"><legend class="tavle-etikett">${esc(o.kode)} ${esc(o.navn)}</legend><div>
      ${o.punkter.flatMap((p) => {
        const s = utkast.svar[p.kode] || utkast.forrigeSvar[p.kode];
        return p.sider ? ['hoyre', 'venstre'].map((side) => valg(p.kode + ':' + side, p.kode, p.navn + ', ' + side, s?.[side])) : [valg(p.kode, p.kode, p.navn, s)];
      }).join('')}</div></fieldset>`).join('');
}

function resultatmal(utkast) {
  return `<section class="tavle" aria-labelledby="mal-tittel">
      <h2 class="tavle-etikett" id="mal-tittel"><label for="resultatmal">Resultatmål for de neste 6 månedene</label></h2>
      <textarea class="felt-tekst" id="resultatmal" name="resultatmal" rows="3">${esc(utkast.resultatmal || '')}</textarea>
      <p class="meta">For eksempel: «Spille fast på midten og tørre å slå pasninger med svak fot i kamp.»</p>
    </section>
    <p class="brod-2">Når du leverer, oppdateres søylene på kortet ditt, og treneren kan skrive en kommentar.</p>`;
}

function bunn(kanTilbake, siste) {
  return `<div class="skjema-bunn"><span class="lagret" aria-live="polite"></span><div class="knapper">
      ${kanTilbake ? '<button type="button" class="knapp sekundar liten" data-steg="-1">Forrige</button>' : ''}
      ${siste ? '<button type="button" class="knapp primar" data-lever>Lever runden</button>' : '<button type="button" class="knapp primar" data-steg="1">Neste</button>'}
    </div></div>`;
}

/** Område F: fritt felt om omgivelsene. F-punktene er bare hjelpespørsmål (ingen nivå, ingen prioritering). */
function frittFelt(punkter, utkast) {
  return `<section class="tavle" aria-labelledby="fritt-tittel">
      <h2 class="tavle-etikett" id="fritt-tittel"><label for="fritt">Omgivelsene dine (valgfritt)</label></h2>
      <p class="meta">Bare du og trenerne ser dette, og forelderen hvis du deler. Spørsmålene er hjelp til å komme i gang.</p>
      <ul class="hjelpesporsmal">${punkter.map((p) => `<li><span class="kode liten">${esc(p.kode)}</span> ${esc(p.navn)}${p.sporsmal ? ` <span class="meta">${esc(p.sporsmal)}</span>` : ''}</li>`).join('')}</ul>
      <textarea class="felt-tekst" id="fritt" name="fritt" rows="5" maxlength="2000">${esc(utkast.fritt?.tekst || '')}</textarea>
      <label class="valgrad"><input type="checkbox" name="delt"${utkast.fritt?.delt ? ' checked' : ''}><span class="rad-tekst"><span class="rad-tittel">Del med forelder</span></span></label>
      <button type="button" class="knapp sekundar liten" data-lagre-fritt>Lagre</button>
    </section>`;
}
