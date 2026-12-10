import { defineConfig } from 'vite';
import { lagPlugin } from './lag-plugin.js';

// Laget velges ved bygg: LAG=<id> (fil i lag/<id>.json). Standard: kolbotn-g2011.
// Demo uten innlogging: VITE_DEMO=1. Se NYTT_LAG.md i repo-roten.
export default defineConfig({
  base: './',
  plugins: [lagPlugin(process.env.LAG || 'kolbotn-g2011')],
  build: { outDir: 'dist', assetsInlineLimit: 0 }
});
