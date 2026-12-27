// Build script: bundles the TypeScript source (three.js + postprocessing + gsap + lenis + zustand)
// into a single JS payload and inlines it, together with the stylesheet, into one self-contained HTML file.
//   node scripts/build_hippo.mjs            -> production build  (download/hippo.html, minified)
//   node scripts/build_hippo.mjs --debug    -> debug build       (app/dist/debug.html, inline source maps)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const appDir = join(root, 'app');
const debug = process.argv.includes('--debug');
// Resolve the bundler from the app's own node_modules (this script lives outside the package).
const { build } = await import(pathToFileURL(join(appDir, 'node_modules/esbuild/lib/main.js')).href);

const result = await build({
  entryPoints: [join(appDir, 'src/main.ts')],
  bundle: true,
  format: 'iife',
  target: ['es2020'],
  minify: !debug,
  sourcemap: debug ? 'inline' : false,
  legalComments: 'none',
  write: false,
  logLevel: 'warning',
  define: { 'process.env.NODE_ENV': JSON.stringify(debug ? 'development' : 'production') },
});
const js = result.outputFiles[0].text;
const css = await readFile(join(appDir, 'src/styles.css'), 'utf8');
const body = await readFile(join(appDir, 'src/body.html'), 'utf8');
let html = await readFile(join(appDir, 'src/index.html'), 'utf8');

const jsTag = `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`;
const cssTag = `<style>${css}</style>`;
html = html.replace('/*__CSS__*/', () => cssTag).replace('/*__BODY__*/', () => body).replace('/*__JS__*/', () => jsTag);

const outPath = debug ? join(appDir, 'dist/debug.html') : join(root, 'download/hippo.html');
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, html);
console.log(`${debug ? 'debug' : 'production'} build -> ${outPath} (${(html.length / 1024).toFixed(0)} KB)`);
