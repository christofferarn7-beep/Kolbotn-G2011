// Oppdiktede, nøytrale tekster for demoen. Ikke hentet fra noe skjema.
import { byggSkjema } from './punkter.js';

export const DEMO_NIVAER = ['Øver på det', 'På vei', 'Sikker', 'Sterk', 'Blant de beste'];

const NAVN = {
  A1: 'Innsats', A2: 'Fokus', A3: 'Tro på seg selv', A4: 'Ro i viktige øyeblikk', A5: 'Reise seg etter feil', A6: 'Vite hva jeg jobber med',
  A7: 'Gjøre det jeg har bestemt', A8: 'Ta ansvar for andre', A9: 'Prate på banen', A11: 'Bruke råd', A12: 'Være en god lagkamerat',
  A13: 'Ha det gøy', A15: 'Gjøre meg klar', A16: 'Tenke over egen innsats', A17: 'Få hverdagen til å gå opp',
  B1: 'Stå riktig med ball', B2: 'Stå riktig uten ball', B3: 'Gjøre meg spillbar', B4: 'Se meg rundt', B5: 'Velge riktig med ball',
  B6: 'Løp uten ball', B7: 'Fra forsvar til angrep', B8: 'Fra angrep til forsvar', B9: 'Presse', B10: 'Dekke bak', B11: 'Avstander',
  B12: 'Spille fremover', B13: 'Velge avslutning', B14: 'Dødballer', B15: 'Lese spillet',
  C1: 'Føre ballen', C2: 'Ta imot', C4: 'Kort pasning', C6: 'Lang pasning', C8: 'Slå inn', C10: 'Treffe mål', C12: 'Hardt skudd',
  C14: 'Skudd på direkten', C16: 'Hode', C17: 'Ta på seg folk', C18: 'Holde ballen', C19: 'Vinne ballen', C20: 'Snu med ball',
  D1: 'Første meter', D2: 'Fart', D3: 'Bytte retning', D4: 'Orke mye', D5: 'Sterk i kroppen', D6: 'Hopp', D7: 'Smidig', D8: 'Kontroll på kroppen', D9: 'Rask reaksjon',
  E1: 'Belastning', E2: 'Søvn', E3: 'Mat', E4: 'Drikke', E5: 'Varme opp', E6: 'Forebygge skader', E7: 'Hvile',
  F1: 'Hvem trener du med utenom laget?', F2: 'Hvordan er skoledagen din?', F3: 'Hva gjør du på fritiden?',
  F4: 'Hvem hjelper deg mest?', F5: 'Hva gjør det vanskelig å trene?', F6: 'Er det noe treneren bør vite?'
};
const OMRADE = { A: 'Det mentale', B: 'Forstå spillet', C: 'Teknikk', D: 'Kroppen' };

export const DEMO_SKJEMA = byggSkjema((k) => NAVN[k] || 'Punkt ' + k, (k) => OMRADE[k]);
for (const p of DEMO_SKJEMA.omrader.find((o) => o.kode === 'B').punkter) p.lenker = [{ type: 'spillmodell', ref: 'spillmodell', navn: 'Lagets spillmodell' }];
