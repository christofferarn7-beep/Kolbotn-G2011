// Utviklingsskjemaet: bare koder og nøytrale plassholdere. Skjemaets tekster (nivåskala, områder, punkter,
// hjelpespørsmål) ligger i databasen (v3.nivaskala, v3.omrader, v3.punkter) og står IKKE i repoet.
// Dette er reserven når databasen ikke svarer. Demoen har egne oppdiktede tekster (demo-punkter.js).
// `sider: true` = høyre og venstre som to verdier. kilde: 'spiller' (rutinesjekken) eller 'belastning' (øktloggen).
export const NIVAER = [1, 2, 3, 4, 5].map((n) => 'Nivå ' + n);

export const KORTNAVN = { A: 'Mentalt', B: 'Spill­forståelse', C: 'Teknikk', D: 'Fysisk', E: 'Rutiner' };

export const KODER = {
  A: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A11', 'A12', 'A13', 'A15', 'A16', 'A17'],
  B: Array.from({ length: 15 }, (_, i) => 'B' + (i + 1)),
  C: ['C1', 'C2', 'C4', 'C6', 'C8', 'C10', 'C12', 'C14', 'C16', 'C17', 'C18', 'C19', 'C20'],
  D: Array.from({ length: 9 }, (_, i) => 'D' + (i + 1)),
  E: Array.from({ length: 7 }, (_, i) => 'E' + (i + 1)),
  F: Array.from({ length: 6 }, (_, i) => 'F' + (i + 1))
};
export const MED_SIDER = new Set(['C2', 'C4', 'C6', 'C8', 'C10', 'C12', 'C14']);
export const FRA_BELASTNING = new Set(['E1']);

/** Bygger områdene A–D, rutinene (E, bare de spilleren fyller ut) og F fra en navnefunksjon. */
export function byggSkjema(navnFor, omradeNavn) {
  const punkt = (kode) => ({ kode, navn: navnFor(kode), sporsmal: '', sider: MED_SIDER.has(kode), kilde: FRA_BELASTNING.has(kode) ? 'belastning' : 'spiller', lenker: [] });
  return {
    omrader: ['A', 'B', 'C', 'D'].map((k) => ({ kode: k, navn: omradeNavn(k), kort: KORTNAVN[k], punkter: KODER[k].map(punkt) })),
    rutiner: KODER.E.map(punkt).filter((p) => p.kilde === 'spiller'),
    fritt: KODER.F.map(punkt)
  };
}

const RESERVE = byggSkjema((kode) => 'Punkt ' + kode, (k) => 'Område ' + k);
export const OMRADER = RESERVE.omrader;
export const RUTINER = RESERVE.rutiner;
export const FRITT = RESERVE.fritt;

export const allePunkter = (omrader) => omrader.flatMap((o) => o.punkter);

// Lagets sider (public.pages, slug) og hvor de ligger i 3.0. Brukes for koblinger av typen «spillmodell».
const SIDE_RUTE = { spillmodell: 'trening/spillmodell', utviklingsplan: 'trening/plan', treningsbank: 'trening/bank' };
export const sideLenke = (slug) => '#/' + (SIDE_RUTE[slug] || 'trening');
