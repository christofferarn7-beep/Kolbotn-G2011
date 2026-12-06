# Kolbotn G2011 – lagets nettside

Nettside for TG1 i Kolbotn G2011: kalender, spillmodell, utviklingsplan, samtykke fra foresatte, månedlig høydemåling og trenerside.

- Ren HTML, CSS og JavaScript uten byggesteg. Det eneste biblioteket er GSAP (animasjoner), som ligger i `vendor/`. Overskriftene bruker Barlow Condensed fra `fonts/` (SIL OFL). Ingenting hentes fra andre nettsteder.
- Animasjonene er korte og står helt stille når telefonen er satt til redusert bevegelse.
- Innlogging og data ligger i Supabase (EU). Tilgang styres med regler i databasen, ikke i denne koden.
- Nøkkelen i `app.js` er Supabase sin offentlige nøkkel og er laget for å ligge i nettsiden.
- Kontoer lages med engangskoder fra treneren. Ingen e-post sendes.

Innhold som kalender, perioder og spillmodell endres i databasen, ikke her. Trenerne legger inn, endrer og avlyser økter selv på siden (Kalender → Ny økt for laget).

`index.html` laster `app.js?v=…` og `style.css?v=…`. Bytt `v` (f.eks. de første tegnene i en sha256 av de to filene) hver gang en av dem endres. `vendor/gsap.min.js?v=` følger GSAP-versjonen. Da får alle den nye versjonen med en gang, og siden viser «Siden er oppdatert» til dem som har den åpen.

3D-demoene i Egentrening tegnes av `demo3d.js` (ren WebGL). `app.js` laster den med `DEMO_MOTOR` (`demo3d.js?v=…`). Bytt `v` der når `demo3d.js` endres, og bytt deretter `v` i `index.html`, siden `app.js` da også er endret.
