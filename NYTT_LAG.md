# Nytt lag i lagappen 3.0

Versjon 2, 18. desember 2026. Erstatter forrige `NYTT_LAG.md`.

Slik får et nytt lag sin egen app. Koden endres ikke for ett lag: alt som gjelder laget står i `app/lag/<id>.json` og mappa `app/lag/<id>/`.

Nytt i versjon 2:
- **Databasen kan settes opp fra repoet.** Før manglet 11 av de 15 migrasjonene og edge-funksjonen `konto`. De fantes bare i Kolbotn-prosjektet, derfor sto steg 3 som «(kommer)». Fase 0 fikser det én gang.
- **Ny innlogging.** Spillere og foreldre blir med via en lenke og godkjennes av treneren, uten kode. Alle kan bytte brukernavn selv. Face ID og fingeravtrykk kan slås på.
- **Sikkerhetskrav for alle lag, også Kolbotn:** egen adresse per lag, to-trinn for trenere håndhevet i databasen, hovedtrener-rolle og kontologg.

Fase 0 og 1 gjøres én gang og gjelder alle lag. Fase 2 gjentas for hvert nye lag.

Regler som alltid gjelder:
- Endringer i en database som er i bruk, bare etter «ja» fra Chris.
- Den hemmelige nøkkelen, Supabase-tokenet og persondata skal aldri inn i repoet eller appen. Punkttekstene (FPN) heller ikke.
- Et krav er ferdig først når det har en test i `supabase/tests/` eller `app/scripts/test-datalag.mjs`.

## Før du starter: dette bestemmer Chris

| Spørsmål | Standard hvis Chris ikke sier noe annet |
|---|---|
| Adresse | Egen adresse for laget: eget domene eller underdomene, eller en egen `*.vercel.app` eller `*.pages.dev`. Aldri `christofferarn7-beep.github.io`. |
| Hovedtrener | Chris. |
| Face ID / fingeravtrykk | På, med brukernavn og passord som reserve. |
| Samtykke | Spillere som er 18 eller eldre, samtykker selv. For yngre spillere avklarer Chris med klubben om foresatte eller spilleren selv skal samtykke. Velges med `"samtykke": "spiller"` i oppsettfila og `lag_innstillinger.samtykke_spiller_selv` i databasen. |
| Moduler | Alt på, unntatt det laget ikke trenger. U19 trenger neppe høydemåling og vekstsoner. Slås av i oppsettfila med `"moduler": { "hoyde": false, "samtaler": false }`. Andre moduler kan ikke slås av ennå. Data som ikke samles inn, kan ikke komme på avveie. |
| Database | Eget Supabase-prosjekt i EU. Se «Mange lag» om pris. |

## Fase 0 – Hele databasen inn i repoet (én gang)

**Ferdig 18. desember 2026** (steg 1–3 og 6). Steg 4 er gjort ved at hele databasen er satt opp fra repoet i Follo U19-prosjektet. Steg 5 (`ny-database.mjs`) gjenstår. Teksten under står som dokumentasjon.

Status 18. desember: Kolbotn-databasen har 15 migrasjoner, repoet bare de fire `v3_*`. Disse mangler:

`trinn1_grunnmur`, `flytt_pg_net_til_extensions`, `hoyde_og_vekstsoner`, `oppmote_i_kalender`, `trinn2_logg_og_mal`, `min_kalender_inspirasjon_egentrening`, `min_kalender_trener_kan_legge_inn`, `feed_bilder_og_beskjeder`, `spillersamtaler`, `demoer_egentrening_3d`, `media_tillat_video`

I tillegg mangler edge-funksjonen `konto`.

1. Les migrasjonene fra `supabase_migrations.schema_migrations` i Kolbotn-prosjektet (bare `select`). Lagre hver som `supabase/migrations/<versjon>_<navn>.sql` med samme versjon og navn som i databasen.
2. Versjonsnumrene på v3-filene i repoet er ikke de samme som i databasen (for eksempel `20261210230000` i repoet mot `20261210211732` i databasen). Rett dem, ellers prøver verktøyene å kjøre dem på nytt i Kolbotn. Sjekk også at innholdet er det samme.
3. Hent `konto` og lagre den som `supabase/functions/konto/index.ts`. Bytt den faste `EMAIL_DOMAIN` mot hemmeligheten `EPOST_DOMENE`, så samme kode virker for alle lag.
4. Kontroller at repoet er fasiten: bygg en tom database fra alle migrasjonene (lokalt eller i en Supabase-gren) og sammenlign tabeller, kolonner, regler, funksjoner og rettigheter med Kolbotn. Er noe endret utenom migrasjonene, legg det inn som en ny migrasjon.
5. Lag `app/scripts/ny-database.mjs` (Fase 2, steg 2).
6. Oppdater `supabase/README.md` og `README.md`.

