// Lagappen – kontoer med engangskoder.
// Spillere, foreldre og trenere får en kode fra treneren og lager selv brukernavn og passord.
// Funksjonen sjekker koden selv, derfor er JWT-sjekk slått av (verify_jwt = false).
//
// Hentet fra Kolbotn-prosjektet (versjon 1) 18.12.2026. Endret siden:
//  - e-postdomenet kommer fra hemmeligheten EPOST_DOMENE (ellers brukere.<prosjekt-ref>.invalid)
//  - feilsvar sender ikke lenger med intern feiltekst (detalj)
import { createClient } from 'npm:@supabase/supabase-js@2';

// Uten hemmeligheten: brukere.<prosjekt-ref>.invalid (samme verdi står som supabase.epostDomene i oppsettfila).
const PROSJEKT = new URL(Deno.env.get('SUPABASE_URL') ?? 'https://ukjent.supabase.co').hostname.split('.')[0];
const EMAIL_DOMAIN = Deno.env.get('EPOST_DOMENE') || `brukere.${PROSJEKT}.invalid`;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const svar = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

function adminKlient() {
  let key = '';
  try {
    key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}').default ?? '';
  } catch {
    key = '';
  }
  if (!key) key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  return createClient(Deno.env.get('SUPABASE_URL')!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return svar({ feil: 'Bruk POST.' }, 405);
  if (!EMAIL_DOMAIN) {
    console.error('EPOST_DOMENE mangler');
    return svar({ feil: 'Noe gikk galt. Prøv igjen.' }, 500);
  }

  let inn: Record<string, unknown>;
  try {
    inn = await req.json();
  } catch {
    return svar({ feil: 'Ugyldig forespørsel.' }, 400);
  }

  const handling = String(inn.handling ?? '');
  const kode = String(inn.kode ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const passord = String(inn.passord ?? '');

  if (kode.length !== 10) return svar({ feil: 'Koden skal ha 10 tegn.' }, 400);
  if (passord.length < 8 || passord.length > 72) return svar({ feil: 'Passordet må ha 8–72 tegn.' }, 400);

  const admin = adminKlient();
  const { data: inv, error: invFeil } = await admin.from('invites').select('*').eq('code', kode).maybeSingle();
  if (invFeil) {
    console.error('invite', invFeil.message);
    return svar({ feil: 'Noe gikk galt. Prøv igjen.' }, 500);
  }
  if (!inv || inv.used_at || new Date(inv.expires_at).getTime() < Date.now()) {
    return svar({ feil: 'Koden er ugyldig, brukt eller utløpt. Be treneren om en ny.' }, 400);
  }

  // Reserver koden, så den ikke kan brukes to ganger samtidig
  const reserver = async () => {
    const { data } = await admin
      .from('invites')
      .update({ used_at: new Date().toISOString() })
      .eq('code', kode)
      .is('used_at', null)
      .select('code');
    return (data ?? []).length === 1;
  };
  const frigi = () => admin.from('invites').update({ used_at: null }).eq('code', kode);

  if (handling === 'registrer') {
    if (inv.purpose !== 'ny_konto') return svar({ feil: 'Denne koden er for nytt passord.' }, 400);
    const brukernavn = String(inn.brukernavn ?? '').trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(brukernavn)) {
      return svar({ feil: 'Brukernavnet må ha 3–30 tegn: små bokstaver, tall, punktum, bindestrek eller understrek.' }, 400);
    }
    const { data: finnes } = await admin.from('profiles').select('id').eq('username', brukernavn).maybeSingle();
    if (finnes) return svar({ feil: 'Brukernavnet er tatt. Velg et annet.' }, 409);

    let navn = (inv.full_name as string | null) ?? null;
    if (inv.role === 'spiller') {
      const { data: sp } = await admin.from('players').select('full_name').eq('id', inv.player_id).single();
      navn = navn ?? sp?.full_name ?? null;
      const { data: harKonto } = await admin
        .from('profiles')
        .select('id')
        .eq('player_id', inv.player_id)
        .eq('role', 'spiller')
        .maybeSingle();
      if (harKonto) {
        return svar({ feil: 'Spilleren har allerede en konto. Be treneren om en kode for nytt passord.' }, 409);
      }
    }
    if (!navn) return svar({ feil: 'Koden mangler navn. Be treneren om en ny.' }, 400);

    if (!(await reserver())) return svar({ feil: 'Koden er allerede brukt.' }, 409);

    const { data: ny, error: nyFeil } = await admin.auth.admin.createUser({
      email: `${brukernavn}@${EMAIL_DOMAIN}`,
      password: passord,
      email_confirm: true,
      user_metadata: { brukernavn, navn, rolle: inv.role },
    });
    if (nyFeil || !ny?.user) {
      await frigi();
      console.error('createUser', nyFeil?.message);
      return svar({ feil: 'Kunne ikke lage kontoen. Prøv et annet brukernavn.' }, 400);
    }
    const uid = ny.user.id;
    const { error: profFeil } = await admin.from('profiles').insert({
      id: uid,
      username: brukernavn,
      full_name: navn,
      role: inv.role,
      player_id: inv.role === 'spiller' ? inv.player_id : null,
    });
    if (profFeil) {
      await admin.auth.admin.deleteUser(uid);
      await frigi();
      console.error('profil', profFeil.message);
      return svar({ feil: 'Kunne ikke lage profilen. Prøv igjen.' }, 400);
    }
    if (inv.role === 'forelder') {
      const { error: lenkeFeil } = await admin.from('parent_links').insert({ parent_id: uid, player_id: inv.player_id });
      if (lenkeFeil) console.error('kobling', lenkeFeil.message);
    }
    return svar({ ok: true, brukernavn, rolle: inv.role });
  }

  if (handling === 'nytt_passord') {
    if (inv.purpose !== 'nytt_passord') return svar({ feil: 'Denne koden er for ny konto.' }, 400);
    if (!(await reserver())) return svar({ feil: 'Koden er allerede brukt.' }, 409);
    const { error: oppdFeil } = await admin.auth.admin.updateUserById(inv.user_id, { password: passord });
    if (oppdFeil) {
      await frigi();
      console.error('passord', oppdFeil.message);
      return svar({ feil: 'Kunne ikke bytte passord. Prøv igjen.' }, 400);
    }
    const { data: prof } = await admin.from('profiles').select('username').eq('id', inv.user_id).single();
    return svar({ ok: true, brukernavn: prof?.username ?? null });
  }

  return svar({ feil: 'Ukjent handling.' }, 400);
});
