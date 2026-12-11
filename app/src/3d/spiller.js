/*
 * 3d/spiller.js – avspilleren for 3D-demoene i 3.0 (three.js). Samme knapper, steg og tekst som 2.0
 * (samme CSS-klasser i demo3d.css), samme spesifikasjon. Nytt: three.js-tegning med ekte skygger,
 * GSAP på overganger i grensesnittet, ingen opptegning når ingenting endrer seg (sparer batteri),
 * og redusert bevegelse: kameraet hopper i stedet for å gli, stegbytter klippes i stedet for å tones.
 */
import { gsap } from 'gsap';
import {
  D2R, clamp, lerp, EASE, qMul, demp, vinkelDiff, kompiler, aktorVed, ballVed, byggFigur, blandFull, css, FARGE_NAVN
} from './kjerne.js';
import { lagScene } from './scene.js';
import { Stemme } from './stemme.js';
import { Lydspor } from './lydspor.js';

const IK = {
  spill: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg>',
  forrige: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 5h2v14H6zM19 5.5v13L9.5 12z" fill="currentColor"/></svg>',
  neste: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M16 5h2v14h-2zM5 5.5v13L14.5 12z" fill="currentColor"/></svg>',
  lyd: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  uten: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>',
  lukk: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  sakte: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M10 2.5h4"/></svg>',
  ovenfra: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M12 4v16M4 12h16"/></svg>',
  tredje: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/></svg>',
  igjen: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5v4h4"/></svg>'
};

export const rolig = () => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  || document.documentElement.classList.contains('mindre-bevegelse');

function el(tag, cls, html) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* Merkelapper i scenen: mørkt glass som resten av appen. */
const MERK = { mork: 'rgba(6, 14, 26, 0.86)', kant: 'rgba(124, 196, 255, 0.36)', lys: '#A6D6FF', tekst: '#EAF2FB', is: '#7CC4FF', natt: '#04101C' };
const FONT_TEKST = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const FONT_TALL = '"Barlow Condensed", "Arial Narrow", system-ui, sans-serif';

function rundRekt(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function pille(g, x, y, tekst, bg, fg, dpr, stor, kant) {
  const fs = (stor ? 20 : 12.5) * dpr;
  const t = stor ? String(tekst).toUpperCase() : String(tekst);
  g.font = stor ? '700 ' + fs + 'px ' + FONT_TALL : '600 ' + fs + 'px ' + FONT_TEKST;
  const w = g.measureText(t).width + (stor ? 24 : 14) * dpr, h = fs + (stor ? 12 : 9) * dpr;
  rundRekt(g, x - w / 2, y - h / 2, w, h, h / 2);
  g.fillStyle = bg;
  g.fill();
  if (kant) { g.strokeStyle = kant; g.lineWidth = dpr; g.stroke(); }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, x, y + (stor ? 1.2 : 0.5) * dpr);
}
function fargePille(g, x, y, tekst, farge, dpr, stor) {
  const lys = farge === 'gul' || farge === 'hvit' || farge === 'oransje';
  pille(g, x, y, tekst, farge ? css(farge) : '#F4F9FF', !farge || lys ? MERK.natt : '#FFFFFF', dpr, stor, farge === 'svart' ? 'rgba(255, 255, 255, 0.45)' : null);
}
function tavleTall(g, x, y, etikett, tall, enhet, dpr, hoyre) {
  const fStor = 40 * dpr, fLiten = 17 * dpr, fEt = 12 * dpr, pad = 13 * dpr;
  g.font = '700 ' + fStor + 'px ' + FONT_TALL;
  const wt = g.measureText(tall).width;
  g.font = '700 ' + fLiten + 'px ' + FONT_TALL;
  const we = enhet ? g.measureText(enhet).width + 5 * dpr : 0;
  g.font = '700 ' + fEt + 'px ' + FONT_TALL;
  const wl = g.measureText(etikett).width;
  const w = Math.max(wt + we, wl) + pad * 2, h = fStor + fEt + 18 * dpr;
  const x0 = hoyre ? x - w : x, y0 = y - h;
  rundRekt(g, x0, y0, w, h, 14 * dpr);
  g.fillStyle = MERK.mork; g.fill();
  g.strokeStyle = MERK.kant; g.lineWidth = dpr; g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = MERK.is; g.font = '700 ' + fEt + 'px ' + FONT_TALL;
  g.fillText(etikett, x0 + pad, y0 + 9 * dpr + fEt * 0.8);
  g.fillStyle = MERK.tekst; g.font = '700 ' + fStor + 'px ' + FONT_TALL;
  g.fillText(tall, x0 + pad, y0 + h - 10 * dpr);
  if (enhet) {
    g.fillStyle = '#7890A8'; g.font = '700 ' + fLiten + 'px ' + FONT_TALL;
    g.fillText(enhet, x0 + pad + wt + 5 * dpr, y0 + h - 10 * dpr);
  }
}

