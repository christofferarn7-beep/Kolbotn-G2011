// Utviklingsskjemaet (forenklet FPN, Plan_3.0.md del 4) som demo-innhold.
// shortcut: navnene er skrevet for demoen, ikke hentet fra FPN-skjemaet. Den ekte lista er felles
// startinnhold fra databoten (v3.punkter) og leses fra databasen i kilden «supabase».
// `sider: true` = høyre og venstre som to verdier.
export const NIVAER = [
  'Mangelfullt',
  'Noe mangelfullt',
  'Referansenivå. Du skiller deg ut i din aldersgruppe.',
  'Sterk ferdighet. Langt fremme nasjonalt.',
  'Toppnivå'
];

const p = (kode, navn, sporsmal = '', sider = false) => ({ kode, navn, sporsmal, sider });

export const OMRADER = [
  { kode: 'A', navn: 'Mentale egenskaper og rutiner', kort: 'Mentalt', punkter: [
    p('A1', 'Treningsvilje og innstilling på trening', 'Møter du opp klar til å jobbe, også når økta er tung?'),
    p('A2', 'Konsentrasjon', 'Holder du fokus gjennom hele økta og kampen?'),
    p('A3', 'Selvtillit', 'Tør du å ta ansvar og be om ballen?'),
    p('A4', 'Takle press', 'Tar du gode valg når det står mye på spill?'),
    p('A5', 'Takle motgang', 'Hvor fort er du tilbake etter en feil eller et tap?'),
    p('A6', 'Målbevissthet', 'Vet du hva du jobber med, og hvorfor?'),
    p('A7', 'Selvdisiplin', 'Gjør du egentreningen du har bestemt deg for?'),
    p('A8', 'Lederskap', 'Hjelper du lagkameratene med å bli bedre?'),
    p('A9', 'Kommunikasjon på banen', 'Snakker du med de rundt deg i spillet?'),
    p('A11', 'Ta imot tilbakemeldinger', 'Bruker du det treneren sier, på neste økt?'),
    p('A12', 'Lagfølelse', 'Setter du laget foran deg selv?'),
    p('A13', 'Spilleglede', 'Har du det gøy når du trener?'),
    p('A15', 'Kampforberedelse', 'Har du en fast rutine før kamp?'),
    p('A16', 'Egenrefleksjon', 'Tenker du gjennom hva som gikk bra og hva du kan gjøre bedre?'),
    p('A17', 'Balanse skole og fotball', 'Får du til både skole, fotball og hvile?')
  ] },
  { kode: 'B', navn: 'Spillforståelse', kort: 'Spill\u00ADforståelse', punkter: [
    p('B1', 'Posisjonering i angrep'), p('B2', 'Posisjonering i forsvar'), p('B3', 'Spillbarhet'),
    p('B4', 'Orientering før mottak', 'Ser du deg rundt før ballen kommer, så du vet hva du skal gjøre med den?'),
    p('B5', 'Valg med ball'), p('B6', 'Bevegelse uten ball'), p('B7', 'Omstilling til angrep'),
    p('B8', 'Omstilling til forsvar'), p('B9', 'Press på ballfører'), p('B10', 'Sikring og dekking'),
    p('B11', 'Rom og avstander'), p('B12', 'Spill i lengden'), p('B13', 'Avslutningsvalg'),
    p('B14', 'Faste situasjoner'), p('B15', 'Lese motstanderen')
  ] },
  { kode: 'C', navn: 'Tekniske ferdigheter', kort: 'Teknikk', punkter: [
    p('C1', 'Ballkontroll i fart'), p('C2', 'Mottak', '', true), p('C4', 'Kortpasning', '', true),
    p('C6', 'Langpasning', '', true), p('C8', 'Innlegg', '', true), p('C10', 'Skuddpresisjon', '', true),
    p('C12', 'Skuddkraft', '', true), p('C14', 'Volley', '', true), p('C16', 'Heading'),
    p('C17', 'Dribling'), p('C18', 'Skjerming'), p('C19', 'Takling'), p('C20', 'Vendinger')
  ] },
  { kode: 'D', navn: 'Fysiske egenskaper', kort: 'Fysisk', punkter: [
    p('D1', 'Akselerasjon'), p('D2', 'Toppfart'), p('D3', 'Retningsforandring'), p('D4', 'Utholdenhet'),
    p('D5', 'Styrke'), p('D6', 'Spenst'), p('D7', 'Bevegelighet'), p('D8', 'Koordinasjon'),
    p('D9', 'Reaksjonsevne')
  ] }
];

// E er rutiner, ikke tall: en ukentlig sjekk («hvor ofte klarte du det»).
export const RUTINER = [
  { kode: 'E2', navn: 'Søvn' }, { kode: 'E3', navn: 'Mat' }, { kode: 'E4', navn: 'Væske' },
  { kode: 'E5', navn: 'Oppvarming' }, { kode: 'E6', navn: 'Skadeforebygging' }
];

export const KORTNAVN = { A: 'Mentalt', B: 'Spill\u00ADforståelse', C: 'Teknikk', D: 'Fysisk', E: 'Rutiner' };

export const allePunkter = (omrader) => omrader.flatMap((o) => o.punkter);
