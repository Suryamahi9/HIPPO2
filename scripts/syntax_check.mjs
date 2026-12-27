// Fast syntax check for the TypeScript sources using esbuild's parser.
// Usage: node scripts/syntax_check.mjs [file-or-glob ...]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = new URL('..', import.meta.url).pathname;
const appDir = join(root, 'app');
const esbuild = await import(pathToFileURL(join(appDir, 'node_modules/esbuild/lib/main.js')).href);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.ts$/.test(name)) out.push(p);
  }
  return out;
}

const files = process.argv.slice(2).length ? process.argv.slice(2) : walk(join(appDir, 'src'));
let failed = 0;
for (const f of files) {
  try {
    await esbuild.transform(readFileSync(f, 'utf8'), { loader: 'ts', target: 'es2020' });
    console.log('ok  ', relative(root, f));
  } catch (e) {
    failed++;
    for (const err of e.errors ?? []) {
      console.log('ERR ', relative(root, f), `${err.location?.line}:${err.location?.column}`, err.text);
      if (err.location?.lineText) {
        const { column, length } = err.location;
        console.log('     ' + err.location.lineText);
        console.log('     ' + ' '.repeat(column) + '^'.repeat(Math.max(1, length || 1)));
      }
    }
  }
}
process.exit(failed ? 1 : 0);
