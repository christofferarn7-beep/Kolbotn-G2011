// Ikonsettet fra designet (24px, strek 1.8). Legges inn én gang som skjult <svg> med hidden-attributt
// (ikke style="display:none", som CSP stopper).
const IKONER = {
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
  'i-lyn': '<path d="M13.4 2.8 5.6 13.3h6l-1 7.9 7.8-10.6h-6z"/>',
  'i-vekt': '<path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11"/>',
  'i-balanse': '<path d="M4 16h16"/><path d="M9.2 16a2.8 2.8 0 0 0 5.6 0"/><path d="M12 13V8.2"/><path d="M8.2 10.4 12 8.2l3.8 2.2"/><circle cx="12" cy="5.2" r="1.7"/>',
  'i-loper': '<circle cx="14.5" cy="4.8" r="1.8"/><path d="M8 9.5l3.5-2 3 2.5 2.5 1.5M11.5 7.5l-1.5 6 4 3-1 4.5M10 13.5l-3.5 3.5H4"/>',
  'i-bok': '<path d="M4.5 5.5c2.5-1 5-1 7.5.5v13c-2.5-1.5-5-1.5-7.5-.5zM19.5 5.5c-2.5-1-5-1-7.5.5v13c2.5-1.5 5-1.5 7.5-.5z"/>',
  'i-tavle': '<rect x="3.5" y="4.5" width="17" height="12" rx="1.5"/><path d="M8 20l4-3.5 4 3.5"/><circle cx="8.5" cy="10.5" r="1.4"/><path d="M12 9l3.5 3M15.5 9 12 12"/>',
  'i-hoyde': '<path d="M8 3.5v17M5.5 6 8 3.5 10.5 6M5.5 18 8 20.5 10.5 18"/><path d="M14 6h5M14 10h3M14 14h5M14 18h3"/>',
  'i-skjold': '<path d="M12 3.5 19 6v5.5c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  'i-pil-opp': '<path d="M12 19V6M6.5 11.5 12 6l5.5 5.5"/>'
};

export function leggInnIkoner() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('hidden', '');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = Object.entries(IKONER).map(([id, d]) => `<symbol id="${id}" viewBox="0 0 24 24">${d}</symbol>`).join('');
  document.body.prepend(svg);
}

/** <svg> som bruker et ikon fra settet. Alltid aria-hidden: teksten ved siden av bærer meningen. */
export const ikon = (id, klasse = '') => `<svg class="ikon ${klasse}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
