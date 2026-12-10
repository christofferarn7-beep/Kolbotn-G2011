// Supabase-kilden. Innlogging som i 2.0: brukernavn + passord, kontoen lages med engangskode fra treneren
// (Edge Function «konto»), ingen e-post. Adresse, nøkkel og e-postdomene kommer fra oppsettfila.
//
// TODO(databoten): tabellene i skjema v3 finnes ikke i den ekte databasen ennå. Navnene under er
// antatte (omrader, punkter, runder, svar, prioriteringer, kommentarer, planer, maneder). Juster når
// migrasjonene i supabase/ er ferdige. Alt som feiler gir tom tilstand, ikke krasj.
import { createClient } from '@supabase/supabase-js';
import lag from 'virtual:lag';
import { OMRADER } from './punkter.js';

const sb = createClient(lag.supabase.url, lag.supabase.nokkel, {
  db: { schema: lag.supabase.skjema },
  auth: { storageKey: 'lagappen-' + lag.id + '-okt', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});
const v2 = () => sb.schema('public'); // 2.0-tabellene (profiles, players): leses, kopieres ikke

const epost = (brukernavn) => String(brukernavn || '').trim().toLowerCase() + '@' + lag.supabase.epostDomene;
const kode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function trygg(sporring, reserve) {
  const { data, error } = await sporring;
  if (error) {
    console.warn('[data]', error.message);
    return reserve;
  }
  return data ?? reserve;
}

function feil(error) {
  if (!error) return;
  if (error.code === 'invalid_credentials') throw new Error('Feil brukernavn eller passord.');
  throw new Error(error.message || 'Noe gikk galt. Prøv igjen.');
}

// ---------- Innlogging ----------
export async function innlogget() {
  const { data } = await sb.auth.getSession();
  return !!data.session;
}

export async function loggInn(brukernavn, passord) {
  const { error } = await sb.auth.signInWithPassword({ email: epost(brukernavn), password: passord });
  feil(error);
}

async function konto(kropp) {
  const { data, error } = await sb.functions.invoke('konto', { body: kropp });
  if (error || !data?.ok) throw new Error(data?.feil || 'Noe gikk galt. Prøv igjen.');
  return data;
}

export async function forsteGang({ kode: k, brukernavn, passord }) {
  await konto({ handling: 'registrer', kode: kode(k), brukernavn: brukernavn.trim().toLowerCase(), passord });
  await loggInn(brukernavn, passord);
}

export async function nyttPassord({ kode: k, passord }) {
  const svar = await konto({ handling: 'nytt_passord', kode: kode(k), passord });
  if (svar.brukernavn) await loggInn(svar.brukernavn, passord);
  return svar;
}

export async function loggUt() {
  await sb.auth.signOut().catch(() => {});
}

// ---------- Personer ----------
const somSpiller = (p) => p && { id: p.id, navn: p.full_name, nr: p.shirt_number ?? null, posisjon: p.position || '', fot: p.foot || 'hoyre', bilde: null };

export async function hentMeg() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error('Du er logget ut.');
  const [profil] = await trygg(v2().from('profiles').select('id,full_name,role,player_id').eq('id', user.id), []);
  if (!profil) throw new Error('Fant ikke profilen din.');
  let spillerId = profil.player_id;
  if (profil.role === 'forelder') {
    const lenker = await trygg(v2().from('parent_links').select('player_id').eq('parent_id', user.id), []);
    spillerId = lenker[0]?.player_id; // shortcut: første barn, velger for flere barn kommer senere
  }
  const spiller = spillerId ? await finnSpiller(spillerId) : null;
  return { rolle: profil.role, navn: profil.full_name, spiller };
}

export async function finnSpiller(id) {
  const [p] = await trygg(v2().from('players').select('id,full_name,position').eq('id', id), []);
  return somSpiller(p);
}

// ---------- Utvikling (v3) ----------
export async function hentOmrader() {
  const rader = await trygg(sb.from('omrader').select('kode,navn,kort,punkter(kode,navn,sporsmal,sider)').order('kode'), []);
  return rader.length ? rader : OMRADER; // TODO(databoten): fjern reserven når startinnholdet ligger i v3
}

export async function hentKort(spillerId) {
  const runder = await trygg(sb.from('runder').select('id,navn,levert,verdier').eq('spiller_id', spillerId).not('levert', 'is', null).order('levert', { ascending: false }).limit(2), []);
  return { na: runder[0] || null, forrige: runder[1] || null };
}

export const hentPrioriteringer = (spillerId) =>
  trygg(sb.from('prioriteringer').select('kode,navn,side,fra,til,tiltak').eq('spiller_id', spillerId).order('rekkefolge'), []);

export async function hentKommentar(spillerId, hva) {
  const [k] = await trygg(sb.from('kommentarer').select('tekst,hvem,dato').eq('spiller_id', spillerId).eq('hva', hva).order('dato', { ascending: false }).limit(1), []);
  return k || null;
}

export async function lagreKommentar(spillerId, hva, tekst) {
  const { error } = await sb.from('kommentarer').insert({ spiller_id: spillerId, hva, tekst });
  feil(error);
}

export async function hentUtkast(spillerId) {
  // TODO(databoten): én åpen runde per spiller; lages av en funksjon (rpc) så reglene ligger i databasen.
  const { data, error } = await sb.rpc('apne_runde', { p_spiller: spillerId });
  feil(error);
  return data;
}

export async function lagreSvar(utkastId, kode, svar) {
  const { error } = await sb.from('svar').upsert({ runde_id: utkastId, kode, svar });
  feil(error);
}

export async function leverRunde(utkastId, { prioriteringer, resultatmal }) {
  const { error } = await sb.rpc('lever_runde', { p_runde: utkastId, p_prioriteringer: prioriteringer, p_resultatmal: resultatmal });
  feil(error);
}

export async function hentPlan(spillerId) {
  const [p] = await trygg(sb.from('planer').select('*').eq('spiller_id', spillerId).order('fra', { ascending: false }).limit(1), []);
  if (!p) return null;
  return { periode: p.periode, resultatmal: p.resultatmal, prioriteringer: await hentPrioriteringer(spillerId), fokus: p.fokus || [], evalueringApner: p.til, evaluering: p.evaluering };
}

export const hentManeder = (spillerId) => trygg(sb.from('maneder').select('*').eq('spiller_id', spillerId).order('nr'), []);
export const hentForslag = async () => []; // TODO: koblinger punkt → program/demo/øvelse (v3)

// ---------- I dag, kalender, trening, meg ----------
// TODO(app-kjerne/databoten): les lagets økter og logger fra 2.0-tabellene (events, session_logs) som 2.0 gjør.
export async function hentIDag() {
  return { ikkeLogget: null, neste: null, ukefokus: null, beskjed: null, kommer: [], lagstatus: null };
}
export const hentKalender = async () => [];
export const hentTrening = async () => ({ demo: null, tilPrioriteringer: [] });
export const hentMegData = async () => ({ belastning: [], hoyde: null, samtykke: null });

export async function hentLaget() {
  const spillere = await trygg(v2().from('players').select('id,full_name,position').eq('active', true).order('full_name'), []);
  return Promise.all(spillere.map(async (p) => ({ spiller: somSpiller(p), prioriteringer: await hentPrioriteringer(p.id) })));
}

export function settDemoRolle() {}
export function nullstillDemo() {}
