// «Se appen som spiller/forelder» (treneren): datalaget pakkes inn, så alt som skriver stoppes
// mens treneren ser appen som en annen. Bare lesing slipper gjennom (tillatt-liste, ikke forbudsliste:
// en ny skrivefunksjon blir stoppet uten at noen må huske å legge den til her).
// Tilstanden ligger bare i minnet: etter omlasting er treneren seg selv igjen.

/** Funksjoner som bare leser (eller logger ut / glemmer minnet). Alt annet regnes som skriving. */
const LESER = /^(hent|last|finn|innlogget$|glemLag$|loggUt$)/;

export const ikkeMuligTekst = (rolle) => `Ikke mulig når du ser som ${rolle === 'forelder' ? 'forelder' : 'spiller'}.`;

/** kilde: datakilden (demo eller supabase). Gir { data, start, slutt, aktiv }. */
export function lagSomData(kilde) {
  let som = null; // { rolle, navn } når treneren ser som en annen
  const data = {};
  for (const [navn, f] of Object.entries(kilde)) {
    if (typeof f !== 'function' || LESER.test(navn)) { data[navn] = f; continue; }
    data[navn] = (...a) => (som ? Promise.reject(new Error(ikkeMuligTekst(som.rolle))) : f(...a));
  }
  return {
    data,
    start: (info) => { som = { rolle: info.rolle, navn: info.navn }; },
    slutt: () => { som = null; },
    aktiv: () => som
  };
}

/**
 * Lager «meg» for den treneren vil se som, ut fra trenerens lagdata (L.trener).
 * valg = { rolle: 'spiller'|'forelder', spiller: id, forelder?: profil-id }
 */
export async function megSom(data, t, valg) {
  const spiller = await data.finnSpiller(valg.spiller);
  if (!spiller) throw new Error('Fant ikke spilleren.');
  if (valg.rolle === 'forelder') {
    const p = t.profiler.find((x) => x.id === valg.forelder);
    if (!p) throw new Error('Fant ikke forelderen.');
    return { id: p.id, brukernavn: p.username || '', rolle: 'forelder', navn: p.full_name || 'Forelder', spiller };
  }
  const p = t.profiler.find((x) => x.role === 'spiller' && x.player_id === spiller.id);
  return { id: p?.id || 'som-' + spiller.id, brukernavn: p?.username || '', rolle: 'spiller', navn: spiller.navn, spiller };
}
