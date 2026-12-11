// Supabase-kilden: lager klienten fra oppsettfila og gir den til utviklingsdelen (v3, supabase-kilde.js)
// og lagdelen fra 2.0 (public, lag-kilde.js).
import { createClient } from '@supabase/supabase-js';
import lag from 'virtual:lag';
import { lagKilde } from './supabase-kilde.js';
import { lagLagKilde } from './lag-kilde.js';

const sb = createClient(lag.supabase.url, lag.supabase.nokkel, {
  auth: { storageKey: 'lagappen-' + lag.id + '-okt', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});

export const kilde = { ...lagKilde(sb, lag), ...lagLagKilde(sb, lag) };
