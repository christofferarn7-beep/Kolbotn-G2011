// Bygger appen for ett lag, likt på Windows, Mac og Linux:
//   npm run bygg -- kolbotn-g2011          (vanlig, med innlogging)
//   npm run bygg -- testlag-fk --demo      (demo uten innlogging, oppdiktede data)
// Deretter sjekkes bygget (CSP, farger, ingen inline-skript). Resultatet ligger i dist/.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const lag = args.find((a) => !a.startsWith('--')) || process.env.LAG || 'kolbotn-g2011';
const demo = args.includes('--demo');

const env = { ...process.env, LAG: lag, VITE_DEMO: demo ? '1' : '0' };
const kjor = (fil, ...a) => {
  const r = spawnSync(process.execPath, [fil, ...a], { cwd: app, env, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
};
console.log(`Bygger for laget «${lag}»${demo ? ' (demo)' : ''} …`);
kjor(path.join(app, 'node_modules', 'vite', 'bin', 'vite.js'), 'build');
kjor(path.join(app, 'scripts', 'sjekk-bygg.mjs'), lag);
