// 冒烟：打开各出生点截图，检查画布尺寸、控制台与资源。用法：node tests/e2e/smoke.mjs [url]
import { mkdir } from 'node:fs/promises';
import { serve, open } from './lib.mjs';

const server = process.argv[2] ? null : await serve('dist');
const base = process.argv[2] || server.url;
await mkdir('test-results/smoke', { recursive: true });
const { browser, page, errors, requests } = await open(`${base}?dev`);
await page.waitForFunction(() => window.__aurora);
await page.screenshot({ path: 'test-results/smoke/00-start.png' });
await page.click('#enter');
const shot = async (name, fn, wait = 900) => {
  if (fn) await page.evaluate(fn);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `test-results/smoke/${name}.png` });
};
await shot('01-spawn');
for (const id of ['living', 'kitchen', 'play', 'attic', 'shore', 'suite', 'bay']) await shot(`02-${id}`, `window.__aurora.travel('${id}')`);
await shot('03-whale-outside', 'window.__aurora.travelToWhale()', 200);
await shot('04-whale-inside', `(() => { const g = window.__aurora.game; g.enterWhale(); })()`, 1200);
const canvas = await page.evaluate(() => { const c = document.getElementById('view').getBoundingClientRect(); return [c.width, c.height, innerWidth, innerHeight]; });
const info = await page.evaluate(() => ({
  gl: (() => { const g = window.__aurora.view.renderer.getContext(); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })(),
  audio: window.__aurora.audio.running,
}));
const fps = await page.evaluate(async () => {
  window.__aurora.travel('spawn');
  let n = 0; const t0 = performance.now();
  await new Promise((r) => { const f = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
  return n / 3;
});
console.log(JSON.stringify({ canvas, ...info, fps, requests: requests.map(([s, u]) => `${s} ${u.replace(base, './')}`), errors }, null, 1));
await browser.close();
server?.close();
