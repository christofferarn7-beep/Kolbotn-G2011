# Database for 3.0 – utviklingsdelen (skjema `v3`)

## Filer
| Fil | Hva |
|---|---|
| `migrations/20261210230000_v3_felles_grunnmur.sql` | Lager de felles tabellene (`players`, `profiles`, `parent_links`, `programs`, `demos`) **bare hvis de mangler**, og skjemaet `v3_intern` med hjelpefunksjoner for tilgang. Endrer ingenting på 2.0-tabeller som finnes. |
| `migrations/20261210230100_v3_utvikling.sql` | Skjemaet `v3`: tabeller, kontrolltriggere, RLS og rettigheter. |
| `migrations/20261211090000_v3_justeringer.sql` | Justeringer: side i prioriteringer, rpc `v3.lever_runde`, `fokus_avkrysning`, `trenerkommentarer.skrevet_av_navn`, `spillerprofil`. |
| `seed/felles_startinnhold.sql` | Felles startinnhold: nivåskala, områdene A–F, punktene og forslag til koblinger. Tåler å kjøres flere ganger. |
| `tests/lokal_oppsett.sql` | Etterligner Supabase lokalt: rollene `anon`, `authenticated`, `service_role`, `auth.users`, `auth.uid()`. |
| `tests/lokal_2_0_stub.sql` | Etterligner et prosjekt der 2.0 finnes (for å vise at 2.0 ikke røres). |
| `tests/v3_tilgang_test.sql` | Tilgangstestene. |
| `tests/v3_justeringer_test.sql` | Tester for justeringene. Kjøres etter `v3_tilgang_test.sql` i samme database. |
| `tests/kjor_lokalt.ps1` | Setter opp en midlertidig lokal klynge, kjører alt i to scenarier og stopper klyngen. |

## Kjøre testene lokalt
```powershell
powershell -ExecutionPolicy Bypass -File supabase\tests\kjor_lokalt.ps1 -Mappe <tom scratch-mappe>
```
Krever PostgreSQL 17 i `C:\Program Files\PostgreSQL\17\bin`. Bruker ikke tjenesten eller passordet; lager en egen klynge (`initdb -A trust`) på port 54329 på localhost.

## Tabeller i `v3`
| Tabell | Innhold |
|---|---|
| `nivaskala` | Nivå 1–5 med tekst (felles). |
| `omrader` | A–F med type: `niva` (A–D), `rutine` (E), `fritt` (F). |
| `punkter` | Punktene, med `har_sider` for høyre/venstre og `fpn_ref` til skjemaet. |
| `punkt_koblinger` | Punkt → program / demo / øvelse / spillmodell via id. |
| `runder` | En egenevalueringsrunde per spiller. Låst når `levert_at` er satt. |
| `vurderinger` | Nivå og ønsket nivå 1–5 per punkt (+ venstre fot der det gjelder). |
| `omgivelser` | F: fritt felt per runde, `delt_med_forelder`. |
| `rutinesjekk` | E: dager 0–7 per uke per rutine. |
| `planer` | 6-månedersplan. |
| `prioriteringer` | Maks 3 per plan (plass 1–3 i primærnøkkelen). Valgfri `side` (hoyre/venstre) bare for punkter med `har_sider`; unik per (plan, punkt, side). |
| `maanedsplaner` | Måned 1–6 i en plan. |
| `trenerkommentarer` | Trenerens kommentar til en runde, plan eller månedsplan. `skrevet_av_navn` settes av databasen fra `profiles.full_name`. |
| `fokus_avkrysning` | «Gjort» per fokuspunkt (punkt_id og/eller tekst) i en plan eller månedsplan. Spilleren skriver, trener og forelder leser. |
| `spillerprofil` | Draktnummer (1–99) og foretrukket fot per spiller. Spilleren og treneren skriver. |

## Funksjoner i `v3`
- `lever_runde(p_runde_id, p_resultatmal, p_prioriteringer jsonb)`: leverer spillerens egen åpne runde i én transaksjon (plan, maks 3 prioriteringer `{plass, punkt_id, side, strategi}`, `levert_at`). `security invoker`, så RLS gjelder. Returnerer plan-id. Ikke for anon.

## Tilgang
- **Spiller:** leser og skriver bare sitt eget. Eneste som setter nivå.
- **Trener:** leser alt på laget, skriver bare `trenerkommentarer`, `spillerprofil` (og `punkt_koblinger`).
- **Forelder:** leser barnets (via `parent_links`), F bare når delt. Skriver ingenting.
- **anon:** ingen tilgang til `v3`.

## Kobling til 2.0
`v3` peker på 2.0-tabellene med id-er (`player_id` → `public.players.id`, trener/forelder via `public.profiles.role` og `public.parent_links`, innhold via `public.programs.id` og `public.demos.id`). Ingenting kopieres. På et tomt prosjekt lager grunnmur-migrasjonen de fem tabellene med samme kolonner som i 2.0.

## Ta i bruk i et Supabase-prosjekt
Bare etter «ja» fra Chris:
1. Kjør migrasjonene i rekkefølge, deretter `seed/felles_startinnhold.sql`.
2. Legg `v3` til i «Exposed schemas» under Data API-innstillingene (ikke `v3_intern`).
3. Kjør advisors (sikkerhet og ytelse) og sjekk at alt er grønt.