## Fase 1 – Sikkerhet (alle lag, også Kolbotn)

Dette er bra og skal beholdes: RLS på alle tabeller, rollesjekk i egne funksjoner med fast `search_path`, `vekstsoner` med `security_invoker`, streng CSP, krypterte bilder og ingen e-post. Supabase sine sikkerhetsråd (advisors) viser bare én advarsel (lekkede passord, punkt 6).

Svakhetene er innloggingen og trenerrollen. En trener ser alle spillernes økter, smerter, høyde og utviklingsplaner, og i dag holder det med ett passord. Ingen av kontoene i Kolbotn har to-trinn.

1. **Egen adresse per lag.** Alt på `christofferarn7-beep.github.io` deler lagring i nettleseren. Øvingssidene (`/ovingssider/`) ligger der også. En feil eller et fremmed skript på én av dem kan derfor lese innloggingen i lagappen, også trenernes. Kolbotn flyttes til egen adresse. Alle må da logge inn én gang på nytt, så varsle laget først.
2. **To-trinn for trenere, håndhevet i databasen.** Endre `private.is_coach()` og `v3_intern.er_trener()` så de også krever `(select auth.jwt()->>'aal') = 'aal2'`. Det er bare disse to funksjonene som sjekker trenerrollen direkte, så alle trenerreglene følger med. I appen logger treneren inn og skriver deretter koden fra en kode-app (TOTP, `supabase.auth.mfa`). Første gang settes kode-appen opp. Uten to-trinn ser en trener ingen spillerdata. Mister en trener telefonen, nullstiller hovedtreneren to-trinn. Mister hovedtreneren den, gjøres det i Supabase under Authentication → Users.
3. **Hovedtrener.** Bare hovedtreneren kan lage trenerkoder, godkjenne trenere, endre `profiles.role` og nullstille to-trinn for andre. I dag kan alle trenere lage nye trenerkontoer og lage kode for nytt passord til hvem som helst, også andre trenere. I dag kan trenere også endre alle kolonner i `profiles`. Stram det inn (kolonnerettigheter eller trigger), så ingen kan gjøre seg selv til hovedtrener eller bytte sin egen rolle.
4. **Kontologg.** Ny tabell som logger nye kontoer, godkjenninger, rollebytter, nye passord, nullstilt to-trinn og brukernavnbytter: hvem, hva og når. Skrives bare av databasen og `konto`. Bare hovedtreneren kan lese den, og ingen kan endre eller slette.
5. **`konto`.**
   - Koder på minst 12 tegn fra kryptografisk tilfeldighet, uten tegn som forveksles (0/O, 1/I/L). I dag er det 10 heksadesimale tegn (0–9 og A–F).
   - Maks 10 feil forsøk per time per IP. Forsøkene logges i en tabell.
   - Kodene gjelder i 7 dager (i dag 14).
   - Fjern `detalj` fra feilsvarene.
   - CORS bare for lagets adresse (i dag `*`).
6. **Passord** for dem som ikke bruker Face ID: minst 10 tegn med både bokstaver og tall. Sett kravet i Supabase (Authentication → Providers → Email), i appen (`sjekkPassord` og hjelpetekstene) og i `konto` samtidig. Ellers får brukerne forvirrende feil. Beskyttelse mot lekkede passord krever Pro-plan; slå den på hvis prosjektet kommer dit.
7. **Ingen åpen registrering.** «Allow new users to sign up» skal være av. Kontoer lages bare av `konto`.
8. **Lagringstid.** Avklar med klubben hvor lenge logger, høyde og samtaler skal lagres etter at en spiller slutter, og slett automatisk.
9. **Tester.** Minst disse:
   - trener uten aal2 ser ingen spillerdata
   - vanlig trener kan ikke lage trenerkode, endre roller eller gjøre seg til hovedtrener
   - ventende konto ser ingenting
   - spiller ser ikke andre spilleres data, forelder ser bare sitt eget barn
   - feil koder stoppes etter 10 forsøk
10. **Før lansering:** advisors (sikkerhet) skal være grønne, bortsett fra lekkede passord på gratisplan.

## Ny innlogging

