// Lagdelen fra 2.0: samme tabeller, rpc-er og edge-funksjon som 2.0 (public-skjemaet). Ingen kopi av data.
// Skrevet mot en klient som sendes inn, så den testes med falsk klient (scripts/test-datalag.mjs).
//
// lastLag(meg) henter alt en rolle trenger på én gang (som lastAlt i 2.0) og holdes i minnet til noe lagres.
// Alle skriv går via RLS som i 2.0: spilleren sitt eget, forelderen samtykke, treneren laget.
import { dekrypter } from '../lag/feed.js';

const DAG_MS = 864e5;

export function lagLagKilde(sb, lag) {
  const db = () => sb.schema('public');
  async function kjor(sporring, melding) {
    const { data, error } = await sporring;
    if (error) {
      if (error.code === '42501' || /row-level security/i.test(error.message || '')) throw new Error('Du har ikke tilgang til å gjøre dette.');
      throw new Error(melding || error.message || 'Noe gikk galt. Prøv igjen.');
    }
    return data;
  }
  // Lesing som ikke skal stoppe resten av siden.
  async function les(sporring, reserve = []) {
    const { data, error } = await sporring;
    if (error) { console.warn('[lag]', error.code || '', error.message); return reserve; }
    return data ?? reserve;
  }

  let cache = null;
  const glem = () => { cache = null; };

  async function lastSamtaler() {
    const [samtaler, tider, svar] = await Promise.all([
      db().from('samtaler').select('*').order('created_at', { ascending: false }),
      db().rpc('samtale_tider_status', {}),
      db().from('samtale_svar').select('*')
    ]);
    const feil = samtaler.error || tider.error || svar.error;
    if (feil) console.warn('[lag] samtaler', feil.message);
    return { samtaler: samtaler.data || [], samtaleTider: tider.data || [], samtaleSvar: svar.data || [], samtaleFeil: !!feil };
  }

  /** meg = { id, rolle, spiller } fra hentMeg. */
  async function lastLag(meg) {
    if (cache && cache.meg === meg.id) return cache.L;
    const [perioder, hendelser, sider, programmer, inspirasjon, samtaler] = await Promise.all([
      les(db().from('periods').select('*').order('start_date')),
      les(db().from('events').select('*').order('starts_at')),
      les(db().from('pages').select('slug,title,body,audience,sort').order('sort')),
      les(db().from('programs').select('*').order('sort')),
      les(db().from('inspiration').select('*').order('created_at', { ascending: false }).limit(200)),
      lastSamtaler()
    ]);
    const L = { perioder, hendelser, programmer, inspirasjon, sider: Object.fromEntries(sider.map((s) => [s.slug, s])), ...samtaler };
    const pid = meg.spiller?.id;
    if (meg.rolle === 'spiller' && pid) {
      const [samtykker, hoyder, logger, mal, kalender] = await Promise.all([
        les(db().from('consents').select('player_id,version,accepted_at,withdrawn_at').eq('player_id', pid)),
        les(db().from('heights').select('id,measured_on,height_cm,created_at').eq('player_id', pid).order('measured_on', { ascending: false }).limit(24)),
        les(db().from('session_logs').select('*').eq('player_id', pid).order('created_at', { ascending: false }).limit(100)),
        les(db().from('goals').select('*').eq('player_id', pid).order('created_at')),
        les(db().from('personal_entries').select('*').eq('player_id', pid).order('starts'))
      ]);
      Object.assign(L, { samtykker, hoyder, logger, mal, kalender });
    }
    if (meg.rolle === 'forelder') {
      const [lenker, samtykker] = await Promise.all([
        les(db().from('parent_links').select('player_id,players(id,full_name)').eq('parent_id', meg.id)),
        les(db().from('consents').select('player_id,version,accepted_at,withdrawn_at').eq('parent_id', meg.id))
      ]);
      Object.assign(L, { barn: lenker.map((l) => l.players).filter(Boolean), samtykker });
    }
    if (meg.rolle === 'trener') {
      const fra = new Date(Date.now() - 120 * DAG_MS).toISOString();
      const [spillere, profiler, lenker, samtykker, koder, soner, logger, mal, kalender, samtaleTider] = await Promise.all([
        les(db().from('players').select('id,full_name,position,active').order('full_name')),
        les(db().from('profiles').select('id,username,full_name,role,player_id').order('full_name')),
        les(db().from('parent_links').select('parent_id,player_id')),
        les(db().from('consents').select('player_id,parent_id,version,accepted_at,withdrawn_at')),
        les(db().from('invites').select('code,purpose,role,full_name,player_id,user_id,created_at,expires_at,used_at').order('created_at', { ascending: false }).limit(300)),
        les(db().from('vekstsoner').select('*')),
        les(db().from('session_logs').select('*').gte('created_at', fra).order('created_at', { ascending: false }).limit(5000)),
        les(db().from('goals').select('*').order('created_at')),
        les(db().from('personal_entries').select('*').order('starts').limit(5000)),
        les(db().from('samtale_tider').select('*').order('starts_at'))
      ]);
      L.trener = { spillere, profiler, lenker, samtykker, koder, soner, logger, mal, kalender, samtaleTider };
    }
    cache = { meg: meg.id, L };
    return L;
  }

  /** Skriv, og glem det som er lastet, så neste visning leser på nytt. */
  const skriv = async (sporring, melding) => { const d = await kjor(sporring, melding); glem(); return d; };
  const minst1 = (rader, melding) => { if (!rader || !rader.length) throw new Error(melding); return rader; };

  // ---------- Spilleren ----------
  const lagreHoyde = (spillerId, dato, cm) =>
    skriv(db().from('heights').upsert({ player_id: spillerId, measured_on: dato, height_cm: cm }, { onConflict: 'player_id,measured_on' }));
  const slettHoyde = (id) => skriv(db().from('heights').delete().eq('id', id));
  const lagreLogg = (kropp) => skriv(db().from('session_logs').upsert(kropp, { onConflict: 'player_id,event_id' }));
  const slettLogg = (id) => skriv(db().from('session_logs').delete().eq('id', id));

  async function lagreMal(id, kropp) {
    if (id) minst1(await skriv(db().from('goals').update(kropp).eq('id', id).select('id')), 'Målet kan ikke endres lenger.');
    else await skriv(db().from('goals').insert(kropp));
  }
  const slettMal = (id) => skriv(db().from('goals').delete().eq('id', id));
  const kommenterMal = (id, tekst) => skriv(db().from('goals').update({ coach_comment: tekst }).eq('id', id));

  /** Egen kalender. spillere: bare når treneren legger inn for flere (ny oppføring). */
  async function lagreOppforing(id, kropp, spillere) {
    if (id) return minst1(await skriv(db().from('personal_entries').update(kropp).eq('id', id).select('id')), 'Kunne ikke endre dette. Last siden på nytt og prøv igjen.');
    return skriv(db().from('personal_entries').insert(spillere ? spillere.map((player_id) => ({ player_id, ...kropp })) : kropp));
  }
  const slettOppforing = (id) => skriv(db().from('personal_entries').delete().eq('id', id));

  // ---------- Lagets kalender (trener) ----------
  async function lagreHendelse(id, rader) {
    if (id) return minst1(await skriv(db().from('events').update(rader[0]).eq('id', id).select('id')), 'Fant ikke økta. Last siden på nytt og prøv igjen.');
    return skriv(db().from('events').insert(rader));
  }
  const slettHendelse = async (id) => minst1(await skriv(db().from('events').delete().eq('id', id).select('id')), 'Fant ikke økta.');

  // ---------- Feed ----------
  const delInspirasjon = (kropp) => skriv(db().from('inspiration').insert(kropp));
  async function slettInspirasjon(id, bildeId) {
    await skriv(db().from('inspiration').delete().eq('id', id));
    if (bildeId) await db().from('media').delete().eq('id', bildeId);
  }
  const bilder = new Map();
  /** Dekrypterer et feed-bilde (media + ./img/feed/<id>.bin). null hvis det ikke går. */
  function hentBilde(id) {
    if (!bilder.has(id)) {
      bilder.set(id, (async () => {
        const [m] = await les(db().from('media').select('id,path,mime,nokkel,iv,alt').eq('id', id));
        return dekrypter(m);
      })().catch(() => null));
    }
    return bilder.get(id);
  }

  // ---------- Samtykke (forelder) ----------
  async function giSamtykke(spillerId, forelderId, versjon, finnes) {
    if (finnes) await skriv(db().from('consents').update({ withdrawn_at: null }).eq('player_id', spillerId).eq('parent_id', forelderId).eq('version', versjon));
    else await skriv(db().from('consents').insert({ player_id: spillerId, parent_id: forelderId, version: versjon }));
  }
  const trekkSamtykke = (spillerId, forelderId) =>
    skriv(db().from('consents').update({ withdrawn_at: new Date().toISOString() }).eq('player_id', spillerId).eq('parent_id', forelderId).is('withdrawn_at', null));

  // ---------- Spillersamtaler ----------
  const bookSamtale = (tid, spiller) => skriv(db().rpc('book_samtaletid', spiller ? { p_tid: tid, p_spiller: spiller } : { p_tid: tid }));
  const avbestillSamtale = (samtale) => skriv(db().rpc('avbestill_samtaletid', { p_samtale: samtale }));
  const samtaleAnnen = (samtale, valg, merknad) => skriv(db().rpc('samtale_annen_losning', { p_samtale: samtale, p_valg: valg, p_merknad: merknad }));
  const settSamtaleApen = async (id, apen) => minst1(await skriv(db().from('samtaler').update({ apen }).eq('id', id).select('id')), 'Fant ikke samtalen.');
  const frigjorSamtaletid = async (id) => minst1(await skriv(db().from('samtale_tider').update({ player_id: null, booked_at: null }).eq('id', id).select('id')), 'Fant ikke tiden.');
  const fjernSamtaleSvar = (samtale, spiller) => skriv(db().from('samtale_svar').delete().eq('samtale_id', samtale).eq('player_id', spiller));

  // ---------- Koder og kontoer (trener) ----------
  async function nyKode(kropp) {
    const [rad] = await skriv(db().from('invites').insert(kropp).select('code,purpose,role,full_name,player_id,user_id'));
    return rad;
  }
  const slettKode = (kode) => skriv(db().from('invites').delete().eq('code', kode));
  async function byttPassord(passord) {
    const { error } = await sb.auth.updateUser({ password: passord });
    if (error) {
      if (error.code === 'weak_password') throw new Error('Passordet er for svakt. Velg et lengre passord.');
      if (error.code === 'same_password') throw new Error('Det nye passordet må være forskjellig fra det gamle.');
      throw new Error(error.message || 'Kunne ikke lagre.');
    }
  }

  // ---------- 3D-demoer ----------
  async function hentDemo(id) {
    const [d] = await kjor(db().from('demos').select('id,title,spec').eq('id', id));
    if (!d) throw new Error('Fant ikke demoen.');
    return d;
  }

  return {
    lastLag, glemLag: glem, lagreHoyde, slettHoyde, lagreLogg, slettLogg, lagreMal, slettMal, kommenterMal,
    lagreOppforing, slettOppforing, lagreHendelse, slettHendelse, delInspirasjon, slettInspirasjon, hentBilde,
    giSamtykke, trekkSamtykke, bookSamtale, avbestillSamtale, samtaleAnnen, settSamtaleApen, frigjorSamtaletid,
    fjernSamtaleSvar, nyKode, slettKode, byttPassord, hentDemo
  };
}
