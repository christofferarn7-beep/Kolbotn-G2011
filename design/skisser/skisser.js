/* Lagappen 3.0 – hjelpeskript for skissene.
   1) Leser lag fra ?lag=<id> (standard: kolbotn-g2011) og henter ../lag/<id>.json.
   2) Setter lagfarger og logo som CSS-variabler på :root. Komponentene kjenner bare variablene.
   3) Tegner ikonsett og fanebar, og setter søylehøyder fra data-* (ingen inline-stil = CSP-vennlig).
   Hvis fila åpnes direkte (file://) kan nettleseren nekte fetch. Da brukes SPEIL under,
   som er en kopi av json-filene. Hold dem like – json-fila er fasiten. */
(function () {
  'use strict';

  var SPEIL = {
    'kolbotn-g2011': { navn: 'Kolbotn G2011', kortnavn: 'G2011', logo: 'img/kolbotn-logo.png', logoAlt: 'Kolbotn IL',
      farger: { primar: '#11589A', paPrimar: '#FFFFFF', sekundar: '#FFFFFF', aksent: '#7CC4FF', blekk: '#0F4F8A',
        kort: { bakgrunn: '#0B2244', bakgrunn2: '#14396B', tekst: '#FFFFFF', tekst2: '#B7CBE3', na: '#8FD0FF', forrige: '#5A95D8', spor: 'rgba(255, 255, 255, 0.14)' } } },
    'testlag-fk': { navn: 'Testlag FK G2011', kortnavn: 'TFK', logo: 'design/lag/testlag-fk-logo.svg', logoAlt: 'Testlag FK',
      farger: { primar: '#12684A', paPrimar: '#FFFFFF', sekundar: '#F3C74B', aksent: '#F3C74B', blekk: '#0E5A3F',
        kort: { bakgrunn: '#0D2C22', bakgrunn2: '#174A39', tekst: '#FFFFFF', tekst2: '#BFD9CC', na: '#F3C74B', forrige: '#5AA885', spor: 'rgba(255, 255, 255, 0.14)' } } }
  };

  var params = new URLSearchParams(location.search);
  var lagId = (params.get('lag') || 'kolbotn-g2011').replace(/[^a-z0-9-]/g, '');
  var ROT = '../../'; // fra design/skisser/ til repo-roten

  function settLag(lag) {
    var f = lag.farger, k = f.kort, s = document.documentElement.style;
    var map = {
      '--lag-primar': f.primar, '--lag-pa-primar': f.paPrimar, '--lag-sekundar': f.sekundar,
      '--lag-aksent': f.aksent, '--lag-blekk': f.blekk,
      '--kort-bg': k.bakgrunn, '--kort-bg-2': k.bakgrunn2, '--kort-tekst': k.tekst, '--kort-tekst-2': k.tekst2,
      '--kort-na': k.na, '--kort-forrige': k.forrige, '--kort-spor': k.spor
    };
    Object.keys(map).forEach(function (n) { if (map[n]) s.setProperty(n, map[n]); });
    var logo = ROT + lag.logo;
    s.setProperty('--lag-logo', 'url("' + logo + '")');
    document.querySelectorAll('[data-lag-logo]').forEach(function (img) { img.src = logo; img.alt = lag.logoAlt || lag.navn; });
    document.querySelectorAll('[data-lag-navn]').forEach(function (el) { el.textContent = lag.navn; });
    document.querySelectorAll('[data-lag-kortnavn]').forEach(function (el) { el.textContent = lag.kortnavn; });
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = f.primar;
    // slå på overganger først etter at lagfargene er tegnet, ellers glir de fra standardfargen
    requestAnimationFrame(function () { requestAnimationFrame(function () { document.documentElement.classList.add('lag-klar'); }); });
  }

  function hentLag() {
    return fetch('../lag/' + lagId + '.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(function () { return SPEIL[lagId] || SPEIL['kolbotn-g2011']; });
  }

  /* ---------- Ikoner (egne, 24px, strek 1.8) ---------- */
  var IKONER = {
    'i-idag': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
    'i-utvikling': '<path d="M4 20h16"/><rect x="5" y="12" width="3.2" height="8" rx="1"/><rect x="10.4" y="8" width="3.2" height="12" rx="1"/><rect x="15.8" y="4" width="3.2" height="16" rx="1"/>',
    'i-trening': '<path d="M9.4 4.5h5.2L18 18H6z"/><path d="M7.4 12.6h9.2"/><path d="M3.5 20.5h17"/>',
    'i-kalender': '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h2M14 14h2M8 17h2"/>',
    'i-meg': '<path d="M8.5 3.5 4 6l1.6 4.2L7.5 9.6V20.5h9V9.6l1.9.6L20 6l-4.5-2.5c-.6 1.6-1.9 2.5-3.5 2.5S9.1 5.1 8.5 3.5z"/>',
    'i-chevron': '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    'i-tilbake': '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    'i-pluss': '<path d="M12 5v14M5 12h14"/>',
    'i-x': '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    'i-kamera': '<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3V19H4z"/><circle cx="12" cy="13.3" r="3.3"/>',
    'i-spill': '<path d="M8.5 5.8v12.4L18.5 12z" fill="currentColor" stroke="none"/>',
    'i-lyd': '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
    'i-roter': '<path d="M4.5 12a7.5 7.5 0 0 1 13-5.1M19.5 12a7.5 7.5 0 0 1-13 5.1"/><path d="M17.8 3.2v3.9h-3.9M6.2 20.8v-3.9h3.9"/>',
    'i-sjekk': '<path d="M5 12.5l4.2 4.2L19 7"/>',
    'i-las': '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    'i-klokke': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    'i-sted': '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    'i-kommentar': '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/>',
    'i-ball': '<circle cx="12" cy="12" r="8.5"/><path d="M12 8.2l3.4 2.5-1.3 4h-4.2l-1.3-4z"/><path d="M12 3.5v4.7M15.4 10.7l4.3-1.4M14.1 14.7l2.7 3.7M9.9 14.7l-2.7 3.7M8.6 10.7 4.3 9.3"/>',
    'i-loper': '<circle cx="14.5" cy="4.8" r="1.8"/><path d="M8 9.5l3.5-2 3 2.5 2.5 1.5M11.5 7.5l-1.5 6 4 3-1 4.5M10 13.5l-3.5 3.5H4"/>',
    'i-bok': '<path d="M4.5 5.5c2.5-1 5-1 7.5.5v13c-2.5-1.5-5-1.5-7.5-.5zM19.5 5.5c-2.5-1-5-1-7.5.5v13c2.5-1.5 5-1.5 7.5-.5z"/>',
    'i-tavle': '<rect x="3.5" y="4.5" width="17" height="12" rx="1.5"/><path d="M8 20l4-3.5 4 3.5"/><circle cx="8.5" cy="10.5" r="1.4"/><path d="M12 9l3.5 3M15.5 9 12 12"/>',
    'i-hoyde': '<path d="M8 3.5v17M5.5 6 8 3.5 10.5 6M5.5 18 8 20.5 10.5 18"/><path d="M14 6h5M14 10h3M14 14h5M14 18h3"/>',
    'i-skjold': '<path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    'i-bevegelse': '<path d="M4 12h3M17 12h3M12 4v3M12 17v3"/><circle cx="12" cy="12" r="3"/>',
    'i-pil-opp': '<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>'
  };
  function sprite() {
    var s = '<svg xmlns="http://www.w3.org/2000/svg" style="display:none" aria-hidden="true">';
    Object.keys(IKONER).forEach(function (id) { s += '<symbol id="' + id + '" viewBox="0 0 24 24">' + IKONER[id] + '</symbol>'; });
    var div = document.createElement('div');
    div.innerHTML = s + '</svg>';
    var svg = div.firstChild; svg.removeAttribute('style'); svg.setAttribute('hidden', '');
    document.body.prepend(svg);
  }

  /* ---------- Fanebar ---------- */
  var FANER = [
    ['idag', 'I dag', 'i-dag.html', 'i-idag'],
    ['utvikling', 'Utvikling', 'utvikling.html', 'i-utvikling'],
    ['trening', 'Trening', 'trening.html', 'i-trening'],
    ['kalender', 'Kalender', 'kalender.html', 'i-kalender'],
    ['meg', 'Meg', 'meg.html', 'i-meg']
  ];
  function lenke(href) { return href + (lagId !== 'kolbotn-g2011' ? '?lag=' + lagId : ''); }
  function fanebar() {
    var nav = document.querySelector('[data-fanebar]');
    if (!nav) return;
    var aktiv = nav.getAttribute('data-fanebar');
    nav.className = 'fanebar';
    nav.setAttribute('aria-label', 'Hovedmeny');
    nav.innerHTML = FANER.map(function (f) {
      return '<a class="fane" href="' + lenke(f[2]) + '"' + (f[0] === aktiv ? ' aria-current="page"' : '') + '>' +
        '<span class="fane-ikon"><svg class="ikon" aria-hidden="true"><use href="#' + f[3] + '"/></svg></span>' + f[1] + '</a>';
    }).join('');
  }

  /* ---------- Data-drevne høyder ---------- */
  function hoyder() {
    // Søyler: data-na / data-forrige er nivå 1–5 (E: andel 0–5). Høyde = nivå / 5.
    document.querySelectorAll('.soyle').forEach(function (el) {
      var na = parseFloat(el.dataset.na), fo = parseFloat(el.dataset.forrige);
      var naEl = el.querySelector('.soyle-na'), foEl = el.querySelector('.soyle-forrige');
      if (naEl && !isNaN(na)) {
        naEl.style.setProperty('--h', (na / 5 * 100).toFixed(1));
        // vokser fra forrige rundes høyde til ny – bevegelsen viser framgangen
        if (!isNaN(fo)) naEl.style.setProperty('--fra', Math.min(1, fo / na).toFixed(3));
      }
      if (foEl && !isNaN(fo)) foEl.style.setProperty('--h', (fo / 5 * 100).toFixed(1));
    });
    document.querySelectorAll('[data-h]').forEach(function (el) { el.style.setProperty('--h', el.dataset.h); });
    document.querySelectorAll('[data-v]').forEach(function (el) { el.style.setProperty('--v', el.dataset.v); });
    // Spill av søylene etter to bilder (respekterer prefers-reduced-motion via tokens)
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      document.querySelectorAll('.soyler').forEach(function (s) { s.classList.add('inne'); });
    }); });
  }

  /* ---------- Enkle skisse-interaksjoner (nivåvelger, brytere, valg) ---------- */
  function interaksjon() {
    document.addEventListener('click', function (e) {
      var m = e.target.closest('.magnet');
      if (m) {
        m.parentElement.querySelectorAll('.magnet').forEach(function (x) { x.setAttribute('aria-checked', 'false'); x.tabIndex = -1; });
        m.setAttribute('aria-checked', 'true'); m.tabIndex = 0;
        var ut = document.getElementById(m.parentElement.dataset.tekst);
        if (ut && m.dataset.tekst) ut.innerHTML = '<b>' + m.textContent + '</b> ' + m.dataset.tekst;
        return;
      }
      var b = e.target.closest('.bryter');
      if (b) { b.setAttribute('aria-checked', b.getAttribute('aria-checked') === 'true' ? 'false' : 'true'); return; }
      var v = e.target.closest('[data-gruppe]');
      if (v) {
        document.querySelectorAll('[data-gruppe="' + v.dataset.gruppe + '"]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
        v.setAttribute('aria-pressed', 'true');
      }
    });
    // Piltaster i radiogrupper
    document.addEventListener('keydown', function (e) {
      var m = e.target.closest && e.target.closest('.magnet');
      if (!m || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      var alle = Array.prototype.slice.call(m.parentElement.querySelectorAll('.magnet'));
      var i = alle.indexOf(m) + (e.key === 'ArrowRight' ? 1 : -1);
      if (alle[i]) { alle[i].click(); alle[i].focus(); e.preventDefault(); }
    });
    // Behold ?lag= i lenker mellom skissene
    if (lagId !== 'kolbotn-g2011') {
      document.querySelectorAll('a[href$=".html"]:not([data-lag-valg])').forEach(function (a) {
        if (a.getAttribute('href').indexOf('?') < 0) a.setAttribute('href', a.getAttribute('href') + '?lag=' + lagId);
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    sprite(); fanebar(); interaksjon();
    document.querySelectorAll('iframe[data-skisse]').forEach(function (f) { f.src = lenke(f.dataset.skisse + '.html'); });
    document.querySelectorAll('[data-lag-valg]').forEach(function (a) { if (a.dataset.lagValg === lagId) a.setAttribute('aria-current', 'page'); });
    hentLag().then(function (lag) { settLag(lag); hoyder(); });
  });
})();