### Bli med uten kode (spillere og foreldre)
1. Treneren lager en «Bli med»-lenke for laget under Trenerverktøy og kan vise den som QR-kode på trening. Lenken har en tilfeldig nøkkel på minst 128 bit etter `#`, så den ikke havner i serverlogger. Den gjelder i 7 dager og kan slås av når som helst.
2. Den som åpner lenken, velger rolle (spiller eller forelder), skriver fullt navn (forelder: også barnets navn) og lager brukernavn og passord.
3. Kontoen lages av `konto` (ny handling `bli_med`), men får **ingen rad i `profiles`** før den er godkjent. Da gjelder alle tilgangsreglene som før, og ventende kontoer ser ingenting. Forespørselen lagres i en egen tabell.
4. Treneren ser «Venter på godkjenning», kobler kontoen til riktig spiller eller barn og trykker Godkjenn eller Avvis. Godkjenningen går gjennom en funksjon som krever trener med aal2. Funksjonen lager profilen og koblingen.
5. Treneren skal kjenne igjen personen før godkjenning, helst på trening. Det skal stå i appen.
6. Forespørsler som ikke er godkjent etter 14 dager, slettes sammen med kontoen. Grensen på 10 forsøk per time per IP gjelder også her.
7. Ingen kan bli trener via lenken. Trenerkontoer lages med kode fra hovedtreneren. Kode brukes også fortsatt for nytt passord.

### Face ID og fingeravtrykk (passkey)
- Supabase har passkey som eksperimentell funksjon. Den krever `@supabase/supabase-js` 2.105 eller nyere (appen har 2.120). Slå den på i klienten med `auth: { experimental: { passkey: true } }` og i Supabase under Authentication → Passkeys.
- Relying Party ID er lagets egen adresse. Velg den én gang: bytter du adresse senere, slutter alle passkeys å virke.
- Etter første innlogging tilbyr appen «Logg inn med Face ID neste gang» (`auth.registerPasskey()`). Innloggingssiden får knappen «Logg inn med Face ID eller fingeravtrykk» (`auth.signInWithPasskey()`). Under Meg kan man se og slette sine passkeys.
- Brukernavn og passord blir værende som reserve, så appen virker også om Supabase endrer funksjonen.
- Ikke regn med at passkey gir aal2 for trenere. Sjekk dokumentasjonen og test før passkey erstatter kode-appen.
- Test på iPhone (Safari) og Android (Chrome) før lansering.
- Slås av og på per lag i oppsettfila: `"innlogging": { "passkey": true }`.

### Bytt brukernavn selv
- Under Meg: «Bytt brukernavn». Ny handling `bytt_brukernavn` i `konto`. Funksjonen har JWT-sjekk slått av, så den må selv sjekke hvem som er logget inn (`admin.auth.getUser(token)`).
- Samme regler som ved ny konto (`^[a-z0-9][a-z0-9._-]{2,29}$`). Navnet må være ledig og ikke brukt av noen andre de siste 90 dagene. Gamle brukernavn lagres i en egen tabell, så ingen kan ta et navn og utgi seg for å være den som hadde det.
- Oppdater både e-posten i Auth (`<brukernavn>@<EPOST_DOMENE>`, `email_confirm: true`) og `profiles.username`. Feiler det ene, rulles det andre tilbake.
- Maks ett bytte per 30 dager. Logges i kontologgen.

### Ikke gjør dette
Innlogging med bare brukernavn, uten passord eller passkey. Da kan alle som vet eller gjetter et brukernavn, logge inn som den personen, og som trener se hele laget.

## Fase 2 – Nytt lag

