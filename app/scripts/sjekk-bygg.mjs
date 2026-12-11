// Sjekker dist/ mot oppsettfila: CSP, theme-color, lagfarger i CSS, manifest, ingen inline-skript/-stiler
// og ingen eksterne adresser utenom lagets Supabase. Brukes av «npm run bygg». Feiler med exit 1.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lesLag } from '../lag-plugin.js';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(app, 'dist');
const lag = lesLag(process.argv[2] || process.env.LAG || 'kolbotn-g2011');
const feil = [];
const sjekk = (ok, tekst) => { if (!ok) feil.push(tekst); };

const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const csp = (html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
sjekk(csp.includes("default-src 'self'"), "CSP mangler default-src 'self'");
sjekk(csp.includes("script-src 'self';") && csp.includes("style-src 'self';"), 'CSP: script-src/style-src skal være bare self');
const forventetConnect = ["'self'", lag.supabase.url, ...(lag.csp?.connect || [])].join(' ');
sjekk(csp.includes(`connect-src ${forventetConnect};`), `CSP: connect-src skal være ${forventetConnect}`);
// Media (bot 7): img-src og frame-src skal ha nøyaktig kildene fra oppsettfila, ikke mer. media-src 'self' (lyd) og blob: (krypterte videoer).
const direktiv = Object.fromEntries(csp.split(';').map((d) => d.trim().split(/\s+/)).filter((d) => d[0]).map(([navn, ...v]) => [navn, v]));
const lik = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const cspImg = lag.csp?.img || [], cspFrame = lag.csp?.frame || [];
sjekk(lik(direktiv['img-src'] || [], ["'self'", 'data:', 'blob:', ...cspImg]), `CSP: img-src skal være 'self' data: blob: ${cspImg.join(' ')} (fra csp.img), er ${(direktiv['img-src'] || []).join(' ')}`);
sjekk(lik(direktiv['frame-src'] || [], cspFrame.length ? cspFrame : ["'none'"]), `CSP: frame-src skal være ${cspFrame.join(' ') || "'none'"} (fra csp.frame), er ${(direktiv['frame-src'] || []).join(' ')}`);
sjekk(lik(direktiv['media-src'] || [], ["'self'", 'blob:']), "CSP: media-src skal være 'self' blob: (lydfilene og krypterte videoer)");
sjekk(lik(direktiv['object-src'] || [], ["'none'"]), "CSP: object-src skal være 'none'");
sjekk(!/'unsafe-|(^|\s)\*(\s|;|$)|https?:\/\/\*|(^|\s)https?:(\s|;|$)/.test(csp), "CSP: ingen 'unsafe-…', * eller hele protokoller");
sjekk(!cspFrame.some((u) => /^https:\/\/(www\.|m\.)?youtube\.com$/.test(u)), 'CSP: bruk https://www.youtube-nocookie.com, ikke youtube.com, for innebygd YouTube');
sjekk(html.includes(`<meta name="theme-color" content="${lag.farger.primar}">`), 'theme-color er ikke lagets primærfarge');
sjekk(html.includes(`<title>${lag.navn}</title>`), 'tittelen er ikke lagnavnet');
sjekk(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'inline <script> i index.html');
sjekk(!/\sstyle=/.test(html), 'style="…" i index.html');

const assets = fs.readdirSync(path.join(dist, 'assets'));
const css = assets.filter((f) => f.endsWith('.css')).map((f) => fs.readFileSync(path.join(dist, 'assets', f), 'utf8')).join('');
sjekk(css.toLowerCase().includes('--lag-primar:' + lag.farger.primar.toLowerCase()), 'lagfargen er ikke satt i CSS-en');
sjekk(css.toLowerCase().includes('--kort-bg:' + lag.farger.kort.bakgrunn.toLowerCase()), 'kortfargen er ikke satt i CSS-en');
sjekk(!/url\(data:/.test(css), 'data:-URL i CSS (fonter må ligge som fil, font-src self)');

const js = assets.filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(dist, 'assets', f), 'utf8')).join('\n');
sjekk(!/style="/.test(js.replace(/\\"/g, '"').replace(/data-[a-z-]+="[^"]*"/g, '')), 'style="…" i HTML-strenger i JS (blokkeres av CSP)');
const cdn = js.match(/https:\/\/(cdn\.|unpkg|cdnjs|fonts\.googleapis)[^"'`\s]*/g);
sjekk(!cdn, 'adresser til CDN i JS: ' + (cdn || []).join(', '));
// Ingen tredjeparts-skript for video: bare iframe (youtube-nocookie, tiktok.com/embed/v2), aldri deres JS-API.
const tredje = js.match(/https:\/\/(www\.youtube\.com\/(iframe_api|embed\/)|www\.tiktok\.com\/embed\.js|player\.vimeo\.com\/api|www\.instagram\.com\/embed\.js)[^"'`\s]*/g);
sjekk(!tredje, 'tredjeparts videoskript/-spiller i JS: ' + (tredje || []).join(', '));
sjekk(!/<script[^>]+src=["']?https?:/.test(html), 'eksternt <script src> i index.html');

const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'));
sjekk(manifest.name === lag.navn && manifest.theme_color === lag.farger.primar, 'manifest har feil navn eller farge');
sjekk(fs.existsSync(path.join(dist, lag.logo)), 'logoen mangler i bygget');

if (feil.length) {
  console.error('Bygget for «' + lag.id + '» har feil:\n - ' + feil.join('\n - '));
  process.exit(1);
}
console.log(`Bygget for «${lag.id}» er sjekket: CSP (connect-src ${lag.supabase.url}; frame-src ${cspFrame.join(" ") || "none"}), theme-color ${lag.farger.primar}, lagfarger i CSS, manifest og logo.`);
