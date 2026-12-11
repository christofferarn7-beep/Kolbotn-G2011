# Paritet 2.0 → 3.0

Alt 2.0 kan i dag (grenen `main`, `app.js`), og hvor det ligger i 3.0. Samme tabeller, rpc-er og edge-funksjon.
Status: **ferdig** = virker i 3.0 mot samme tabell, **delvis** = virker, men enklere enn i 2.0, **mangler** = ikke bygget ennå.

Gamle lenker: `GAMLE` i `src/main.js` sender `#/hjem`, `#/uke`, `#/kalender`, `#/hendelse`, `#/plan`, `#/meg`, `#/trener`,
`#/samtale`, `#/treningsbank`, `#/egentrening`, `#/oppforing`, `#/logg`, `#/mal`, `#/okt`, `#/spiller`, `#/sesong`, `#/spillmodell`,
`#/inspirasjon`, `#/mer`, `#/forste-gang`, `#/nytt-passord` til riktig sted.

| # | 2.0 (rute) | Hva / roller | Tabeller, rpc, funksjon | 3.0 (side) | Status |
|---|---|---|---|---|---|
| 1 | innlogging | brukernavn + passord, alle | auth | Inngang | ferdig |
| 2 | #/forste-gang | ny konto med kode | fn `konto` (registrer) | Inngang | ferdig |
| 3 | #/nytt-passord | nytt passord med kode | fn `konto` (nytt_passord) | Inngang | ferdig |
| 4 | Meg: bytt passord | alle | auth user PUT | Meg | ferdig |
| 5 | Meg: logg ut | alle | auth | Meg | ferdig |
| 6 | #/hjem: neste økt (tavle, nedtelling) | alle | events | I dag | delvis (ingen nedtelling) |
| 7 | #/hjem: feed «Fra trenerne» (lenker, YouTube/Vimeo/TikTok/Instagram, artikler) | alle leser | inspiration | I dag | ferdig |
| 8 | #/hjem: «Del noe nytt» + slett | trener | inspiration (+ media ved sletting) | I dag | ferdig |
| 9 | Feed-bilder (krypterte) | alle | media (nokkel, iv) + `./img/feed/<id>.bin`, WebCrypto → blob: | I dag | ferdig |
| 10 | «Slik bruker du appen» | alle | – | Meg (hjelp) | ferdig |
| 11 | #/uke: denne uka, ukestripe, resten av uka, neste kamp, periodekort | alle | events, periods | I dag + Kalender | delvis (resten av uka og neste kamp på I dag, ingen ukestripe) |
| 12 | Påminnelse «Logg økta» | spiller | events, session_logs | I dag | ferdig |
| 13 | Påminnelse «Mål høyden» | spiller | heights | I dag | ferdig |
| 14 | #/logg: logg økta (rpe 1–10, minutter, smerter, hvor, 3 bra, 1 bedre), endre | spiller m/samtykke | session_logs (upsert player_id,event_id) | I dag / Meg → skuff | ferdig |
| 15 | Mine økter (siste 28 dager), slett logg | spiller | session_logs | Meg | ferdig |
| 16 | Belastning (graf, sum minutter × rpe) | spiller | session_logs | Meg | ferdig |
| 17 | Min periode (økter i perioden) | spiller | events, periods | Meg | delvis (periodekort i Kalender, ikke egen blokk på Meg) |
| 18 | Høyde: legg inn, graf, tidligere, slett (7 dager) | spiller m/samtykke | heights (upsert player_id,measured_on) | Meg | ferdig |
| 19 | #/mal: mål per periode (maks 3), status, refleksjon, slett | spiller, trener | goals | Utvikling («Periodemål») | ferdig |
| 20 | Trenerkommentar på mål | trener | goals.coach_comment | Utvikling (spiller) | ferdig |
| 21 | Samtykke: gi / trekk, les teksten | forelder | consents, pages(samtykke) | Meg | ferdig |
| 22 | Uten samtykke: logg/høyde/kalender sperret | spiller | consents | Meg / Kalender | ferdig |
| 23 | #/kalender: årshjulet (perioder), økter per uke, detaljer | alle | periods, events | Kalender | ferdig |
| 24 | #/hendelse: ny/endre/avlys/slett økt, gjenta ukentlig | trener | events | Kalender (skjema) | ferdig |
| 25 | Kalender «Min»: ukeplan med lagets økter + egne oppføringer, uke fram/tilbake | spiller | events, personal_entries | Kalender (Min) | ferdig |
| 26 | #/oppforing: egen oppføring (kategori, faste dager / dato, tid, notat), endre, slett | spiller; trener for valgte spillere | personal_entries | Kalender (skjema) | ferdig |
| 27 | #/samtale: book tid, gi fra seg, annen løsning | spiller | samtaler, rpc samtale_tider_status, book_samtaletid, avbestill_samtaletid, samtale_annen_losning, samtale_svar | Kalender (samtale) + kort i I dag | ferdig |
| 28 | Samtale for forelder (barnets tid/svar) | forelder | samme | Kalender (samtale) | ferdig |
| 29 | Samtale trener: åpne/stenge påmelding, oversikt, sett inn spiller, frigjør tid, fjern svar | trener | samtaler, samtale_tider, samtale_svar, rpc book_samtaletid | Kalender (samtale) | ferdig |
| 30 | #/egentrening: programmer med filter, programside (md) | alle | programs | Trening | ferdig |
| 31 | 3D-demoer i programmene (`[demo:id]`) | alle | demos + 2.0 `demo3d.js` | Trening | ferdig (2.0-motoren `src/vendor/demo3d.js` åpnes over siden; i demo vises en melding). Trening-fanen henter også demoene fra `public.demos` (koblet til prioriteringene via `punkt_koblinger` type demo, ellers den første); finnes ingen, skjules 3D-blokken |
| 32 | #/treningsbank: øvelser fra pages(treningsbank), filter, øvelsesside, video-lenke | alle | pages | Trening | ferdig |
| 33 | #/spillmodell: grunnformasjon, prinsipper per fase, felles språk, tekniske standarder | alle | pages(spillmodell) | Trening | delvis (tekstene; de animerte tavlene er ikke flyttet) |
| 34 | #/plan: utviklingsplan + årshjul | alle | pages(utviklingsplan), periods | Trening | ferdig |
| 35 | #/sesong: Sesongen 2026 med galleri | alle | pages(sesong-bilder), media + `img/feed/` | Trening | delvis (resultater fra oppsettfila `resultater`, krypterte bilder/video fra pages(sesong-bilder); ingen fullskjermvisning) |
| 36 | #/trener: koder (ny konto, nytt passord), kopier, slett | trener | invites, profiles | Meg (trener) | ferdig |
| 37 | #/trener: oversikt kontoer/samtykker | trener | profiles, parent_links, consents | Meg (trener) | ferdig |
| 38 | #/trener: logg fra økta (#/okt): hvem har logget, rpe, smerter | trener | session_logs, events | I dag (trener) | ferdig |
| 39 | #/trener: vekstsoner | trener | view vekstsoner | Meg (trener) | ferdig |
| 40 | #/spiller: én spiller: mål, logger, høyde, kalender, kommentar | trener | goals, session_logs, heights, personal_entries | Utvikling (spiller) | ferdig |
| 41 | Forhåndsvisning «se som spiller/forelder» | trener | – | – | mangler (demo-rollebytte finnes bare i demo) |
| 42 | Ny versjon-varsel | alle | version.json | – | mangler |
| 43 | Banner-/galleribilder (spillmodell, sesong) | alle | media + `img/feed/` | Trening | ferdig (topp-bilder fra pages(sesong-bilder), kryptert) |

**Status:** 36 ferdig, 5 delvis, 2 mangler (av 43).

I tillegg (FPN, ikke 2.0): nivåskala, områder og punkter leses fra databasen (v3.nivaskala/omrader/punkter); reserven i `src/data/punkter.js` har bare koder og «Nivå n»/«Punkt X». E1 (kilde belastning) er ute av rutinesjekken og E-snittet. F1–F6 vises som hjelpespørsmål i egenevalueringens frie felt. B-punktene lenker til lagets spillmodell (punkt_koblinger type spillmodell).

Sist oppdatert av bot 4.
