// Plass til stemme (bot 6). Lydfilene lages på forhånd og pakkes med eller ligger i lagets lagring.
// ElevenLabs-nøkkelen kommer aldri i nettleseren. Brukerens valg «Stemme i demoene» ligger under Meg.
import lag from 'virtual:lag';

const NOKKEL = 'lagappen-' + lag.id + '-stemme';
export const stemmePa = () => localStorage.getItem(NOKKEL) !== '0';
export function settStemme(pa) {
  try { localStorage.setItem(NOKKEL, pa ? '1' : '0'); } catch { /* privat modus */ }
}

/** Spill av en forklaring. Bot 6 kobler lyd-id til fil. Returnerer false når lyden ikke finnes ennå. */
export async function spillStemme(lydId) {
  if (!stemmePa() || !lydId) return false;
  return false;
}