### Det du trenger
- Node.js 22 eller nyere.
- Lagets navn, kortnavn (maks 8 tegn), klubbnavn, logo (SVG eller PNG) og hovedfarge (#RRGGBB).
- Svarene fra «Før du starter».
- Et Supabase-tilgangstoken fra Chris. Det gis når skriptet kjøres og lagres aldri.

### 1. Installer
```
cd app
npm install
```

### 2. Database
```
npm run ny-database -- --id=<id>
```
Skriptet stopper ved første feil og sier hva som er gjort. Det gjør dette i rekkefølge:
1. Oppretter et Supabase-prosjekt i EU, eller bruker et tomt prosjekt med `--prosjekt=<ref>`.
2. Kjører alle migrasjonene i `supabase/migrations/`, så `seed/felles_startinnhold.sql`, så den private seed-fila med punkttekstene (utenfor repoet).
3. Legger `v3` til i «Exposed schemas» (ikke `v3_intern`).
4. Deployer `konto` med `EPOST_DOMENE=brukere.<id>.invalid`.
5. Setter Auth: åpen registrering av, passordkravet fra Fase 1, og passkey med lagets adresse som Relying Party ID hvis det er på.
6. Lager koden til hovedtreneren og skriver den ut.
7. Kjører testene og advisors, og skriver ut adressen og den **offentlige** nøkkelen (`sb_publishable_…`).

### 3. Oppsettfila
```
npm run nytt-lag -- --id=follo-u19 --navn="Follo U19" --kortnavn=U19 --klubb="Follo FK" --logo=<sti> --primar=#RRGGBB --supabase-url=<fra steg 2> --supabase-nokkel=<fra steg 2> --sted="<bane>"
```
Skriptet
- lager `app/lag/<id>.json` og kopierer logoen til `app/lag/<id>/`,
- regner ut kortfarger, tekstfarger og søylefarger fra hovedfargen og sjekker kontrasten (WCAG AA),
- bygger appen for laget og sjekker bygget.

Målet er én kommando: `npm run nytt-lag -- <feltene> --ny-database` kjører steg 2 og fyller inn adresse og nøkkel selv.

Nye felt i versjon 2: `adresse`, `innlogging`, `samtykke` og `moduler`. Andre felt: `sesong` (navn og perioder for 6-månedersplanene), `tidssone` og `sted` (standardsted for økter). `forrigeOkt` brukes bare når en eldre app ligger på samme adresse; utelat den for nye lag.

Vil du justere fargene selv, rett i `app/lag/<id>.json` og bygg på nytt (steg 4). Kontrollen står i `design/DESIGN.md` under «Nytt lag». App-ikoner i PNG (180, 192 og 512 px) kan legges i `app/lag/<id>/` og føres opp under `"ikoner"`, som i `kolbotn-g2011.json`. Uten dem brukes logoen.

Lagets eget innhold (spillmodell, treningsbank, kalender, samtykketekst) legges inn av treneren. Ingen bilder følger med; kortene viser initialer til spillerne har lagt inn bilde med samtykke.

### 4. Bygg
```
npm run bygg -- <id>            app med innlogging
npm run bygg -- <id> --demo     demo uten innlogging, med oppdiktede data (Ola Testesen, nr. 7)
```
Ferdig app ligger i `app/dist/`. Bygget sjekkes automatisk: CSP med bare lagets Supabase-adresse, lagfargene i CSS, `theme-color`, manifest og logo. Lagfargene settes i bygget, så de ikke blinker når siden lastes.

Med miljøvariabler (Mac/Linux): `LAG=<id> VITE_DEMO=1 npm run build`. I PowerShell: `$env:LAG='<id>'; npm run build`.

### 5. Se på appen
```
npm run preview
```
Åpne adressen som vises. Under utvikling: `npm run dev` (uten CSP, så endringer vises med en gang).

### 6. Publiser
Last opp innholdet i `app/dist/` til lagets egen adresse, ikke til `christofferarn7-beep.github.io`. Stiene er relative, så appen virker både på rot og i en undermappe. Publiser aldri over et annet lags app.

### Sjekkliste før laget tar appen i bruk
- [ ] Kontrasten er godkjent (skriptet sier fra hvis ikke).
- [ ] `npm run bygg -- <id>` går gjennom uten feil.
- [ ] Appen ligger på lagets egen adresse.
- [ ] Alle testene går gjennom, og advisors er grønne (bortsett fra lekkede passord på gratisplan).
- [ ] Hovedtreneren har satt opp to-trinn og kommer inn.
- [ ] «Bli med»-lenken virker, og en testkonto ser ingenting før den er godkjent. Testkontoen slettes etterpå.
- [ ] Face ID virker på iPhone og Android (hvis det er på).

## Mange lag

- **Ett prosjekt per lag, som i dag.** Det gir sterkest skille mellom lagene. Med Fase 0 og skriptene er målet at et nytt lag tar under en halvtime, pluss lagets eget innhold. Men gratisplanen gir bare to aktive prosjekter, og Kolbotn og Follo bruker begge. Fra lag nummer tre koster det penger: Pro-plan til 25 dollar i måneden, pluss rundt 10 dollar i måneden per prosjekt utover det første.
- **Én database for alle lag.** Er planen mange lag, er dette veien: én app og én database der laget er en rad (`lag_id` i alle tabeller, og reglene sjekker at du er med i laget). Et nytt lag er da én rad og en logo, gjort på minutter, og koster ikke noe ekstra. Ulempen er at skillet mellom lagene bare hviler på tilgangsreglene. Da må det finnes tester som viser at lag A aldri ser data fra lag B. Det er en ombygging av hele datalaget og skal ikke gjøres for Follo.