export class Avspiller {
  constructor(rot, spec, valg = {}) {
    this.rot = rot;
    this.spec = spec;
    this.valg = valg;
    this.komp = kompiler(spec);
    this.idx = 0;
    this.t = 0;
    this.klokke = 0;
    this.spiller = false;
    this.ferdig = false;
    this.fart = 1;
    /* Innlest stemme (ett klipp per demo) holdes i takt med stegene av lydsporet. Uten den: talesyntese. */
    this.spor = valg.lydfil ? new Lydspor(valg.lydfil, this.komp.steg) : null;
    this.lydfil = this.spor;
    this.lyd = this.spor ? true : valg.lyd !== false;
    this.snakker = false;
    this.brukerKamera = false;
    this.ovenfra = false;
    this.rolig = rolig();
    this.vekk = true;
    this.bygg();
  }

  bygg() {
    const r = this.rot;
    r.classList.add('d3d', 'd3d-ny');
    r.innerHTML = '';
    const scene = (this.sceneEl = el('div', 'd3d-scene'));
    this.gl = el('canvas', 'd3d-gl');
    this.ov = el('canvas', 'd3d-ov');
    this.ov.setAttribute('aria-hidden', 'true');
    scene.append(this.gl, this.ov);
    const topp = el('div', 'd3d-topp');
    this.tittelEl = el('div', 'd3d-tittel');
    this.tittelEl.textContent = this.spec.title || '';
    topp.appendChild(this.tittelEl);
    if (this.valg.lukk) {
      const b = el('button', 'd3d-lukk', IK.lukk);
      b.type = 'button';
      b.setAttribute('aria-label', 'Lukk');
      b.addEventListener('click', () => this.valg.lukk());
      topp.appendChild(b);
    }
    scene.appendChild(topp);
    this.fremEl = el('div', 'd3d-fremdrift');
    this.fremEl.setAttribute('aria-hidden', 'true');
    this.fremDeler = this.komp.steg.map(() => {
      const s = el('span'), i = el('i');
      s.appendChild(i);
      this.fremEl.appendChild(s);
      return i;
    });
    scene.appendChild(this.fremEl);
    this.startEl = el('button', 'd3d-start', IK.spill + '<span>Spill av</span>');
    this.startEl.type = 'button';
    this.startEl.addEventListener('click', () => { Stemme.lasOpp(); this.spill(); });
    scene.appendChild(this.startEl);
    r.appendChild(scene);

    const panel = (this.panelEl = el('div', 'd3d-panel'));
    this.tekstEl = el('div', 'd3d-tekst');
    this.tekstEl.setAttribute('aria-live', 'polite');
    panel.appendChild(this.tekstEl);
    const kontroll = el('div', 'd3d-kontroll');
    const transport = el('div', 'd3d-transport');
    const valg = el('div', 'd3d-valg');
    const knapp = (rad, k, html, tekst) => {
      const b = el('button', 'd3d-k d3d-k-' + k, html);
      b.type = 'button';
      b.setAttribute('aria-label', tekst);
      b.addEventListener('click', () => this.knapp(k));
      rad.appendChild(b);
      return b;
    };
    knapp(transport, 'forrige', IK.forrige, 'Forrige steg');
    this.spillKnapp = knapp(transport, 'spill', IK.spill, 'Spill av');
    knapp(transport, 'neste', IK.neste, 'Neste steg');
    this.lydKnapp = knapp(valg, 'lyd', '', 'Stemme av eller på');
    this.fartKnapp = knapp(valg, 'fart', IK.sakte + '<span>Sakte</span>', 'Sakte film');
    this.fartKnapp.setAttribute('aria-pressed', 'false');
    this.kamKnapp = knapp(valg, 'kamera', IK.ovenfra + '<span>Ovenfra</span>', 'Bytt kamera');
    kontroll.append(transport, valg);
    panel.appendChild(kontroll);
    this.stegEl = el('ol', 'd3d-steg');
    this.komp.steg.forEach((s, i) => {
      const li = el('li'), b = el('button');
      b.type = 'button';
      b.textContent = s.text;
      b.addEventListener('click', () => { Stemme.lasOpp(); this.hopp(i, true); });
      li.appendChild(b);
      this.stegEl.appendChild(li);
    });
    panel.appendChild(this.stegEl);
    this.merkEl = el('p', 'd3d-merk');
    panel.appendChild(this.merkEl);
    r.appendChild(panel);
    this.oppdaterLydKnapp();

    try {
      this.S = lagScene(this.gl, this.spec, this.komp, { farger: this.valg.farger });
    } catch {
      this.S = null;
    }
    if (!this.S) {
      scene.classList.add('d3d-feil');
      this.tekstEl.textContent = 'Denne enheten kan ikke vise 3D. Følg stegene under.';
      return;
    }
    this.bakke = this.S.bakke;
    this.kam = this.malKamera(0);
    this.kamNaa = Object.assign({}, this.kam);
    this.kamSnapp = true;
    this.styring();
    this.visSteg(0, true);
    this.siste = performance.now();
    this.inn();
    const loop = (now) => {
      if (this.stoppet) return;
      const dt = Math.min(0.1, Math.max(0, (now - this.siste) / 1000));
      this.siste = now;
      this.dt = dt;
      this.tikk(dt);
      if (this.trengerTegning()) this.tegn();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    /* Tegner på nytt når flaten endrer størrelse (rotasjon av telefonen) */
    if (typeof ResizeObserver === 'function') {
      this.ro = new ResizeObserver(() => { this.vekk = true; });
      this.ro.observe(this.gl);
    }
    if (this.valg.auto) this.spill();
  }

  /* Inngang: scenen tones inn, panelet glir opp litt etter. Bare opasitet ved redusert bevegelse. */
  inn() {
    const deler = [this.tekstEl, ...this.panelEl.querySelectorAll('.d3d-transport, .d3d-valg, .d3d-steg')];
    if (this.rolig) {
      gsap.fromTo([this.sceneEl, ...deler], { opacity: 0 }, { opacity: 1, duration: 0.16, ease: 'none', clearProps: 'opacity' });
      return;
    }
    gsap.fromTo(this.sceneEl, { opacity: 0 }, { opacity: 1, duration: 0.32, ease: 'power2.out', clearProps: 'opacity' });
    gsap.fromTo(deler, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.36, ease: 'power3.out', stagger: 0.045, delay: 0.08, clearProps: 'opacity,transform' });
    gsap.fromTo(this.startEl, { opacity: 0, scale: 0.96, xPercent: -50 }, { opacity: 1, scale: 1, xPercent: -50, duration: 0.3, ease: 'power3.out', delay: 0.18, clearProps: 'opacity,transform' });
  }

