// Supabase-kilden, skrevet mot en klient som sendes inn (så den kan testes med en falsk klient:
// scripts/test-datalag.mjs). Fasit for tabellene: supabase/migrations/20261210230100_v3_utvikling.sql.
//
// Innlogging som i 2.0: brukernavn + passord, kontoen lages med engangskode fra treneren
// (Edge Function «konto»), ingen e-post. Roller fra public.profiles / parent_links (2.0).
// Utviklingsdelen i skjema v3. Tilgangen styres av RLS: spilleren skriver sitt eget, treneren
// skriver bare kommentarer, forelderen leser (F bare når spilleren deler).
import { OMRADER, RUTINER, FRITT, NIVAER, KORTNAVN, sideLenke } from './punkter.js';

const POSISJON = { keeper: 'Keeper', back: 'Back', stopper: 'Stopper', midtbane: 'Midtbane', kant: 'Kant', spiss: 'Spiss' };
const MND = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
const MND_KORT = ['jan', 'feb', 'mar', 'apr', 'mai', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'des'];

/** Lager datakilden. `sb` er en Supabase-klient, `lag` er det offentlige oppsettet (virtual:lag). */
export function lagKilde(sb, lag) {
  const v3 = () => sb.schema(lag.supabase.skjema || 'v3');
  const v2 = () => sb.schema('public'); // 2.0-tabellene: leses, kopieres ikke
  const isoFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: lag.tidssone });
  const iso = (d = new Date()) => isoFmt.format(d);
  const periodeNavn = (dato) => (lag.sesong?.perioder || []).find((p) => p.fra <= dato && dato <= p.til)?.navn || '';

  const epost = (brukernavn) => String(brukernavn || '').trim().toLowerCase() + '@' + lag.supabase.epostDomene;
  const normKode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

  // Skjemaet v3 er ikke eksponert i Data API ennå (PGRST106), eller annen feil: rolig tom tilstand.
  const ikkePaa = (error) => error && (error.code === 'PGRST106' || /schema must be one of/i.test(error.message || ''));
  // Justeringene (migrasjon 20261211090000) er kanskje ikke kjørt: rpc, tabell eller kolonne finnes ikke.
  // Da faller vi tilbake til oppførselen fra før.
  const MANGLER = new Set(['PGRST202', 'PGRST204', 'PGRST205', '42703', '42883', '42P01']);
  const mangler = (error) => !!error && MANGLER.has(error.code);
  async function trygg(sporring, reserve) {
    const { data, error } = await sporring;
    if (error) { console.warn('[data]', error.code || '', error.message); return reserve; }
    return data ?? reserve;
  }
  /** Prøver ny spørring; mangler den nye kolonnen/tabellen, kjøres den gamle. */
  async function nyEllerGammel(ny, gammel, reserve) {
    const { data, error } = await ny();
    if (!error) return data ?? reserve;
    if (mangler(error) && gammel) return trygg(gammel(), reserve);
    console.warn('[data]', error.code || '', error.message);
    return reserve;
  }
  function feil(error) {
    if (!error) return;
    if (error.code === 'invalid_credentials') throw new Error('Feil brukernavn eller passord.');
    if (ikkePaa(error)) throw new Error('Utviklingsdelen er ikke slått på i databasen ennå. Prøv igjen senere.');
    if (error.code === '42501' || /row-level security/i.test(error.message || '')) throw new Error('Du har ikke tilgang til å gjøre dette.');
    throw new Error(error.message || 'Noe gikk galt. Prøv igjen.');
  }
  async function kjor(sporring) {
    const { data, error } = await sporring;
    feil(error);
    return data;
  }

  // ---------- Innlogging ----------
  async function innlogget() {
    const { data } = await sb.auth.getSession();
    if (data.session) return true;
    return hentForrigeOkt();
  }
  // Første gang 3.0 åpnes på samme adresse som 2.0: bruk 2.0-innloggingen
  // (lag.supabase.forrigeOkt = nøkkelen 2.0 lagret økta under), så spilleren
  // slipper å logge inn på nytt. Virker bare på samme adresse (localStorage).
  async function hentForrigeOkt() {
    const nokkel = lag.supabase?.forrigeOkt;
    const lager = globalThis.localStorage;
    if (!nokkel || !lager) return false;
    let gammel;
    try { gammel = JSON.parse(lager.getItem(nokkel)); } catch { return false; }
    if (!gammel?.refresh_token) return false;
    const { data, error } = await sb.auth.refreshSession({ refresh_token: gammel.refresh_token });
    if (error || !data?.session) return false;
    lager.removeItem(nokkel); // tokenet er brukt opp nå; 3.0 har sin egen økt
    return true;
  }
  async function loggInn(brukernavn, passord) {
    const { error } = await sb.auth.signInWithPassword({ email: epost(brukernavn), password: passord });
    feil(error);
  }
  async function konto(kropp) {
    const { data, error } = await sb.functions.invoke('konto', { body: kropp });
    // Ved 400/409 gir supabase-js data = null; feilteksten fra funksjonen ligger i error.context (Response).
    const feilData = error?.context?.json ? await error.context.json().catch(() => null) : null;
    if (error || !data?.ok) throw new Error(data?.feil || feilData?.feil || 'Noe gikk galt. Prøv igjen.');
    return data;
  }
  async function forsteGang({ kode, brukernavn, passord }) {
    await konto({ handling: 'registrer', kode: normKode(kode), brukernavn: brukernavn.trim().toLowerCase(), passord });
    await loggInn(brukernavn, passord);
  }
  async function nyttPassord({ kode, passord }) {
    const svar = await konto({ handling: 'nytt_passord', kode: normKode(kode), passord });
    if (svar.brukernavn) await loggInn(svar.brukernavn, passord);
    return svar;
  }
  const loggUt = () => sb.auth.signOut().catch(() => {});

  // ---------- Personer (2.0) ----------
  // Draktnummer og fot fra v3.spillerprofil (mangler tabellen: null, som før).
  const somSpiller = (p, prof) => p && { id: p.id, navn: p.full_name, nr: prof?.draktnummer ?? null,
    posisjon: POSISJON[p.position] || p.position || '', fot: prof?.foretrukket_fot ?? null, bilde: null };
  const profiler = (ids) => (ids.length
    ? trygg(v3().from('spillerprofil').select('player_id,draktnummer,foretrukket_fot').in('player_id', ids), [])
    : Promise.resolve([]));

  async function finnSpiller(id) {
    const [[p], prof] = await Promise.all([trygg(v2().from('players').select('id,full_name,position').eq('id', id), []), profiler([id])]);
    return somSpiller(p, prof[0]);
  }
  /** Spilleren selv eller treneren (RLS). felter: { draktnummer, foretrukket_fot } */
  const lagreSpillerprofil = (spillerId, felter) =>
    kjor(v3().from('spillerprofil').upsert({ player_id: spillerId, ...felter }, { onConflict: 'player_id' }));

  async function hentMeg() {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error('Du er logget ut.');
    const [profil] = await trygg(v2().from('profiles').select('id,username,full_name,role,player_id').eq('id', user.id), []);
    if (!profil) throw new Error('Fant ikke profilen din.');
    let spillerId = profil.player_id;
    if (profil.role === 'forelder') {
      const lenker = await trygg(v2().from('parent_links').select('player_id').eq('parent_id', user.id), []);
      spillerId = lenker[0]?.player_id; // shortcut: første barn, velger for flere barn kommer senere
    }
    return { id: user.id, brukernavn: profil.username, rolle: profil.role, navn: profil.full_name, spiller: spillerId ? await finnSpiller(spillerId) : null };
  }

  // ---------- Skjemaet: nivåskala, områder og punkter (felles startinnhold i databasen, ikke i repoet) ----------
  let skjema = null; // { omrader (A–D, type niva), rutiner (E, kilde spiller), fritt (F), omradeFor: { punktId: kode } }
  async function lesSkjema() {
    if (skjema) return skjema;
    const [omr, pk, kob] = await Promise.all([
      trygg(v3().from('omrader').select('kode,navn,type,sort').order('sort'), []),
      // kilde kom i migrasjon 4 (FPN). Uten den: alle E-punkter fylles ut av spilleren, unntatt E1.
      nyEllerGammel(() => v3().from('punkter').select('id,omrade,navn,forklaring,har_sider,kilde,sort').eq('aktiv', true).order('sort'),
        () => v3().from('punkter').select('id,omrade,navn,forklaring,har_sider,sort').eq('aktiv', true).order('sort'), []),
      trygg(v3().from('punkt_koblinger').select('punkt_id,type,ref,notat,sort').eq('type', 'spillmodell').order('sort'), [])
    ]);
    if (!omr.length || !pk.length) {
      // Reserven har bare koder og plassholdere. Lagres ikke i cache, så neste lesing prøver databasen igjen.
      return { omrader: OMRADER, rutiner: RUTINER, fritt: FRITT, omradeFor: Object.fromEntries(OMRADER.flatMap((o) => o.punkter.map((p) => [p.kode, o.kode]))) };
    }
    const type = Object.fromEntries(omr.map((o) => [o.kode, o.type]));
    const omradeFor = Object.fromEntries(pk.map((p) => [p.id, p.omrade]));
    const tilPunkt = (p) => ({ kode: p.id, navn: p.navn, sporsmal: p.forklaring || '', sider: p.har_sider,
      kilde: p.kilde || (p.id === 'E1' ? 'belastning' : 'spiller'),
      lenker: kob.filter((k) => k.punkt_id === p.id).map((k) => ({ type: k.type, ref: k.ref, navn: k.notat || '' })) });
    const punkterI = (kode) => pk.filter((p) => p.omrade === kode).map(tilPunkt);
    const avType = (t) => omr.filter((o) => o.type === t);
    skjema = {
      omrader: avType('niva').map((o) => ({ kode: o.kode, navn: o.navn, kort: KORTNAVN[o.kode] || o.navn, punkter: punkterI(o.kode) })),
      // E1 (kilde belastning) hentes fra øktloggen: ikke i rutinesjekken, og ikke i nevneren for E.
      rutiner: avType('rutine').flatMap((o) => punkterI(o.kode)).filter((p) => p.kilde === 'spiller'),
      fritt: pk.filter((p) => type[p.omrade] === 'fritt').map(tilPunkt),
      omradeFor
    };
    return skjema;
  }
  let nivaer = null;
  async function hentNivaer() {
    if (nivaer) return nivaer;
    const rader = await trygg(v3().from('nivaskala').select('niva,navn,forklaring').order('niva'), []);
    if (rader.length < 5) return NIVAER;
    nivaer = rader.map((r) => (r.forklaring ? r.navn + '. ' + r.forklaring : r.navn));
    return nivaer;
  }
  const hentRutiner = async () => (await lesSkjema()).rutiner;
  const hentFritt = async () => (await lesSkjema()).fritt;
  const hentOmrader = async () => (await lesSkjema()).omrader;

  // ---------- Vurderinger: rad <-> svar i appen ----------
  const tilSvar = (v, sider) => sider
    ? { hoyre: { na: v.niva, mal: v.onsket_niva }, venstre: { na: v.niva_venstre, mal: v.onsket_venstre } }
    : { na: v.niva, mal: v.onsket_niva };
  function tilRad(rundeId, kode, svar) {
    if (svar.hoyre || svar.venstre) {
      return { runde_id: rundeId, punkt_id: kode, niva: svar.hoyre?.na ?? null, onsket_niva: svar.hoyre?.mal ?? null,
        niva_venstre: svar.venstre?.na ?? null, onsket_venstre: svar.venstre?.mal ?? null };
    }
    return { runde_id: rundeId, punkt_id: kode, niva: svar.na ?? null, onsket_niva: svar.mal ?? null };
  }
  async function svarFor(rundeId) {
    if (!rundeId) return {};
    const { omrader } = await lesSkjema();
    const sider = new Set(omrader.flatMap((o) => o.punkter.filter((p) => p.sider).map((p) => p.kode)));
    const rader = await trygg(v3().from('vurderinger').select('punkt_id,niva,onsket_niva,niva_venstre,onsket_venstre').eq('runde_id', rundeId), []);
    return Object.fromEntries(rader.map((v) => [v.punkt_id, tilSvar(v, sider.has(v.punkt_id))]));
  }

  const leverte = (spillerId, n) => trygg(v3().from('runder').select('id,startet,levert_at')
    .eq('player_id', spillerId).not('levert_at', 'is', null).order('levert_at', { ascending: false }).limit(n), []);

  /** Snitt per område A–D, og E som andel av uka med rutiner (0–1 gjort om til 0–5) de 4 ukene før levering. */
  async function verdier(spillerId, runde) {
    const { omrader, rutiner, omradeFor } = await lesSkjema();
    const svar = await svarFor(runde.id);
    const v = {};
    for (const o of omrader) {
      const tall = Object.entries(svar).filter(([k]) => omradeFor[k] === o.kode)
        .flatMap(([, s]) => (s.hoyre ? [s.hoyre.na, s.venstre.na] : [s.na])).filter((x) => x > 0);
      v[o.kode] = tall.length ? tall.reduce((a, b) => a + b, 0) / tall.length : 0;
    }
    const til = runde.levert_at.slice(0, 10);
    const fra = new Date(Date.parse(til) - 28 * 864e5).toISOString().slice(0, 10);
    const egne = new Set(rutiner.map((p) => p.kode));
    const sjekk = rutiner.length ? (await trygg(v3().from('rutinesjekk').select('uke,punkt_id,dager').eq('player_id', spillerId).gte('uke', fra).lte('uke', til), []))
      .filter((r) => !r.punkt_id || egne.has(r.punkt_id)) : [];
    const uker = new Set(sjekk.map((s) => s.uke)).size;
    v.E = uker ? (sjekk.reduce((a, s) => a + s.dager, 0) / (uker * 7 * rutiner.length)) * 5 : 0;
    return v;
  }

  async function hentKort(spillerId) {
    const runder = await leverte(spillerId, 2);
    const kort = async (r) => r ? {
      id: r.id, navn: periodeNavn(r.levert_at.slice(0, 10)) || 'Runde ' + r.levert_at.slice(0, 10),
      levert: r.levert_at.slice(0, 10), verdier: await verdier(spillerId, r)
    } : null;
    return { na: await kort(runder[0]), forrige: await kort(runder[1]) };
  }

  // ---------- Planer og prioriteringer ----------
  const sistePlan = async (spillerId) => (await trygg(v3().from('planer')
    .select('id,runde_id,fra,til,resultatmal,fokus_hverdag,evaluering')
    .eq('player_id', spillerId).order('fra', { ascending: false }).order('created_at', { ascending: false }).limit(1), []))[0] || null;

  /** Svak fot: siden som er lavest. Reserve når prioriteringen ikke har lagret side (eldre skjema). */
  const svakSide = (s) => (s?.hoyre?.na && s?.venstre?.na ? (s.venstre.na <= s.hoyre.na ? 'venstre' : 'hoyre') : null);

  async function prioriteringerFor(plan) {
    if (!plan) return [];
    const rader = await nyEllerGammel(
      () => v3().from('prioriteringer').select('plass,punkt_id,side,strategi').eq('plan_id', plan.id).order('plass'),
      () => v3().from('prioriteringer').select('plass,punkt_id,strategi').eq('plan_id', plan.id).order('plass'), []);
    const { omrader } = await lesSkjema();
    const punkt = (id) => omrader.flatMap((o) => o.punkter).find((p) => p.kode === id);
    const svar = await svarFor(plan.runde_id);
    return rader.map((r) => {
      const p = punkt(r.punkt_id);
      const s = svar[r.punkt_id];
      const side = r.side ?? (p?.sider ? svakSide(s) : null);
      const verdi = side ? s[side] : s;
      return { kode: r.punkt_id, nokkel: r.punkt_id + (side ? ':' + side : ''), side, navn: (p?.navn || r.punkt_id) + (side ? ', ' + side : ''),
        fra: verdi?.na ?? null, til: verdi?.mal ?? null, tiltak: r.strategi || '' };
    });
  }
  const hentPrioriteringer = async (spillerId) => prioriteringerFor(await sistePlan(spillerId));

  /** Nøkler i appen ('C4' eller 'C4:venstre') -> [{ plass, punkt_id, side }]. Maks 3. */
  function prioListe(nokler) {
    const liste = [...new Set(nokler)].map((n, i) => { const [punkt_id, side] = n.split(':'); return { plass: i + 1, punkt_id, side: side || null }; });
    if (liste.length > 3) throw new Error('Maks 3 prioriteringer.');
    return liste;
  }

  /** Maks 3, håndhevet av databasen med plass 1–3. Høyre og venstre av samme punkt er to prioriteringer. */
  async function lagrePrioriteringer(planId, nokler) {
    const liste = prioListe(nokler);
    await kjor(v3().from('prioriteringer').delete().eq('plan_id', planId)); // unngår kollisjon på punkt/side ved ny rekkefølge
    if (!liste.length) return;
    const { error } = await v3().from('prioriteringer').upsert(liste.map((p) => ({ plan_id: planId, ...p })), { onConflict: 'plan_id,plass' });
    if (!mangler(error)) return feil(error);
    // Eldre skjema uten side: høyre/venstre av samme punkt blir ett punkt.
    const punkter = [...new Set(liste.map((p) => p.punkt_id))];
    await kjor(v3().from('prioriteringer').upsert(punkter.map((punkt_id, i) => ({ plan_id: planId, plass: i + 1, punkt_id })), { onConflict: 'plan_id,plass' }));
  }

  // ---------- Egenevaluering ----------
  // Runden lages først når spilleren lagrer noe (første svar, F-feltet eller levering), ikke når siden åpnes.
  // id = null betyr «ingen åpen runde ennå». Samtidige første svar deler samme nye runde.
  let nyRunde = null;
  function sikreRunde(id) {
    if (id) return Promise.resolve(id);
    nyRunde ||= kjor(v3().from('runder').insert({}).select('id').single()) // player_id settes av databasen
      .then((r) => r.id, (e) => { nyRunde = null; throw e; });
    return nyRunde;
  }

  async function hentUtkast(spillerId) {
    const [runde] = await kjor(v3().from('runder').select('id,startet').eq('player_id', spillerId).is('levert_at', null).order('startet', { ascending: false }).limit(1));
    const [forrige] = await leverte(spillerId, 1);
    const plan = await sistePlan(spillerId);
    return {
      id: runde?.id || null,
      navn: periodeNavn(iso()) || 'Ny runde',
      svar: await svarFor(runde?.id),
      forrigeSvar: await svarFor(forrige?.id),
      prioriteringer: (await prioriteringerFor(plan)).map((p) => p.nokkel),
      resultatmal: plan?.resultatmal || ''
    };
  }

  /** Gir runde-id-en tilbake (ny runde hvis utkastId er null). */
  async function lagreSvar(utkastId, kode, svar) {
    const id = await sikreRunde(utkastId);
    await kjor(v3().from('vurderinger').upsert(tilRad(id, kode, svar), { onConflict: 'runde_id,punkt_id' }));
    return id;
  }

  /** Ett kall (rpc lever_runde, én transaksjon). Finnes ikke rpc-en ennå: tre steg som før. */
  async function leverRunde(rundeId, { prioriteringer, resultatmal }) {
    const liste = prioListe(prioriteringer);
    const utkastId = await sikreRunde(rundeId);
    nyRunde = null; // neste runde lages på nytt ved første svar
    const { error } = await v3().rpc('lever_runde', {
      p_runde_id: utkastId, p_resultatmal: resultatmal || null,
      p_prioriteringer: liste.map((p) => ({ ...p, strategi: null }))
    });
    if (!mangler(error)) return feil(error);
    // Reserve: plan og prioriteringer først (mens runden er åpen), så låses runden med levert_at.
    let [plan] = await kjor(v3().from('planer').select('id').eq('runde_id', utkastId).limit(1));
    if (plan) await kjor(v3().from('planer').update({ resultatmal: resultatmal || null }).eq('id', plan.id));
    else plan = await kjor(v3().from('planer').insert({ runde_id: utkastId, resultatmal: resultatmal || null }).select('id').single());
    await lagrePrioriteringer(plan.id, prioriteringer);
    await kjor(v3().from('runder').update({ levert_at: new Date().toISOString() }).eq('id', utkastId).is('levert_at', null));
  }

  // ---------- F: omgivelser (valgfritt, privat) ----------
  async function hentOmgivelser(spillerId) {
    const [runde] = await leverte(spillerId, 1);
    if (!runde) return null;
    const [f] = await trygg(v3().from('omgivelser').select('tekst,delt_med_forelder').eq('runde_id', runde.id), []);
    return f?.tekst ? { tekst: f.tekst, delt: f.delt_med_forelder } : null; // RLS: forelder får raden bare når den er delt
  }
  /** Gir runde-id-en tilbake (ny runde hvis rundeId er null). */
  async function lagreOmgivelser(rundeId, tekst, delt) {
    const id = await sikreRunde(rundeId);
    await kjor(v3().from('omgivelser').upsert({ runde_id: id, tekst, delt_med_forelder: !!delt }, { onConflict: 'runde_id' }));
    return id;
  }

  // ---------- Trenerens kommentarer ----------
  async function maalFor(spillerId, hva, id) {
    if (hva === 'maned') return { maanedsplan_id: id };
    if (hva === 'plan') { const p = await sistePlan(spillerId); return p && { plan_id: p.id }; }
    const [r] = await leverte(spillerId, 1);
    return r && { runde_id: r.id };
  }
  async function hentKommentar(spillerId, hva, id) {
    const maal = await maalFor(spillerId, hva, id);
    if (!maal) return null;
    const [felt, verdi] = Object.entries(maal)[0];
    const les = (kolonner) => () => v3().from('trenerkommentarer').select(kolonner).eq(felt, verdi).order('created_at', { ascending: false }).limit(1);
    const [k] = await nyEllerGammel(les('tekst,created_at,skrevet_av_navn'), les('tekst,created_at'), []);
    return k ? { tekst: k.tekst, hvem: k.skrevet_av_navn || 'Treneren', dato: k.created_at.slice(0, 10) } : null;
  }
  /** Bare trener (RLS). player_id og skrevet_av settes av databasen. */
  async function lagreKommentar(spillerId, hva, tekst, id) {
    const maal = await maalFor(spillerId, hva, id);
    if (!maal) throw new Error('Det finnes ingenting å kommentere ennå.');
    await kjor(v3().from('trenerkommentarer').insert({ ...maal, tekst }));
  }

  // ---------- 6-månedersplan og månedsplaner ----------
  const linjer = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const kortDato = (d) => { const [, m, dag] = d.split('-').map(Number); return dag + '. ' + MND[m - 1]; };

  // ---------- Avkrysning av fokuspunkter (v3.fokus_avkrysning) ----------
  /** Rader for planer eller månedsplaner. null = kan ikke leses (tabellen finnes ikke ennå): vis uten bokser. */
  async function avkrysninger(felt, ids) {
    if (!ids.length) return [];
    const { data, error } = await v3().from('fokus_avkrysning').select('plan_id,maanedsplan_id,punkt_id,tekst,gjort').in(felt, ids);
    if (error) { console.warn('[data]', error.code || '', error.message); return null; }
    return data || [];
  }
  const gjortFor = (ak, felt, id, tekst) => (ak ? !!ak.find((a) => a[felt] === id && a.tekst === tekst && !a.punkt_id)?.gjort : null);

  /** Bare spilleren (RLS). mal = { planId | maanedsplanId, punktId?, tekst }. player_id settes av databasen. */
  async function lagreAvkrysning(mal, gjort) {
    const { error } = await v3().from('fokus_avkrysning').upsert({
      plan_id: mal.planId || null, maanedsplan_id: mal.maanedsplanId || null,
      punkt_id: mal.punktId || null, tekst: mal.tekst || null, gjort: !!gjort
    }, { onConflict: 'plan_id,maanedsplan_id,punkt_id,tekst' });
    if (mangler(error)) throw new Error('Avkrysning kan ikke lagres ennå.');
    feil(error);
  }

  async function hentPlan(spillerId) {
    const p = await sistePlan(spillerId);
    if (!p) return null;
    const ak = await avkrysninger('plan_id', [p.id]);
    return {
      id: p.id, periode: `${kortDato(p.fra)} til ${kortDato(p.til)}`, resultatmal: p.resultatmal || '',
      prioriteringer: await prioriteringerFor(p),
      fokus: linjer(p.fokus_hverdag).map((tekst) => ({ tekst, gjort: gjortFor(ak, 'plan_id', p.id, tekst), mal: { planId: p.id, tekst } })),
      evalueringApner: p.til, evaluering: p.evaluering
    };
  }

  async function hentManeder(spillerId) {
    const p = await sistePlan(spillerId);
    if (!p) return [];
    const rader = await trygg(v3().from('maanedsplaner').select('id,maned,hovedfokus,jobbe_med,spesielle_aktiviteter,evaluering').eq('plan_id', p.id).order('maned'), []);
    const ak = await avkrysninger('maanedsplan_id', rader.map((r) => r.id));
    const [aar, mnd] = p.fra.split('-').map(Number);
    const idag = iso().slice(0, 7);
    return Array.from({ length: 6 }, (_, i) => {
      const m = (mnd - 1 + i) % 12, a = aar + Math.floor((mnd - 1 + i) / 12);
      const denne = `${a}-${String(m + 1).padStart(2, '0')}`;
      const r = rader.find((x) => x.maned === i + 1) || {};
      return {
        id: r.id || null, planId: p.id, nr: i + 1, kort: MND_KORT[m], navn: MND[m][0].toUpperCase() + MND[m].slice(1),
        status: denne < idag ? 'ferdig' : denne === idag ? 'na' : 'kommer',
        hovedfokus: r.hovedfokus || '',
        jobbeMed: linjer(r.jobbe_med).map((tekst) => ({ tekst, kode: '', under: '',
          gjort: r.id ? gjortFor(ak, 'maanedsplan_id', r.id, tekst) : null, mal: { maanedsplanId: r.id, tekst } })),
        aktiviteter: linjer(r.spesielle_aktiviteter).map((tekst) => ({ dato: '', tekst })),
        evaluering: r.evaluering || null
      };
    });
  }

  /** Bare spilleren (RLS). felter: { hovedfokus, jobbe_med, spesielle_aktiviteter, evaluering } */
  const lagreManed = (planId, maned, felter) =>
    kjor(v3().from('maanedsplaner').upsert({ plan_id: planId, maned, ...felter }, { onConflict: 'plan_id,maned' }));

  async function hentForslag(spillerId) {
    const prio = await hentPrioriteringer(spillerId);
    if (!prio.length) return [];
    const rader = await trygg(v3().from('punkt_koblinger').select('punkt_id,type,ref,notat').in('punkt_id', prio.map((p) => p.kode)).order('sort'), []);
    const TYPE = { program: 'Egentreningsprogram', demo: '3D-demo', ovelse: 'Øvelse', spillmodell: 'Spillmodellen' };
    return rader.map((k) => ({ kode: k.punkt_id, tittel: k.type === 'spillmodell' ? (k.notat || 'Spillmodellen') : k.ref, under: `${k.punkt_id} · ${TYPE[k.type] || k.type}`,
      lenke: k.type === 'spillmodell' ? sideLenke(k.ref) : k.type === 'program' ? '#/trening/program?id=' + encodeURIComponent(k.ref) : '#/trening' })); // TODO: slå opp navn i programs/demos
  }

  // ---------- Laget (trener) ----------
  async function hentLaget() {
    const spillere = await trygg(v2().from('players').select('id,full_name,position').eq('active', true).order('full_name'), []);
    const prof = await profiler(spillere.map((p) => p.id));
    return Promise.all(spillere.map(async (p) => ({
      spiller: somSpiller(p, prof.find((x) => x.player_id === p.id)), prioriteringer: await hentPrioriteringer(p.id)
    })));
  }

  // ---------- I dag, kalender, trening, meg ----------
  // TODO(app-kjerne): les lagets økter, logger, høyde og samtykke fra 2.0-tabellene (events, session_logs,
  // personal_entries, heights, consents) slik 2.0 gjør. Nå: tom tilstand.
  const hentIDag = async () => ({ ikkeLogget: null, neste: null, ukefokus: null, beskjed: null, kommer: [], lagstatus: null });
  const hentKalender = async () => [];
  /** Trening: 3D-demo fra public.demos (som 2.0). Først en demo koblet til prioriteringene (punkt_koblinger type demo),
   *  ellers den første i tabellen. Ingen demoer: demo = null, og siden skjuler 3D-blokken. */
  async function hentTrening(spillerId) {
    const forslag = spillerId ? await hentForslag(spillerId) : [];
    const prio = spillerId ? await hentPrioriteringer(spillerId) : [];
    const koblet = prio.length ? await trygg(v3().from('punkt_koblinger').select('punkt_id,ref').eq('type', 'demo').in('punkt_id', prio.map((p) => p.kode)).order('sort'), []) : [];
    const demoer = await trygg(v2().from('demos').select('id,title').order('id'), []);
    const valgt = demoer.find((d) => d.id === koblet[0]?.ref) || demoer[0] || null;
    return {
      demo: valgt && { id: valgt.id, tittel: valgt.title || 'Øvelse i 3D', tekst: 'Se øvelsen i 3D, steg for steg med stemme.' },
      demoer: demoer.map((d) => ({ id: d.id, tittel: d.title || d.id })),
      tilPrioriteringer: forslag
    };
  }
  const hentMegData = async () => ({ belastning: [], hoyde: null, samtykke: null });

  return {
    innlogget, loggInn, forsteGang, nyttPassord, loggUt, hentMeg, finnSpiller, lagreSpillerprofil, lagreAvkrysning,
    hentOmrader, hentNivaer, hentRutiner, hentFritt, hentKort, hentPrioriteringer, lagrePrioriteringer, hentKommentar, lagreKommentar,
    hentUtkast, lagreSvar, leverRunde, hentOmgivelser, lagreOmgivelser,
    hentPlan, hentManeder, lagreManed, hentForslag, hentLaget,
    hentIDag, hentKalender, hentTrening, hentMegData,
    settDemoRolle() {}, nullstillDemo() {}
  };
}
