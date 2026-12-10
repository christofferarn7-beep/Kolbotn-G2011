// Bevegelse med GSAP (DESIGN.md, «Bevegelse»): søylene vokser fra forrige runde når en ny runde er levert,
// og kortet vipper lett når det dras. Ingenting beveger seg ved redusert bevegelse.
// Gyro er AV (Chris' valg 10. des.).
import { gsap } from 'gsap';
import lag from 'virtual:lag';

const SETT = 'lagappen-' + lag.id + '-sett-runde';
const MINDRE = 'lagappen-' + lag.id + '-mindre-bevegelse';
const media = window.matchMedia('(prefers-reduced-motion: reduce)');

export const mindreValgt = () => localStorage.getItem(MINDRE) === '1';
export const rolig = () => media.matches || mindreValgt();

export function settMindreBevegelse(pa) {
  try { pa ? localStorage.setItem(MINDRE, '1') : localStorage.removeItem(MINDRE); } catch { /* privat modus */ }
  document.documentElement.classList.toggle('mindre-bevegelse', rolig());
}
document.documentElement.classList.toggle('mindre-bevegelse', rolig());

/** Søylene: høyde fra data-na/data-forrige (nivå 0–5). Vokser bare første gang en ny runde vises. */
export function soyler(kort, rundeId) {
  const nye = [];
  kort.querySelectorAll('.soyle').forEach((el) => {
    const na = parseFloat(el.dataset.na), fo = parseFloat(el.dataset.forrige);
    const naEl = el.querySelector('.soyle-na'), foEl = el.querySelector('.soyle-forrige');
    if (naEl && na > 0) {
      naEl.style.setProperty('--h', (na / 5 * 100).toFixed(1));
      nye.push([naEl, fo > 0 ? Math.min(1, fo / na) : 0.2]);
    }
    if (foEl && fo > 0) foEl.style.setProperty('--h', (fo / 5 * 100).toFixed(1));
  });
  if (!rundeId || localStorage.getItem(SETT) === rundeId) return;
  try { localStorage.setItem(SETT, rundeId); } catch { /* privat modus */ }
  if (rolig()) return;
  nye.forEach(([el, fra], i) => gsap.fromTo(el, { scaleY: fra }, { scaleY: 1, duration: 0.62, delay: 0.12 + i * 0.05, ease: 'expo.out', clearProps: 'transform' }));
}

/** Lett vipp (maks 6°) mens kortet dras, med glans i lagfargen. Fjær tilbake, ingen sprett. */
export function vipp(kort) {
  if (rolig() || !window.PointerEvent) return () => {};
  kort.classList.add('kan-vippe');
  gsap.set(kort, { transformPerspective: 900 });
  const rx = gsap.quickTo(kort, 'rotationX', { duration: 0.4, ease: 'power3.out' });
  const ry = gsap.quickTo(kort, 'rotationY', { duration: 0.4, ease: 'power3.out' });
  let aktiv = null;
  const flytt = (e) => {
    if (e.pointerId !== aktiv) return; // ignorer finger nr. 2
    const r = kort.getBoundingClientRect();
    const x = gsap.utils.clamp(-1, 1, ((e.clientX - r.left) / r.width) * 2 - 1);
    const y = gsap.utils.clamp(-1, 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    ry(x * 6); rx(-y * 6);
    gsap.set(kort, { '--gx': ((x + 1) * 50).toFixed(0) + '%', '--gy': ((y + 1) * 50).toFixed(0) + '%' });
  };
  const ned = (e) => {
    if (aktiv !== null || e.target.closest('a, button')) return;
    aktiv = e.pointerId;
    gsap.to(kort, { '--glans': 1, duration: 0.2, overwrite: 'auto' });
    flytt(e);
  };
  const slipp = (e) => {
    if (e.pointerId !== aktiv) return;
    aktiv = null;
    rx(0); ry(0);
    gsap.to(kort, { '--glans': 0, duration: 0.3, overwrite: 'auto' });
  };
  kort.addEventListener('pointerdown', ned);
  window.addEventListener('pointermove', flytt);
  window.addEventListener('pointerup', slipp);
  window.addEventListener('pointercancel', slipp);
  return () => {
    window.removeEventListener('pointermove', flytt);
    window.removeEventListener('pointerup', slipp);
    window.removeEventListener('pointercancel', slipp);
  };
}
