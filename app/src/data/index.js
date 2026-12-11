// Datalaget: ett grensesnitt, to kilder.
//  - «demo»: oppdiktede data i koden (Ola Testesen, nr. 7). Brukes når VITE_DEMO=1, uten innlogging.
//  - «supabase»: lagets Supabase-prosjekt (adresse og nøkkel fra oppsettfila), skjema v3.
// Sidene bruker bare funksjonene under, aldri kildene direkte.
//
// Grensesnittet (alle er async):
//  innlogget()                      -> boolean
//  loggInn(brukernavn, passord)     forsteGang({kode, brukernavn, passord})    nyttPassord({kode, passord})    loggUt()
//  hentMeg()                        -> { rolle: 'spiller'|'forelder'|'trener', navn, spiller|null }
//                                      spiller = { id, navn, nr, posisjon, fot: 'hoyre'|'venstre'|'begge'|null, bilde: url|null }
//  hentOmrader()                    -> [{ kode, navn, kort, punkter: [{ kode, navn, sporsmal, sider, kilde, lenker: [{ type, ref, navn }] }] }]  (A–D)
//  hentNivaer()                     -> ['tekst nivå 1', … 'tekst nivå 5']  (v3.nivaskala; reserve «Nivå 1» …)
//  hentRutiner()                    -> E-punktene spilleren fyller ut (kilde 'spiller'; E1 kommer fra øktloggen)
//  hentFritt()                      -> F-punktene: hjelpespørsmål til det frie feltet (ingen nivå)
//  hentKort(spillerId)              -> { na: Runde|null, forrige: Runde|null }  Runde = { id, navn, levert, verdier: {A..E} }
//  hentPrioriteringer(spillerId)    -> [{ kode, nokkel, side, navn, fra, til, tiltak }]  (maks 3)
//  lagrePrioriteringer(planId, nokler)                                    nokler: ['C4:venstre', 'B4', …], maks 3
//  hentKommentar(spillerId, hva, id?) -> { tekst, hvem, dato } | null     hva: 'evaluering' | 'plan' | 'maned' (id = månedsplanens id)
//  lagreKommentar(spillerId, hva, tekst, id?)                             (bare trener)
//  hentUtkast(spillerId)            -> { id, navn, svar, forrigeSvar, prioriteringer, resultatmal }  (åpner runde om ingen er åpen)
//  lagreSvar(utkastId, kode, svar)  svar = { na, mal } eller { hoyre: {na, mal}, venstre: {na, mal} }
//  leverRunde(utkastId, { prioriteringer, resultatmal })                  (låser runden)
//  hentOmgivelser(spillerId)        -> { tekst, delt } | null             (F; forelder ser den bare når den er delt)
//  lagreOmgivelser(rundeId, tekst, delt)
//  hentPlan(spillerId)              -> { id, periode, resultatmal, prioriteringer, fokus: [{ tekst, gjort: bool|null }], evalueringApner, evaluering }
//  hentManeder(spillerId)           -> [{ id, planId, nr, kort, navn, status, hovedfokus, jobbeMed, aktiviteter, evaluering }]
//  lagreManed(planId, maned, { hovedfokus, jobbe_med, spesielle_aktiviteter, evaluering })
//                                      fokus/jobbeMed-punkter har mal = { planId | maanedsplanId, tekst }; gjort null = kan ikke lagres
//  lagreAvkrysning(mal, gjort)                                            (bare spilleren)
//  lagreSpillerprofil(spillerId, { draktnummer, foretrukket_fot })        (spilleren eller treneren)
//  hentForslag(spillerId)           -> [{ tittel, under }]
//  hentIDag()                       -> { ikkeLogget, neste, ukefokus, beskjed, kommer, lagstatus }
//  hentKalender(fraIso, tilIso)     -> [{ id, dato, tid, tittel, under, type: 'trening'|'kamp'|'egen', avlyst }]
//  hentTrening(spillerId)           -> { demo: { id, tittel, tekst }, tilPrioriteringer: [{ kode, tittel, under }] }
//  hentMegData(spillerId)           -> { belastning: [{ dag, min }], hoyde: { cm, dato, endring } | null, samtykke: { status, tekst } }
//  hentLaget()                      -> [{ spiller, prioriteringer }]  (bare trener)
//  settDemoRolle(rolle), nullstillDemo()                              (bare demo)

import { lagSomData } from './som.js';

const DEMO = import.meta.env.VITE_DEMO === '1';

// Supabase-klienten lastes bare når den trengs, så demoen ikke laster den.
const kilde = DEMO ? await import('./demo.js') : (await import('./supabase.js')).kilde;

export const erDemo = DEMO;
// Pakket inn for «se appen som spiller»: da stoppes alt som skriver (data/som.js).
// Navnet bestemmer hva som er lesing: hent*, last*, finn*, innlogget, glemLag, loggUt. Alt annet stoppes.
export const som = lagSomData(kilde);
export const data = som.data;
