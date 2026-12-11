// Feeden «Fra trenerne» (tabellen inspiration), som i 2.0: lenker til video/artikler og beskjeder med kryptert bilde.
// kildeFor er flyttet uendret fra 2.0. Bildene ligger kryptert i ./img/feed/<id>.bin (kopieres inn ved publisering),
// nøkkel og iv i tabellen media. Nettleseren dekrypterer (AES-GCM) og viser bildet som blob:.
function kildeFor(url) {
  let u = null;
  try {
    u = new URL(url);
  } catch (e) {
    return { navn: 'Lenke', type: 'lenke', handling: 'lenken', bilde: null, innbygg: null, format: '' };
  }
  const vert = u.hostname.replace(/^(www|m)\./, '');
  const sti = u.pathname;
  if (vert === 'youtu.be' || vert.endsWith('youtube.com')) {
    const treff = sti.match(/^\/(?:shorts|embed|live)\/([\w-]+)/);
    const id = vert === 'youtu.be' ? sti.slice(1).split('/')[0] : (u.searchParams.get('v') || (treff && treff[1]) || '');
    const gyldig = /^[\w-]{6,20}$/.test(id);
    return {
      navn: 'YouTube', type: 'youtube', handling: 'videoen',
      bilde: gyldig ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : null,
      innbygg: gyldig ? 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&playsinline=1&rel=0' : null,
      format: sti.startsWith('/shorts/') ? 'staaende' : 'bred'
    };
  }
  if (vert.endsWith('vimeo.com')) {
    const m = sti.match(/^\/(?:video\/)?(\d+)(?:\/([0-9a-f]{6,}))?/);
    const h = (m && m[2]) || u.searchParams.get('h') || '';
    return {
      navn: 'Vimeo', type: 'vimeo', handling: 'videoen', bilde: null,
      innbygg: m ? 'https://player.vimeo.com/video/' + m[1] + '?autoplay=1&dnt=1' + (/^[0-9a-f]+$/.test(h) ? '&h=' + h : '') : null,
      format: 'bred'
    };
  }
  if (vert.endsWith('tiktok.com')) {
    // Offisiell embed (iframe, ingen skript hos oss). Korte delelenker (vm.tiktok.com/…, tiktok.com/t/…) har ingen id;
    // de slås opp hos TikTok (oEmbed) først når noen trykker (media.js), og bygges så inn som vanlig.
    const m = sti.match(/\/(?:video|embed\/v2|embed|player\/v1)\/(\d{8,25})/);
    const kort = !m && (vert === 'vm.tiktok.com' || vert === 'vt.tiktok.com' || /^\/t\/\w+/.test(sti));
    return {
      navn: 'TikTok', type: 'tiktok', handling: 'videoen', bilde: null,
      innbygg: m ? 'https://www.tiktok.com/embed/v2/' + m[1] + '?lang=nb-NO'
        : kort ? 'https://www.tiktok.com/embed/v2/?kort=' + encodeURIComponent(u.href) : null,
      format: 'staaende'
    };
  }
  if (vert.endsWith('instagram.com')) {
    const m = sti.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)/);
    const type = m ? (m[1].startsWith('reel') ? 'reel' : m[1]) : '';
    return {
      navn: 'Instagram', type: 'instagram', handling: 'innlegget', bilde: null,
      innbygg: m ? 'https://www.instagram.com/' + type + '/' + m[2] + '/embed/captioned/' : null,
      format: type === 'p' ? 'insta' : 'staaende'
    };
  }
  return { navn: vert, type: 'artikkel', handling: 'lenken', bilde: null, innbygg: null, format: '' };
}

function erVideo(k) {
  return ['youtube', 'vimeo', 'tiktok', 'instagram'].includes(k.type);
}


/* Sider en beskjed i feeden kan lenke til (2.0-ruter; main.js sender dem videre til 3.0). */
const RUTE_RE = /^[a-z]+(\?[a-z0-9=&_.-]+)?$/;
const RUTE_NAVN = { egentrening: 'Egentrening', treningsbank: 'Treningsbank', kalender: 'Kalender', uke: 'Denne uka', spillmodell: 'Spillmodell', plan: 'Utviklingsplan', mer: 'Trening', meg: 'Meg', samtale: 'Spillersamtale', sesong: 'Sesongen' };
export const beskjedRute = (r) => (r && RUTE_RE.test(r) && RUTE_NAVN[r.split('?')[0]] ? { rute: r, navn: RUTE_NAVN[r.split('?')[0]] } : null);

function b64TilBytes(b64) {
  const s = atob(b64);
  const ut = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) ut[i] = s.charCodeAt(i);
  return ut;
}

/** m = rad fra media. Gir { url (blob:), alt } eller null. Samme kontroller som i 2.0. */
export async function dekrypter(m) {
  if (!m || !/^img\/feed\/[a-z0-9]{16,64}\.bin$/.test(m.path) || !/^(image\/(jpeg|png|webp)|video\/mp4)$/.test(m.mime)) return null;
  const svar = await fetch('./' + m.path);
  if (!svar.ok) return null;
  const nokkel = await crypto.subtle.importKey('raw', b64TilBytes(m.nokkel), 'AES-GCM', false, ['decrypt']);
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64TilBytes(m.iv) }, nokkel, await svar.arrayBuffer());
  return { url: URL.createObjectURL(new Blob([data], { type: m.mime })), alt: m.alt || '' };
}

export { kildeFor, erVideo };
