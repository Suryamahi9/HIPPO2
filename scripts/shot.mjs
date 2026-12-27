// Headless verification harness: loads a built HTML file, captures console errors, waits for a
// readiness flag, optionally scrolls to sections / runs scripted interactions, and saves screenshots.
//   node scripts/shot.mjs <html-path> <out-dir> [actions.json]
import { chromium } from 'playwright';
import { readFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [, , htmlArg, outArg, actionsArg] = process.argv;
const htmlPath = resolve(htmlArg);
const outDir = resolve(outArg || join(here, '..', 'app', 'dist', 'shots'));
await mkdir(outDir, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(1, 6).join('\n')}`));
await page.goto('file://' + htmlPath);
let actions = [];
if (actionsArg) actions = JSON.parse(actionsArg.trim().startsWith('[') ? actionsArg : await readFile(resolve(actionsArg), 'utf8'));
for (const a of actions) {
  if (a.wait) await page.waitForTimeout(a.wait);
  if (a.viewport) await page.setViewportSize(a.viewport);
  if (a.scrollTo !== undefined) {
    await page.evaluate((y) => (window.__hippo?.jump ? window.__hippo.jump(y) : window.scrollTo(0, y)), a.scrollTo);
  }
  if (a.scrollToSelector) {
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const y = el.getBoundingClientRect().top + window.scrollY;
      if (window.__hippo?.jump) window.__hippo.jump(y);
      else window.scrollTo(0, y);
    }, a.scrollToSelector);
  }
  // Centre an element in the viewport (used to land exactly on a section coordinate).
  if (a.scrollCenter) {
    await page.evaluate((sel) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const y = el.getBoundingClientRect().top + window.scrollY + el.offsetHeight / 2 - window.innerHeight / 2;
      if (window.__hippo?.jump) window.__hippo.jump(y);
      else window.scrollTo(0, y);
    }, a.scrollCenter);
  }
  // Scroll by a fraction of a section's height from its top (for mid-section states).
  if (a.scrollFrac) {
    await page.evaluate(([sel, frac]) => {
      const el = document.querySelector(sel);
      if (!el) return;
      const y = el.getBoundingClientRect().top + window.scrollY + el.offsetHeight * frac - window.innerHeight / 2;
      if (window.__hippo?.jump) window.__hippo.jump(y);
      else window.scrollTo(0, y);
    }, [a.scrollFrac[0], a.scrollFrac[1]]);
  }
  if (a.click) await page.click(a.click);
  if (a.type) await page.type(a.type.sel, a.type.text);
  if (a.keyboard) await page.keyboard.type(a.keyboard);
  // Simulate n fixed frames without waiting for real time (software GL renders very slowly).
  if (a.settle) {
    await page.evaluate((n) => window.__hippo?.settle?.(n), a.settle);
  }
  if (a.pause) await page.evaluate(() => window.__hippo?.pause?.());
  if (a.resume) await page.evaluate(() => window.__hippo?.resume?.());
  if (a.eval) {
    const r = await page.evaluate(a.eval);
    logs.push(`[eval] ${JSON.stringify(r)}`);
  }
  if (a.shot) {
    await page.waitForTimeout(a.shotWait ?? 300);
    await page.screenshot({ path: join(outDir, a.shot), type: 'jpeg', quality: 60, timeout: 120000 });
    if (a.pause) await page.evaluate(() => window.__hippo?.resume?.());
  }
}
// Collapse repeated identical messages so a per-frame error does not flood the output.
const counts = new Map();
for (const l of logs) counts.set(l, (counts.get(l) || 0) + 1);
const shown = new Set();
for (const l of logs) {
  if (shown.has(l)) continue;
  shown.add(l);
  const n = counts.get(l);
  console.log(n > 1 ? `${l}   (×${n})` : l);
}
console.log(logs.length ? '' : '(no console output)');
await browser.close();
