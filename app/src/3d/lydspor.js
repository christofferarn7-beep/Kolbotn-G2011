/*
 * 3d/lydspor.js – holder den innleste stemmen (ett lydklipp per demo, plass/stemme.js) i takt med stegene.
 *
 * Klippet er ett sammenhengende manus, ikke ett klipp per steg. Vi deler det derfor i like mange biter som
 * det er steg: grensene legges ved slutten av en setning (eller et komma) i manuset, så nær som mulig den andelen av teksten
 * stegene har fram til da (stegtekst / all tekst). Tiden i klippet regnes ut fra antall tegn (jevn talefart).
 *
 * Reglene i avspilleren:
 *  - Ingen lyd før «Spill av». Pause pauser lyden, fortsett fortsetter der den stod.
 *  - Nytt steg (automatisk, forrige/neste eller trykk i lista): lyden hopper til starten av stegets bit.
 *  - Når biten er lest ferdig, venter lyden på animasjonen (Sakte: lyden går i vanlig fart og venter).
 *  - Er biten ikke ferdig når animasjonen er det, venter animasjonen på lyden (som med talesyntesen i 2.0).
 */

/** Grenser (andel 0–1 av klippet) for hvert steg. Eksportert for testing. */
export function grenser(manus, steg) {
  const n = steg.length;
  if (!n) return [0, 1];
  /* Mulige grenser: slutten av en setning, eller (litt dårligere) etter komma, kolon og semikolon. */
  const deler = String(manus || '').split(/(?<=[.!?…:;,])\s+/).filter(Boolean);
  const total = deler.reduce((s, x) => s + x.length + 1, 0);
  const ender = [];
  let c = 0;
  for (const s of deler) { c += s.length + 1; ender.push({ x: total ? c / total : 1, straff: /[.!?…]$/.test(s) ? 0 : 0.05 }); }
  const vekt = steg.map((s) => Math.max(8, String(s.say || s.text || '').length));
  const W = vekt.reduce((a, b) => a + b, 0);
  const g = [0];
  let acc = 0;
  for (let i = 0; i < n - 1; i++) {
    acc += vekt[i];
    const mal = acc / W;
    const forrige = g[g.length - 1];
    let best = null;
    let bestPoeng = Infinity;
    for (const { x, straff } of ender) {
      if (x <= forrige + 1e-6 || x >= 1 - 1e-6) continue;
      const poeng = Math.abs(x - mal) + straff;
      if (poeng < bestPoeng) { bestPoeng = poeng; best = x; }
    }
    /* Ingen setningsslutt igjen: steget får ingen egen bit (lyden har allerede sagt det) */
    g.push(best == null ? forrige : best);
  }
  g.push(1);
  return g;
}

export class Lydspor {
  constructor(lydfil, steg) {
    this.f = lydfil;
    this.steg = steg;
    this.g = null;
    this.manus = '';
    lydfil.manus.then((m) => { this.manus = m; this.regn(); });
    lydfil.lyd.addEventListener('loadedmetadata', () => this.regn());
    this.regn();
  }

  regn() {
    const D = this.f.varighet();
    if (!Number.isFinite(D) || D <= 0 || !this.manus) return;
    this.g = grenser(this.manus, this.steg).map((x) => x * D);
  }

  /** [start, slutt] i sekunder for steg i, eller null før klippets lengde er kjent. */
  bit(i) { return this.g ? [this.g[i], this.g[i + 1]] : null; }

  /** Spill av for steg i. andel: hvor langt animasjonen er kommet i steget (0–1). */
  spill(i, andel) {
    /* play() er asynkront: steget regnes som «leses» til lyden faktisk har startet (maks 1,5 s) */
    this.venter = performance.now();
    const p = this.start(i, andel);
    Promise.resolve(p).finally(() => { this.venter = 0; });
    return p;
  }

  start(i, andel) {
    const b = this.bit(i);
    if (!b) return this.f.spill(i === 0 ? 0 : null);
    const t = this.f.tid();
    const inni = t >= b[0] - 0.05 && t < b[1] - 0.08;
    if (inni && this.i === i) return this.f.spill();
    this.i = i;
    if (b[1] - b[0] < 0.1) { this.f.pause(); return Promise.resolve(false); }
    return this.f.spill(b[0] + Math.min(Math.max(andel || 0, 0), 0.95) * (b[1] - b[0]));
  }

  /** Nytt steg mens avspilleren står stille: flytt bare lyden. */
  hopp(i) {
    const b = this.bit(i);
    this.i = i;
    if (b) this.f.hopp(b[0]);
  }

  pause() { this.venter = 0; this.f.pause(); }

  /** Kalles hver ramme mens demoen spiller. Pauser ved slutten av stegets bit. Gir true mens steget leses. */
  tikk(i) {
    if (this.i !== i) this.i = i;
    if (this.venter && performance.now() - this.venter < 1500) return true;
    const b = this.bit(i);
    if (!b) return this.f.spiller();
    if (this.f.tid() >= b[1] - 0.04) { this.f.pause(); return false; }
    return this.f.spiller();
  }

  stopp() { this.f.stopp(); }
}
