# Lagappen 3.0 – designsystem (skisse til godkjenning)

Retning valgt av Chris: **C Spillerkort** er hovedretningen (kortet, I dag, Meg). **B Garderobetavla** brukes i skjemaene, Trening/spillmodell og Kalender. **Mørk A Kampdag** brukes bare i 3D-demoene. Alt lagspesifikt (navn, farger, logo) kommer fra lagets oppsettfil.

## Prinsipper
1. **Kortet er det ene som får være dristig.** Resten av appen er rolig, lys og lett å skanne. Spillerkortet er mørkt, i lagfargen, med kondensert draktskrift.
2. **Utvikling, ikke rangering.** Søylene viser nå mot forrige runde. Ingen samlet tall, ingen 1–10, ingen sammenligning med andre spillere.
3. **Skjemaer ser ut som en tavle i garderoben.** Lys flate, tynne linjer, nivåer som magneter på en skinne. Rolig nok til at en 15-åring orker 10 minutter.
4. **Lagfarger er data.** Komponentene bruker bare CSS-variabler. Et nytt lag bytter oppsettfil, ikke kode.
5. **Bevegelse bare når den forklarer noe:** søyler som vokser etter ny runde, trykk som kvitteres.

## Filer
- `design/tokens.css` – alle tokens. Lagvariablene har nøytrale standardverdier og overskrives fra oppsettfila.
- `design/lag/<lag>.json` – utkast til oppsettfil (navn, kortnavn, klubb, logo, farger). Bot 4 utvider med Supabase, sesong, tidssone, sted.
- `design/skisser/*.html` – én skisse per skjerm (390 × 844). `index.html` viser alle, `to-lag.html` viser samme side i to lag. `?lag=testlag-fk` bytter lag.
- `design/skisser/skisser.css` / `skisser.js` – komponentene og lagbytte for skissene. Ikke app-kode.
- `design/skjermbilder/` – PNG av hver skisse i begge lagfargene.

## Tokens
**Lag (fra oppsettfila):** `--lag-primar` (knapper, aktiv fane, valgt magnet), `--lag-pa-primar` (tekst på primær), `--lag-sekundar`, `--lag-aksent` (lys aksent på mørke flater, 3D), `--lag-blekk` (lagfarget tekst på lys flate, må være ≥ 4,5:1), `--kort-bg`, `--kort-bg-2` (glans øverst til høyre), `--kort-tekst`, `--kort-tekst-2`, `--kort-na` (søyle nå), `--kort-forrige` (søyle forrige runde), `--kort-spor` (nivålinjer), `--lag-logo` (url).
**Avledet automatisk:** `--lag-tint`, `--lag-tint-2`, `--lag-strek` (color-mix av primær og hvit). Ingen ekstra felt i oppsettfila.
**Felles:** lys app `--app-bg #F1F3F6`, `--flate #FFF`, tekst `--blekk #0E1A2A` / `--blekk-2 #44546A` / `--blekk-3 #5A697C`; tavle `--tavle`, `--tavle-linje`, `--tavle-ramme`; Kampdag `--kamp-bg #08121E`, `--kamp-bane`, `--kamp-tekst`; status `--ok`, `--varsel` (svak fot), `--feil`; `--kjegle`.
**Rom:** 4-trinn (`--s-1` 4px … `--s-10` 40px), sidemarg 18px, trykkflate minst 44px, radier 4/8/14/22px (kort 22, tavle 8: tavla er skarpere enn kortet med vilje).

## Typografi
- **Barlow Condensed 700** (selvhostet, `fonts/`): sidetitler, kortnavn, draktnummer, områdebokstaver, magnetnummer, klokkeslett. Store bokstaver bare på navnet på kortet (draktskrift).
- **Brødtekst:** systemfont (`system-ui`, SF på iPhone, Roboto på Android, Segoe på PC). 16px, linjehøyde 1,5. Ingen tekst under 12px; 11px bare i fanebar og søyleetiketter.
- Skala: 13 / 16 / 17 tekst, 20 / 26 / 34 display, 38 kortnavn, 52 initialer.