  oppdaterLydKnapp() {
    this.lydKnapp.innerHTML = (this.lyd ? IK.lyd : IK.uten) + '<span>' + (this.lyd ? 'Stemme' : 'Uten lyd') + '</span>';
    this.lydKnapp.setAttribute('aria-pressed', String(this.lyd));
    this.merkEl.textContent = Stemme.norsk === false && this.lyd && !this.lydfil ? 'Fant ingen norsk stemme på enheten. Teksten står på skjermen.' : '';
  }

  knapp(k) {
    Stemme.lasOpp();
    this.vekk = true;
    if (k === 'spill') { if (this.spiller) this.pause(); else this.spill(); }
    else if (k === 'forrige') this.hopp(Math.max(0, this.idx - (this.t < 1 ? 1 : 0)), true);
    else if (k === 'neste') this.hopp(Math.min(this.komp.steg.length - 1, this.idx + 1), true);
    else if (k === 'lyd') {
      this.lyd = !this.lyd;
      if (this.spor) { if (this.lyd && this.spiller) this.spor.spill(this.idx, this.andel()); else this.spor.pause(); }
      if (!this.lyd) { Stemme.stopp(); this.snakker = false; }
      this.oppdaterLydKnapp();
    } else if (k === 'fart') {
      this.fart = this.fart === 1 ? 0.4 : 1;
      this.fartKnapp.innerHTML = IK.sakte + '<span>' + (this.fart === 1 ? 'Sakte' : 'Normal fart') + '</span>';
      this.fartKnapp.setAttribute('aria-pressed', String(this.fart !== 1));
    } else if (k === 'kamera') {
      this.ovenfra = !this.ovenfra;
      this.brukerKamera = false;
      this.kamKnapp.innerHTML = (this.ovenfra ? IK.tredje : IK.ovenfra) + '<span>' + (this.ovenfra ? '3D' : 'Ovenfra') + '</span>';
      this.kam = this.malKamera(this.idx);
    }
  }

