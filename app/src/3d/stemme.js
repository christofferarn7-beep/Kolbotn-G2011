/*
 * 3d/stemme.js – norsk talesyntese i nettleseren (som i 2.0). Innleste lydfiler (bot 6) kobles inn
 * gjennom valg.stemme i avspilleren og går foran denne når de finnes.
 */
export const Stemme = {
  stemme: null,
  sjekket: false,
  norsk: null,
  finn() {
    if (!('speechSynthesis' in window)) { this.norsk = false; return; }
    const alle = window.speechSynthesis.getVoices() || [];
    if (!alle.length) return;
    this.sjekket = true;
    const no = alle.filter((v) => /^(nb|no|nn)([-_]|$)/i.test(v.lang) || /norw|norsk|bokm/i.test(v.name));
    const pref = ['Nora', 'Pernille', 'Finn', 'Google norsk', 'Iselin', 'Jon'];
    no.sort((a, b) => {
      const ia = pref.findIndex((p) => a.name.indexOf(p) >= 0), ib = pref.findIndex((p) => b.name.indexOf(p) >= 0);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || (b.localService ? 1 : 0) - (a.localService ? 1 : 0);
    });
    this.stemme = no[0] || null;
    this.norsk = !!this.stemme;
  },
  init() {
    if (!('speechSynthesis' in window)) { this.norsk = false; return; }
    this.finn();
    window.speechSynthesis.onvoiceschanged = () => this.finn();
  },
  /* Gjør tekst lettere å lese høyt: «5 m» blir «5 meter» osv. */
  uttale(t) {
    return String(t)
      .replace(/(\d)\s?m\b/g, '$1 meter')
      .replace(/(\d)\s?cm\b/g, '$1 centimeter')
      .replace(/(\d)\s?min\b/g, '$1 minutter')
      .replace(/(\d)\s?sek\b/g, '$1 sekunder')
      .replace(/(\d)\s?[x×]\s?(\d)/g, '$1 ganger $2')
      .replace(/(\d)\s?[–-]\s?(\d)/g, '$1 til $2')
      .replace(/(\d)\s?%/g, '$1 prosent')
      .replace(/(\d)\s?°/g, '$1 grader')
      .replace(/\s[–-]\s/g, ', ')
      .replace(/«|»/g, '');
  },
  si(tekst, ferdig) {
    if (!('speechSynthesis' in window) || !tekst) { if (ferdig) ferdig(); return null; }
    const u = new SpeechSynthesisUtterance(this.uttale(tekst));
    u.lang = this.stemme ? this.stemme.lang : 'nb-NO';
    if (this.stemme) u.voice = this.stemme;
    u.rate = 1.0;
    let ok = false;
    const slutt = () => { if (!ok) { ok = true; if (ferdig) ferdig(); } };
    u.onend = slutt;
    u.onerror = slutt;
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) synth.cancel();
    synth.speak(u);
    return u;
  },
  stopp() { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); },
  lasOpp() {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.speak(u);
  }
};
