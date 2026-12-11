// Supabase-kilden: lager klienten fra oppsettfila og gir den til lagKilde (supabase-kilde.js).
import { createClient } from '@supabase/supabase-js';
import lag from 'virtual:lag';
import { lagKilde } from './supabase-kilde.js';

const sb = createClient(lag.supabase.url, lag.supabase.nokkel, {
  auth: { storageKey: 'lagappen-' + lag.id + '-okt', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

export const {
  innlogget, loggInn, forsteGang, nyttPassord, loggUt, hentMeg, finnSpiller, lagreSpillerprofil, lagreAvkrysning,
  hentOmrader, hentKort, hentPrioriteringer, lagrePrioriteringer, hentKommentar, lagreKommentar,
  hentUtkast, lagreSvar, leverRunde, hentOmgivelser, lagreOmgivelser,
  hentPlan, hentManeder, lagreManed, hentForslag, hentLaget,
  hentIDag, hentKalender, hentTrening, hentMegData, settDemoRolle, nullstillDemo
} = lagKilde(sb, lag);