  visStart(vis, html) {
    if (html) this.startEl.innerHTML = html;
    gsap.killTweensOf(this.startEl);
    if (vis) {
      this.startEl.hidden = false;
      if (!this.rolig) gsap.fromTo(this.startEl, { opacity: 0, scale: 0.96, xPercent: -50 }, { opacity: 1, scale: 1, xPercent: -50, duration: 0.24, ease: 'power3.out', clearProps: 'opacity,transform' });
    } else if (this.rolig) {
      this.startEl.hidden = true;
    } else {
      gsap.to(this.startEl, { opacity: 0, scale: 0.96, xPercent: -50, duration: 0.14, ease: 'power2.out', onComplete: () => { this.startEl.hidden = true; } });
    }
  }

  spill() {
    if (this.ferdig) { this.ferdig = false; this.hopp(0, false); }
    this.spiller = true;
    this.vekk = true;
    this.visStart(false);
    this.spillKnapp.innerHTML = IK.pause;
    this.spillKnapp.setAttribute('aria-label', 'Pause');
    if (!this.snakket) this.siTekst();
    if (this.spor && this.lyd) this.spor.spill(this.idx, this.andel());
  }

  andel() { return clamp(this.t / Math.max(this.komp.steg[this.idx].dur, 0.01), 0, 1); }

  pause() {
    this.spiller = false;
    this.spillKnapp.innerHTML = IK.spill;
    this.spillKnapp.setAttribute('aria-label', 'Spill av');
    Stemme.stopp();
    if (this.spor) this.spor.pause();
    this.snakker = false;
  }

  /* Leser steget høyt med talesyntesen. Når demoen har en innlest lydfil (valg.lydfil), er den stemmen. */
  siTekst() {
    const s = this.komp.steg[this.idx];
    this.snakket = true;
    this.lesetid = 1.2 + s.text.split(/\s+/).length * 0.3;
    if (!this.lyd || !s.say || this.lydfil) { this.snakker = false; return; }
    this.snakker = true;
    const id = (this.taleId = (this.taleId || 0) + 1);
    this.taleFrist = this.klokke + 4 + s.say.split(/\s+/).length * 0.75;
    Stemme.si(s.say, () => { if (this.taleId === id) this.snakker = false; });
  }