## Komponenter
- **Spillerkort:** mørk lagflate med svak glans og logoen som vannmerke (7 %). Bilde eller initialer 104 × 128 til venstre, draktnummer som merke nede i bildet. Navn i 38px store bokstaver, posisjon under. Lagmerke (logo + kortnavn) øverst til høyre. Uten bilde: initialer + nummer + «Legg inn bilde» på kortet, kortet er like komplett. Før første runde: stiplede søyler og «Kom i gang».
- **Søyle:** fem kolonner A–E på nivålinjer 1–5. Forrige runde = smal søyle bak til venstre (`--kort-forrige`), nå = lys søyle foran til høyre (`--kort-na`), skilt med en 3px kant i kortfargen. Forklaring under. Ingen tall på søylene. E viser rutine-andel (ukesjekk), ikke nivå.
- **Brikke:** pille med kode (C4) i lagfarge og navn. Brukes for de 3 prioriteringene.
- **Nivåvelger (B):** fem runde magneter (44px) på en skinne, `role="radio"`, piltaster flytter. Valgt nå = fylt lagfarge. Ønsket nivå = hvit magnet med tykk lagfarget ring. Forrige runde = liten prikk under. Nivåteksten fra skalaen står under og oppdateres (`aria-live`). Svak fot: egen blokk i varselfarge med merket «Svak fot» (tekst + ikon, ikke bare farge) og en sammenligningsstrek høyre/venstre.
- **Fanebar:** fem faner, ikon + tekst alltid. Aktiv fane: lagfarget tekst og en pille bak ikonet.
- **Knapper:** primær (lagfarge, 52px), sekundær (hvit med lagstrek), tekst. Trykk: `scale(0.97)` på 140ms. Hover bare på mus.
- **Tavle (B):** lys flate, 1px ramme, 8px radius. Linjer bare i skrivefelt (32px linjeavstand). Prioritetsplasser og kalenderhendelser er «magneter» med liten skygge. Egen kalender = stiplet kant.
- **Kampdag (A):** mørk flate for 3D (bot 5 tegner i den). Kontroller i glassknapper øverst, stor spill-knapp i lagaksent under. Kjegler i felles oransje.

## Hvor A, B og C brukes
| Side | Retning |
|---|---|
| I dag | C: neste økt som mørkt lagkort, «Logg økta» først når økta ikke er logget |
| Utvikling | C: kortet, brikker, kommentar. B: egenevaluering, 6-månedersplan, månedsplan |
| Trening | B: lister og spillmodell. A: demoflaten |
| Kalender | B |
| Meg | C: minikort, lyse lister |

## Bevegelse (emil-design-eng; GSAP kommer i app-kjernen)
- **Søylene vokser** fra forrige rundes høyde til ny (620ms, `--ease-out`) bare når en ny runde er levert. Bevegelsen viser framgangen. Ikke ved hver sidevisning.
- **Kortvipp:** lett vipp (maks 6°) med drag/gyro og glans i `--kort-na` som følger vinkelen. Fjær, ingen sprett. Bare på kortet.
- **Trykk:** 0.97 på knapper, 0.94 på magneter, 140ms. Valgt magnet bytter farge på 180ms.
- **Skuffer/ark** (logg økta, bildevalg): inn 380ms `--ease-skuff`, ut raskere.
- Aldri animasjon på fanebytte eller tastatur. Aldri fra `scale(0)`.
- **`prefers-reduced-motion: reduce`:** søyler står ferdig, ingen vipp, ingen trykk-skalering, skuffer toner inn (160ms) i stedet for å gli. Brukeren kan også slå på «Mindre bevegelse» under Meg.

## Tilgjengelighet
- Kontrast (WCAG 2.1), Kolbotn / Testlag FK: kortnavn hvit på kortet 15,8 / 15,0:1; sekundærtekst på kortet 9,6 / 10,0:1 (6,9 / 6,8 på glansen); søyle nå mot kortet 9,5 / 9,3:1; søyle forrige mot kortet 5,1 / 5,3:1 (3,7 / 3,6 på glansen); hvit på primærknapp 7,3 / 6,8:1; lagblekk på app-bakgrunn 7,5 / 7,4:1. Felles: `--blekk-3` 5,0:1, varsel 6,1:1 på varselbakgrunn.
- Nå og forrige skilles også på plassering og bredde, ikke bare farge (1,9 / 1,8:1 mellom dem).
- Fokus: 2px luft + 2px ring i lagfargen (lys aksent på mørke flater). Alle trykkflater ≥ 44px.
- Søylene har `role="img"` med tekst som beskriver framgangen.

## Nytt lag: bytte farger og logo
1. Kopier `design/lag/kolbotn-g2011.json` til `design/lag/<nytt-lag>.json`.
2. Fyll inn `navn`, `kortnavn`, `klubb`, `logo` (sti fra repo-roten, SVG eller PNG) og `farger`.
3. Sjekk kontrast: `kort.tekst` og `kort.tekst2` ≥ 4,5:1 mot begge kortfargene, `kort.na` og `kort.forrige` ≥ 3:1 mot kortet, `paPrimar` ≥ 4,5:1 mot `primar`, `blekk` ≥ 4,5:1 mot `#F1F3F6`.
4. Ferdig. Ingen kode endres. Appen bør sette fargene før første opptegning (i bygget), så de ikke glir inn fra standardfargene.
