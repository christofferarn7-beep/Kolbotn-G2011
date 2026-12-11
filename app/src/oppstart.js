// Henter det appen trenger etter innlogging: hvem jeg er (hentMeg) og lagdelen fra 2.0 (lastLag).
// Kaster aldri: feiler noe, kommer { feil } tilbake, så skallet kan vise en rolig feilside i stedet for å
// bli stående på «Laster». Testet med falsk klient i scripts/test-datalag.mjs.
export async function lastOppstart(data) {
  try {
    const meg = await data.hentMeg();
    if (!meg?.rolle) throw new Error('Fant ikke profilen din.');
    const L = await data.lastLag(meg);
    return { meg, L };
  } catch (e) {
    return { feil: e instanceof TypeError ? new Error('Fikk ikke kontakt med serveren. Sjekk nettet og prøv igjen.') : e };
  }
}

/** Feilsiden: samme for alle roller. Knappene kobles i main.js (data-proev-igjen, data-logg-ut). */
export function oppstartFeilHtml(melding, esc) {
  return `<main class="skjerm" id="innhold"><h1 class="h1" tabindex="-1">Fikk ikke lastet appen</h1>
    <p class="brod-2">${esc(melding || 'Noe gikk galt.')}</p>
    <p class="meta">Prøv igjen om litt. Hjelper ikke det, kan du logge ut og inn igjen.</p>
    <div class="knapper-rad"><button type="button" class="knapp primar" data-proev-igjen>Prøv igjen</button>
    <button type="button" class="knapp sekundar" data-logg-ut>Logg ut</button></div></main>`;
}
