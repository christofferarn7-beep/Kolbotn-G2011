# Lagappen for ditt lag i Follo FK

Del denne teksten med trenere i andre Follo-lag. Treneren fyller ut del 1, og limer så inn hele teksten (del 1 og del 2) hos Claude.

Claude må kunne kjøre kode og bruke GitHub, Supabase og Vercel, for eksempel Claude Code eller Claude med disse koblet til. Det koster ingenting så lenge laget holder seg på gratisplanene.

---

## Del 1 – Fyll ut (treneren)

**Laget**
- Lagets navn (f.eks. «Follo G16»):
- Kortnavn, maks 8 tegn (f.eks. «G16»):
- Aldersgruppe:
- Hovedfarge (#RRGGBB, eller «Follo-blå»):
- Logo: legg ved fila (SVG eller PNG)
- Hjemmebane (standardsted for økter):
- Hovedtrener (fullt navn):

**Velg funksjoner** (sett kryss)
- [x] Kalender med treninger, kamper og perioder (alltid med)
- [x] Utviklingsdelen: egenevaluering A–F, 6-månedersplan og månedsplaner (alltid med)
- [ ] Øktlogg og belastning: RPE, minutter og smerter etter økt
- [ ] Høydemåling og vekstsoner (mest nyttig for spillere i vekst, ca. 12–16 år)
- [ ] Spillersamtaler med booking av tider

**Samtykke**
- [ ] Foresatte samtykker for spillere under 18
- [ ] Spillerne samtykker selv (avklar med klubben først)

Spillere som er 18 år eller eldre, samtykker alltid selv.

---

## Del 2 – Beskjed til Claude

Du skal sette opp lagappen for laget i del 1. Appen er laget av Chris Arnet og brukes allerede av Kolbotn G2011 og Follo U19. Koden endres ikke for ett lag: alt som gjelder laget, står i én oppsettfil.

### 1. Hent siste komplette versjon
- Kilden er GitHub-repoet `christofferarn7-beep/Kolbotn-G2011`.
- Bruk den nyeste utgivelsen (release) med navn som begynner på `lagappen-`. Finnes ingen utgivelse, bruk grenen `main`. Bruk aldri andre grener: de er arbeid som ikke er ferdig.
- Lag en egen kopi (fork) til lagets eller trenerens GitHub-konto. Skriv aldri til Chris sitt repo.
- Les `NYTT_LAG.md` i versjonen du hentet, og følg den. Står noe der annerledes enn her, gjelder `NYTT_LAG.md`.

### 2. Egen database og egen adresse
- Laget får sitt **eget** Supabase-prosjekt (region EU) i lagets eller trenerens egen Supabase-konto, og sin egen adresse på Vercel (`<lag>.vercel.app`). Spør treneren hvilke kontoer som skal brukes før du oppretter noe.
- Bruk aldri databasen, nøklene eller adressen til Kolbotn G2011 eller Follo U19. Lagene skal aldri dele data.
- Legg ikke appen på en `github.io`-adresse som deles med andre sider.
- Kjør alle migrasjonene i `supabase/migrations/` i rekkefølge, og deretter `supabase/seed/felles_startinnhold.sql`.
- Deploy edge-funksjonen i `supabase/functions/konto/` med JWT-sjekk av (`verify_jwt = false`). Den sjekker koden selv.
- Be treneren gjøre dette i Supabase:
  - Settings → Data API → Exposed schemas: legg til `v3`.
  - Authentication: slå av «Allow new users to sign up».
- Punkttekstene i vurderingsskjemaet ligger ikke i repoet. Treneren får dem fra Chris. Til da viser skjemaet nøytrale plassholdere («Punkt A1»).

### 3. Oppsettfila
Kjør `npm run nytt-lag` med lagets navn, kortnavn, klubb («Follo FK»), logo, hovedfarge, hjemmebane og Supabase-adressen og den **offentlige** nøkkelen (`sb_publishable_…`). Sett så valgene fra del 1 i `app/lag/<id>.json`:

| Valg i del 1 | I oppsettfila |
|---|---|
| Høydemåling ikke valgt | `"moduler": { "hoyde": false }` |
| Spillersamtaler ikke valgt | `"moduler": { "samtaler": false }` |
| Spillerne samtykker selv | `"samtykke": "spiller"`, og i databasen: `update public.lag_innstillinger set samtykke_spiller_selv = true;` |

Øktlogg kan ikke slås av ennå. Ønsker laget det, sier du fra til treneren at Chris må legge inn bryteren.

`supabase.epostDomene` skal være `brukere.<prosjekt-ref>.invalid`, der prosjekt-ref er første del av Supabase-adressen.

### 4. Bygg og publiser
- Lag et Vercel-prosjekt fra lagets kopi med rotmappe `app` og miljøvariabelen `LAG=<id>`. Bygget styres av `app/vercel.json`.
- Følg sjekklisten i `NYTT_LAG.md` før laget tar appen i bruk.
- Lag første trenerkode til hovedtreneren: `insert into public.invites (purpose, role, full_name) values ('ny_konto', 'trener', '<hovedtreneren>') returning code;`. Gi koden bare til treneren.

### 5. Regler
- Endre aldri felles kode i lagets kopi. Da kan laget ikke lenger hente oppdateringer. Mangler det en funksjon eller bryter, si fra til treneren, så tar Chris det inn i hovedrepoet.
- Den hemmelige nøkkelen (`sb_secret_…`) og tilgangstokener skal aldri inn i repoet, appen eller chatten.
- Ingen persondata i repoet. Spillere legges inn av treneren i appen.

### 6. Når du er ferdig
Fortell treneren, kort:
- adressen til appen,
- trenerkoden,
- hva treneren må gjøre i Supabase (punkt 2),
- hvordan laget henter oppdateringer: «Sync fork» i GitHub når Chris har gitt ut en ny versjon. Vercel bygger appen på nytt av seg selv. Har den nye versjonen nye filer i `supabase/migrations/`, må de kjøres i lagets database.
