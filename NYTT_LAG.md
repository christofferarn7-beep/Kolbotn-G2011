# Nytt lag i lagappen 3.0

Slik får et nytt lag sin egen app. Koden endres ikke: alt som gjelder laget står i én oppsettfil, `app/lag/<id>.json`, og en mappe med logoen, `app/lag/<id>/`. Laget får sin egen database, og ingen data deles mellom lagene.

Stegene merket **(kommer)** er ikke ferdige ennå. De kommer fra databoten (skjema `v3`, migrasjoner og startinnhold).

## Det du trenger
- Node.js 22 eller nyere.
- Lagets navn, kortnavn (maks 8 tegn), klubbnavn, logo (SVG eller PNG) og hovedfarge (#RRGGBB).
- Et tomt Supabase-prosjekt for laget (EU-region). Du trenger adressen (`https://<prosjekt>.supabase.co`) og den **offentlige** nøkkelen (`sb_publishable_…`). Den hemmelige nøkkelen skal aldri inn i appen.

## 1. Installer
```
cd app
npm install
```

## 2. Lag oppsettfila
```
npm run nytt-lag
```
Skriptet spør om id, navn, kortnavn, klubb, logo, hovedfarge og Supabase. Alt kan også gis som argumenter:
```
npm run nytt-lag -- --id=follo-g2011 --navn="Follo G2011" --kortnavn=G2011 --klubb="Follo FK" --logo=C:\sti\logo.svg --primar=#1D4E89 --supabase-url=https://xxxx.supabase.co --supabase-nokkel=sb_publishable_xxxx --sted="Hovedbanen"
```
Skriptet
- lager `app/lag/<id>.json` og kopierer logoen til `app/lag/<id>/`,
- regner ut kortfarger, tekstfarger og søylefarger fra hovedfargen og sjekker kontrasten (WCAG AA),
- bygger appen for laget og sjekker bygget.

Vil du justere fargene selv, rett i `app/lag/<id>.json` og bygg på nytt (steg 4). Kontrollen står i `design/DESIGN.md` under «Nytt lag». App-ikoner i PNG (180, 192 og 512 px) kan legges i `app/lag/<id>/` og føres opp under `"ikoner"`, som i `kolbotn-g2011.json`. Uten dem brukes logoen.

Andre felt i oppsettfila: `sesong` (navn og perioder for 6-månedersplanene), `tidssone` og `sted` (standardsted for økter). Har laget en eldre app på samme adresse, sett `supabase.forrigeOkt` til nøkkelen den gamle appen lagret innloggingen under (for Kolbotn 2.0: `kolbotn-g2011-okt`). Da kommer spillerne rett inn første gang 3.0 åpnes. Nytt lag uten gammel app: utelat feltet.

## 3. Sett opp databasen **(kommer)**
1. Kjør migrasjonene i `supabase/` mot lagets prosjekt (skjema `v3`, tilgangsregler, funksjoner). **(kommer)**
2. Legg inn felles startinnhold: områdene A–F med punkter, egentreningsprogrammene og 3D-demoene. **(kommer)**
3. Lag den første trenerkontoen med en engangskode. **(kommer)**
4. Lagets eget innhold (spillmodell, treningsbank, kalender, samtykketekst) legges inn av treneren. Ingen bilder følger med; kortene viser initialer til spillerne har lagt inn bilde med samtykke.

Innloggingen bruker brukernavn og passord, og kontoer lages med kode fra treneren (Edge Function `konto`), som i 2.0. Ingen e-post sendes.

## 4. Bygg
```
npm run bygg -- <id>            app med innlogging
npm run bygg -- <id> --demo     demo uten innlogging, med oppdiktede data (Ola Testesen, nr. 7)
```
Ferdig app ligger i `app/dist/`. Bygget sjekkes automatisk: CSP med bare lagets Supabase-adresse, lagfargene i CSS, `theme-color`, manifest og logo. Lagfargene settes i bygget, så de ikke blinker når siden lastes.

Med miljøvariabler (Mac/Linux): `LAG=<id> VITE_DEMO=1 npm run build`. I PowerShell: `$env:LAG='<id>'; npm run build`.

## 5. Se på appen
```
npm run preview
```
Åpne adressen som vises. Under utvikling: `npm run dev` (uten CSP, så endringer vises med en gang).

## 6. Publiser
Last opp innholdet i `app/dist/` til lagets egen adresse. Stiene er relative, så appen virker både på rot og i en undermappe. Publiser aldri over et annet lags app.

## Sjekkliste før laget tar appen i bruk
- [ ] Kontrasten er godkjent (skriptet sier fra hvis ikke).
- [ ] `npm run bygg -- <id>` går gjennom uten feil.
- [ ] Databasen er satt opp og testet med oppdiktede data, som slettes etterpå. **(kommer)**
- [ ] Trenerkontoen virker, og treneren har laget koder til spillere og foreldre. **(kommer)**