  visSteg(i, forste) {
    if (this.sisteFr && !forste) this.overgang = { fra: this.sisteFr, baller: this.sisteBaller, tid: 0, ny: true };
    this.idx = i;
    const s = this.komp.steg[i];
    this.tekstEl.innerHTML = '<span class="d3d-nr">' + (i + 1) + '/' + this.komp.steg.length + '</span>' + esc(s.text);
    if (!forste) {
      gsap.killTweensOf(this.tekstEl);
      if (this.rolig) gsap.fromTo(this.tekstEl, { opacity: 0.4 }, { opacity: 1, duration: 0.16, ease: 'none', clearProps: 'opacity' });
      else gsap.fromTo(this.tekstEl, { opacity: 0, y: 6, filter: 'blur(2px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.24, ease: 'power2.out', clearProps: 'opacity,transform,filter' });
    }
    [...this.stegEl.children].forEach((li, j) => {
      li.classList.toggle('naa', j === i);
      li.firstChild.setAttribute('aria-current', j === i ? 'step' : 'false');
    });
    if (!this.brukerKamera) this.kam = this.malKamera(i);
    this.vekk = true;
  }

  oppdaterFremdrift() {
    const s = this.komp.steg[this.idx];
    const u = clamp(this.t / Math.max(s.dur, 0.01), 0, 1);
    this.fremDeler.forEach((i, j) => {
      const v = j < this.idx ? 1 : j > this.idx ? 0 : Math.round(u * 500) / 500;
      if (i.verdi !== v) { i.verdi = v; i.style.transform = 'scaleX(' + v + ')'; }
    });
  }

  hopp(i, spill) {
    Stemme.stopp();
    this.snakker = false;
    this.snakket = false;
    this.ferdig = false;
    this.t = 0;
    this.klokke = 0;
    this.visSteg(i);
    if (this.spor) { if (this.spiller && this.lyd) this.spor.spill(i, 0); else this.spor.hopp(i); }
    if (spill && !this.spiller) this.spill();
    else if (this.spiller) this.siTekst();
  }

  tikk(dt) {
    if (!this.spiller) return;
    const s = this.komp.steg[this.idx];
    this.klokke += dt;
    this.t += dt * this.fart;
    if (this.snakker && this.klokke > this.taleFrist) this.snakker = false;
    /* Med innlest stemme: steget er ferdig når stegets bit av lydklippet er lest (eller stemmen er av) */
    if (this.spor) this.snakker = this.lyd ? this.spor.tikk(this.idx) : false;
    const lest = this.spor && this.lyd ? !this.snakker : this.lyd && s.say ? !this.snakker && this.klokke >= this.lesetid * 0.6 : this.klokke >= this.lesetid / Math.max(this.fart, 0.6);
    if (this.t >= s.dur) {
      if (lest && this.klokke > 0.4) {
        if (this.idx < this.komp.steg.length - 1) this.hoppNeste();
        else { this.t = s.dur; this.ferdigSpilt(); }
      } else if (s.loop) this.t = this.t % s.dur;
      else this.t = s.dur;
    }
  }

  hoppNeste() {
    this.t = 0;
    this.klokke = 0;
    this.snakket = false;
    this.visSteg(this.idx + 1);
    this.siTekst();
    if (this.spor && this.lyd) this.spor.spill(this.idx, 0);
  }

  ferdigSpilt() {
    this.spiller = false;
    if (this.spor) this.spor.pause();
    this.ferdig = true;
    this.spillKnapp.innerHTML = IK.igjen;
    this.spillKnapp.setAttribute('aria-label', 'Spill igjen');
    this.visStart(true, IK.igjen + '<span>Spill igjen</span>');
  }

  malKamera(i) {
    const b = this.bakke;
    const s = this.komp.steg[i] || {};
    const c = Object.assign({}, this.spec.cam || {}, s.cam || {});
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    const span = Math.max(b.x1 - b.x0 - 4, (b.y1 - b.y0 - 4) * 1.3, 5);
    const k = {
      t: c.t ? [c.t[0], c.t.length > 2 ? c.t[1] : 0.6, c.t[c.t.length - 1]] : [cx, 0.6, cy],
      d: c.d || span * 0.85 + 3,
      az: c.az != null ? c.az : 0,
      el: c.el != null ? c.el : 30,
      follow: c.follow || null
    };
    if (this.ovenfra) {
      k.t = [cx, 0, cy];
      k.el = 89;
      k.az = 0;
      const asp = this.gl.clientWidth / Math.max(1, this.gl.clientHeight);
      k.d = Math.max((b.x1 - b.x0 - 2) / asp, b.y1 - b.y0 - 2) * 1.05 + 1;
      k.follow = null;
    }
    return k;
  }

  /* Dra med én finger for å snu kameraet, knip med to for å zoome, dobbelttrykk for å gå tilbake. */
  styring() {
    const c = this.ov;
    const pek = new Map();
    let start = null;
    const ned = (e) => {
      pek.set(e.pointerId, [e.clientX, e.clientY]);
      if (c.setPointerCapture) c.setPointerCapture(e.pointerId);
      start = { kam: Object.assign({}, this.kamNaa), p: [...pek.values()].map((p) => p.slice()) };
    };
    const flytt = (e) => {
      if (!pek.has(e.pointerId) || !start) return;
      pek.set(e.pointerId, [e.clientX, e.clientY]);
      const p = [...pek.values()];
      this.brukerKamera = true;
      this.kamV = null;
      this.vekk = true;
      if (p.length === 1 && start.p.length === 1) {
        const dx = p[0][0] - start.p[0][0], dy = p[0][1] - start.p[0][1];
        this.kam = Object.assign({}, this.kamNaa, { az: start.kam.az - dx * 0.35, el: clamp(start.kam.el + dy * 0.3, 6, 89), follow: start.kam.follow });
        this.kamNaa.az = this.kam.az;
        this.kamNaa.el = this.kam.el;
      } else if (p.length >= 2 && start.p.length >= 2) {
        const d0 = Math.hypot(start.p[0][0] - start.p[1][0], start.p[0][1] - start.p[1][1]);
        const d1 = Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]);
        this.kam = Object.assign({}, this.kamNaa, { d: clamp((start.kam.d * d0) / Math.max(d1, 1), 2.5, 120) });
        this.kamNaa.d = this.kam.d;
      }
    };
    const opp = (e) => {
      pek.delete(e.pointerId);
      start = pek.size ? { kam: Object.assign({}, this.kamNaa), p: [...pek.values()].map((p) => p.slice()) } : null;
    };
    c.addEventListener('pointerdown', ned);
    c.addEventListener('pointermove', flytt);
    c.addEventListener('pointerup', opp);
    c.addEventListener('pointercancel', opp);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.brukerKamera = true;
      this.kamV = null;
      this.vekk = true;
      this.kam = Object.assign({}, this.kamNaa, { d: clamp(this.kamNaa.d * Math.exp(e.deltaY * 0.0012), 2.5, 120) });
      this.kamNaa.d = this.kam.d;
    }, { passive: false });
    c.addEventListener('dblclick', () => { this.brukerKamera = false; this.vekk = true; this.kam = this.malKamera(this.idx); });
  }

  /* Tegner bare når noe endrer seg: avspilling, kamera i bevegelse, overgang eller ny størrelse. */
  trengerTegning() {
    if (this.spiller || this.vekk || this.overgang || this.toning != null) { this.vekk = false; this.stille = 0; return true; }
    const v = this.kamV;
    const beveger = v && (Math.abs(v.d) + Math.abs(v.az) + Math.abs(v.el) + Math.abs(v.t[0]) + Math.abs(v.t[1]) + Math.abs(v.t[2])) > 0.002;
    if (beveger) return true;
    /* Noen ekstra rammer så pusten og kameraet får landet */
    this.stille = (this.stille || 0) + 1;
    return this.stille < 30;
  }

  tegn() {
    const S = this.S;
    if (!S) return;
    const cv = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = Math.max(1, cv.clientWidth), ch = Math.max(1, cv.clientHeight);
    const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
    if (this.storr !== W + 'x' + H) {
      this.storr = W + 'x' + H;
      S.storrelse(cw, ch, dpr);
      this.ov.width = W;
      this.ov.height = H;
    }
    const dt = this.dt || 1 / 60;
    const step = this.komp.steg[this.idx];
    const t = this.t;
    const figurer = [];
    let brett = null;
    for (const id in this.komp.aktorer) {
      if (step.skjult && step.skjult.includes(id)) continue;
      const akt = this.komp.aktorer[id];
      const fr = aktorVed(step, akt, t);
      if (fr.board) brett = fr.board;
      figurer.push({ akt, fr });
    }
    const ballPos = {};
    for (const id in this.komp.baller) ballPos[id] = ballVed(step, id, t);
    /* Overgang mellom steg: små flytt glir, store flytt tones inn. Redusert bevegelse: klipp. */
    const ov = this.overgang;
    if (ov) {
      if (this.rolig) this.overgang = null;
      else {
        if (ov.ny) {
          ov.ny = false;
          let maks = 0, endret = false;
          for (const f of figurer) {
            const a = ov.fra[f.akt.id];
            if (!a) { endret = true; continue; }
            maks = Math.max(maks, Math.hypot(f.fr.x - a.x, f.fr.y - a.y));
          }
          for (const id in ov.fra) if (!figurer.some((f) => f.akt.id === id)) endret = true;
          ov.tone = endret || maks > 2.5;
          if (ov.tone) this.toning = 0;
        }
        ov.tid += dt;
        const u = EASE.io(clamp(ov.tid / 0.42, 0, 1));
        if (!ov.tone && u < 1) {
          for (const f of figurer) {
            const a = ov.fra[f.akt.id], fr = f.fr;
            if (!a) continue;
            f.fr = Object.assign({}, fr, {
              x: lerp(a.x, fr.x, u), y: lerp(a.y, fr.y, u), h: a.h + vinkelDiff(a.h, fr.h) * u,
              floor: lerp(a.floor || 0, fr.floor || 0, u), pose: blandFull(a.pose, fr.pose, u)
            });
          }
          for (const id in ballPos) {
            const a = ov.baller && ov.baller[id], b = ballPos[id];
            if (a && Math.hypot(a[0] - b[0], a[2] - b[2]) < 2.5) ballPos[id] = [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
          }
        }
        if (u >= 1) this.overgang = null;
      }
    }
    this.sisteFr = {};
    for (const f of figurer) {
      this.sisteFr[f.akt.id] = f.fr;
      f.bygd = byggFigur({ x: f.fr.x, z: -f.fr.y, yaw: Math.PI - f.fr.h, floor: f.fr.floor || 0 }, f.fr.pose, null);
    }
    this.sisteBaller = ballPos;
    /* Ballen ruller etter hvor langt den har flyttet seg, med bakspinn i lufta */
    const rot = this.ballRot || (this.ballRot = {});
    for (const id in ballPos) {
      const p = ballPos[id], r = rot[id];
      if (!r) { rot[id] = { q: [0, 0, 0, 1], p: p.slice() }; continue; }
      const dx = p[0] - r.p[0], dz = -(p[2] - r.p[2]), dist = Math.hypot(dx, dz);
      const luft = p[1] > 0.2;
      if (dist > 1e-4 && dist < 1.2) {
        const ang = ((dist / 0.11) * (luft ? -0.45 : 1)) / 2, sn = Math.sin(ang) / dist;
        const q = qMul([dz * sn, 0, -dx * sn, Math.cos(ang)], r.q), l = Math.hypot(q[0], q[1], q[2], q[3]);
        r.q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
      } else if (luft && Math.abs(p[1] - r.p[1]) > 1e-4) {
        /* Triksing: ballen står nesten rett opp og ned, men har bakspinn fra vristen */
        const ang = -Math.abs(p[1] - r.p[1]) / 0.11 * 0.6;
        const q = qMul([Math.sin(ang / 2), 0, 0, Math.cos(ang / 2)], r.q), l = Math.hypot(q[0], q[1], q[2], q[3]);
        r.q = [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
      }
      r.p = p.slice();
    }
    S.oppdater({ figurer, ballPos, ballRot: rot, brett, idx: this.idx });
    /* Kamera: kritisk dempet fjær mot målet; ved redusert bevegelse hopper det rett dit */
    const k = this.kam;
    let tgt = k.t;
    if (k.follow) {
      const f = figurer.find((x) => x.akt.id === k.follow);
      if (f) tgt = [f.fr.x, 0.9, f.fr.y];
    }
    const kn = this.kamNaa;
    if (this.kamSnapp || !kn.t || (this.rolig && !this.brukerKamera)) {
      kn.t = tgt.slice(); kn.d = k.d; kn.az = k.az; kn.el = k.el;
      this.kamV = null;
      this.kamSnapp = false;
    } else {
      const v = this.kamV || (this.kamV = { t: [0, 0, 0], d: 0, az: 0, el: 0 });
      const tt = k.follow ? 0.3 : 0.5, tr = 0.6;
      kn.t = kn.t.slice();
      for (let i = 0; i < 3; i++) { const r = demp(kn.t[i], tgt[i], v.t[i], tt, dt); kn.t[i] = r[0]; v.t[i] = r[1]; }
      let r = demp(kn.d, k.d, v.d, tr, dt); kn.d = r[0]; v.d = r[1];
      r = demp(kn.az, kn.az + vinkelDiff(kn.az * D2R, k.az * D2R) / D2R, v.az, tr, dt); kn.az = r[0]; v.az = r[1];
      r = demp(kn.el, k.el, v.el, tr, dt); kn.el = r[0]; v.el = r[1];
    }
    const el2 = kn.el * D2R, az = kn.az * D2R;
    const tw = [kn.t[0], kn.t[1], -kn.t[2]];
    const eye = [tw[0] - Math.sin(az) * Math.cos(el2) * kn.d, tw[1] + Math.sin(el2) * kn.d, tw[2] + Math.cos(az) * Math.cos(el2) * kn.d];
    const up = kn.el > 80 ? [Math.sin(az), 0, -Math.cos(az)] : [0, 1, 0];
    const fovy = Math.max(40 * D2R, 2 * Math.atan(Math.tan(23.75 * D2R) / (W / H)));
    S.settKamera(eye, tw, up, fovy, W, H, kn.d);
    S.tegn();
    this.oppdaterFremdrift();
    this.tegnOverlegg(W, H, dpr, step, t, figurer, dt);
  }

  tegnOverlegg(W, H, dpr, step, t, figurer, dt) {
    const g = this.ov.getContext('2d');
    const P = (p) => this.S.proj(p, W, H);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    if (this.toning != null) {
      this.toning += dt || 0;
      const a = 1 - EASE.out(clamp(this.toning / 0.38, 0, 1));
      if (a <= 0) this.toning = null;
      else { g.fillStyle = 'rgba(3, 8, 15, ' + (a * 0.94).toFixed(3) + ')'; g.fillRect(0, 0, W, H); }
    }
    /* Spor etter ballen i pasninger og skudd: en smal kile som blekner bakover (ikke ved redusert bevegelse) */
    if (!this.rolig) {
      for (const id in this.komp.baller) {
        const a = ballVed(step, id, t), b = ballVed(step, id, Math.max(0, t - 0.05));
        const fart = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.05;
        if (fart < 5) continue;
        const pts = [];
        for (let k = 0; k <= 14; k++) {
          const q = P(ballVed(step, id, Math.max(0, t - k * 0.022)));
          if (!q) break;
          pts.push(q);
        }
        if (pts.length < 3) continue;
        const n = pts.length - 1, venstre = [], hoyre = [];
        pts.forEach((q, i) => {
          const f = pts[Math.max(0, i - 1)], e = pts[Math.min(n, i + 1)];
          let tx = e[0] - f[0], ty = e[1] - f[1];
          const l = Math.hypot(tx, ty) || 1;
          tx /= l; ty /= l;
          const w = (2.8 - 2.5 * (i / n)) * dpr;
          venstre.push([q[0] - ty * w, q[1] + tx * w]);
          hoyre.push([q[0] + ty * w, q[1] - tx * w]);
        });
        const styrke = 0.55 * clamp((fart - 5) / 4, 0, 1);
        const grad = g.createLinearGradient(pts[0][0], pts[0][1], pts[n][0], pts[n][1]);
        grad.addColorStop(0, 'rgba(234, 242, 251, ' + styrke.toFixed(3) + ')');
        grad.addColorStop(1, 'rgba(234, 242, 251, 0)');
        g.fillStyle = grad;
        g.beginPath();
        venstre.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
        for (let i = hoyre.length - 1; i >= 0; i--) g.lineTo(hoyre[i][0], hoyre[i][1]);
        g.closePath();
        g.fill();
      }
    }
    for (const l of this.bakke.labels) {
      const p = P(l.p);
      if (!p) continue;
      if (l.kind === 'dim') pille(g, p[0], p[1], l.text, MERK.mork, MERK.lys, dpr, false, MERK.kant);
      else if (l.kind === 'farge') fargePille(g, p[0], p[1] - 14 * dpr, l.text, l.color, dpr);
      else pille(g, p[0], p[1], l.text, MERK.mork, MERK.tekst, dpr, false, MERK.kant);
    }
    for (const f of figurer) {
      if (!f.akt.navn) continue;
      const q = f.bygd.pkt.headTop;
      const p = P([q[0], q[1] + 0.3, -q[2]]);
      if (p) pille(g, p[0], p[1], f.akt.navn, MERK.is, MERK.natt, dpr);
    }
    let hold = null;
    for (const e of step.events) {
      if (e.type === 'call' && t >= e.t && t <= e.t + (e.dur || 1.6)) {
        const f = figurer.find((x) => x.akt.id === e.a);
        if (!f) continue;
        const q = f.bygd.pkt.headTop;
        const p = P([q[0], q[1] + 0.6, -q[2]]);
        if (p) fargePille(g, p[0], p[1], e.text, e.color, dpr, true);
        if (!e.sagt && this.lyd && !this.lydfil && this.spiller) {
          e.sagt = true;
          if (!this.snakker) Stemme.si(e.text);
        }
      }
      if (e.type === 'call' && t < e.t) e.sagt = false;
      if (e.type === 'pop' && t >= e.t && t <= e.t1) {
        const p = P([e.p[0], 0.9, e.p[1]]);
        if (p) fargePille(g, p[0], p[1], e.text, e.color, dpr, true);
      }
      if (e.type === 'hold' && t >= e.t && t <= e.t1) hold = e;
      if (e.type === 'tag' && t >= e.t && t <= (e.t1 || 1e9)) {
        const f = figurer.find((x) => x.akt.id === (e.a || 'A'));
        if (f) {
          const q = f.bygd.pkt.headTop;
          const p = P([q[0], q[1] + 0.32, -q[2]]);
          if (p) pille(g, p[0], p[1], e.text, MERK.mork, MERK.tekst, dpr, false, MERK.kant);
        }
      }
    }
    const tell = step.events.filter((e) => e.type === 'count' && e.t <= t).pop();
    const marg = 16 * dpr;
    if (tell) tavleTall(g, marg, H - marg, 'ANTALL', String(tell.n), '/ ' + tell.of, dpr, false);
    if (hold) tavleTall(g, tell ? W - marg : marg, H - marg, 'HOLD', String(Math.max(0, Math.ceil(hold.t1 - t))), 'SEK', dpr, !!tell);
  }

  stopp() {
    this.stoppet = true;
    cancelAnimationFrame(this.raf);
    Stemme.stopp();
    if (this.spor) this.spor.stopp();
    if (this.ro) this.ro.disconnect();
    gsap.killTweensOf([this.tekstEl, this.startEl, this.sceneEl]);
    if (this.S) this.S.frigi();
  }
}

export { FARGE_NAVN };
