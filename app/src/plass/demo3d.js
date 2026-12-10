// Plass til 3D-demoene (bot 5). Trening-siden kaller monterDemo med den mørke flaten (.kamp-flate.plass-3d)
// og demoens id. Bot 5 bytter ut innholdet her med three.js-motoren (pakket med, ingen CDN), som leser
// demo-spec fra tabellen `demos`. Returner en funksjon som rydder opp (stopper animasjon, frigjør WebGL).
export function monterDemo(flate, demoId) {
  flate.dataset.demo = demoId || '';
  return () => {};
}
