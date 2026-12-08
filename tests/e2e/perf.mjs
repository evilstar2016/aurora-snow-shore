// 各场景实时帧率与绘制开销。用法：node tests/e2e/perf.mjs
import { serve, open } from './lib.mjs';
const server = await serve('dist');
const { browser, page, errors } = await open(`${server.url}?dev`, { width: 1920, height: 1080 });
await page.waitForFunction(() => window.__aurora);
await page.click('#enter');
const measure = async (name, setup) => {
  await page.evaluate(setup);
  const r = await page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 600));
    let n = 0; const t0 = performance.now();
    await new Promise((r) => { const f = () => { n++; performance.now() - t0 < 2500 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); });
    const i = window.__aurora.view.renderer.info;
    return { fps: Math.round(n / ((performance.now() - t0) / 1000)), calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures };
  });
  console.log(name.padEnd(8), JSON.stringify(r));
};
for (const id of ['spawn', 'living', 'play', 'shore', 'suite', 'bay']) await measure(id, `window.__aurora.travel('${id}')`);
await measure('水下', 'window.__aurora.travelToWhale(); window.__aurora.game.cooldown.whale = 1e9');
await measure('鲸腹', 'window.__aurora.game.enterWhale()');
// 反复切换场景后几何体/纹理数量应保持稳定
for (let k = 0; k < 5; k++) for (const id of ['spawn', 'kitchen', 'suite']) await page.evaluate((i) => window.__aurora.travel(i), id);
await measure('往返后', "window.__aurora.travel('spawn')");
console.log('errors', errors);
await browser.close();
server.close();
