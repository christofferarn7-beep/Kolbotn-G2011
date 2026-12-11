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
sjekk(new RegExp(`connect-src 'self' ${lag.supabase.url.replace(/[.]/g, '\\.')};`).test(csp), `CSP: connect-src skal være 'self' ${lag.supabase.url}`);
sjekk(/img-src 'self' data: blob:/.test(csp) && (lag.csp?.img || []).every((u) => csp.includes(u)) && (lag.csp?.frame || []).every((u) => csp.includes(u)), 'CSP: img-src må ha blob: og kildene fra oppsettfila (csp.img/csp.frame)');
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

const manifest = JSON.parse(fs.readFileSync(path.join(dist, 'manifest.webmanifest'), 'utf8'));
sjekk(manifest.name === lag.navn && manifest.theme_color === lag.farger.primar, 'manifest har feil navn eller farge');
sjekk(fs.existsSync(path.join(dist, lag.logo)), 'logoen mangler i bygget');

if (feil.length) {
  console.error('Bygget for «' + lag.id + '» har feil:\n - ' + feil.join('\n - '));
  process.exit(1);
}
console.log(`Bygget for «${lag.id}» er sjekket: CSP (connect-src ${lag.supabase.url}), theme-color ${lag.farger.primar}, lagfarger i CSS, manifest og logo.`);
