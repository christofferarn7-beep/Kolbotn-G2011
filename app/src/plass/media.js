// Plass til video og bilder (bot 7). TikTok/YouTube spilles i iframe innenfor CSP-ens frame-src
// (youtube-nocookie, tiktok, vimeo, instagram, satt i bygget fra lag-plugin.js). Sidene setter
// <div class="plass-media" data-media="youtube:ID"> der en video hører hjemme; bot 7 fyller den.
export function monterMedia(rot) {
  rot.querySelectorAll('[data-media]').forEach((el) => {
    el.dataset.klar = '0';
  });
}
