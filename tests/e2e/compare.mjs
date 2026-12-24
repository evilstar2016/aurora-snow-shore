// 两个构建产物的画面与每帧耗时对比。用法：node tests/e2e/compare.mjs <旧dist[?参数]> <新dist[?参数]> [frame|image|all] [场景,场景]
// 两个版本开在同一个浏览器里交替测量，机器上有别的程序占用显卡时，比值仍然可信。
import { mkdir, writeFile } from 'node:fs/promises';
import { serve, launch, SCENES, gotoScene, freeze } from './lib.mjs';

const [a, b, what = 'all', only] = process.argv.slice(2);
if (!b) throw new Error('需要两个 dist 目录');
const scenes = only ? only.split(',') : Object.keys(SCENES);
const MIN_PSNR = 60, MAX_DIFF_PIXELS = 0.05;
const browser = await launch();
const sides = await Promise.all([a, b].map(async (spec) => {
  const [dir, query = ''] = spec.split('?');
  return { server: await serve(dir), query: `?dev&${query}` };
}));
const openPage = async ({ server, query }, viewport, fixed) => {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', (e) => { throw e; });
  if (fixed) await page.addInitScript(() => { let q = 7; Math.random = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; Date.now = () => 1;
    // 噪声贴图用随机数作画，three.js 建对象时也会取随机数；每张画布重新播种，纹样才不受创建顺序影响
    const create = document.createElement.bind(document);
    document.createElement = (tag, ...a) => { if (tag === 'canvas') q = 7; return create(tag, ...a); };
  });
  await page.goto(server.url + query);
  await freeze(page);
  return page;
};
const median = (v) => [...v].sort((x, y) => x - y)[v.length >> 1];
let failed = false;

if (what !== 'image') {
  const pages = [];
  for (const s of sides) pages.push(await openPage(s, { width: 1920, height: 1080 }));
  const block = (page, n) => page.evaluate((n) => {
    const out = [];
    for (let i = 0; i < n + 1; i++) { const t = performance.now(); window.__aurora.view.update(2 + i / 60, 1 / 60); window.__sync(); if (i) out.push(performance.now() - t); }
    return out;
  }, n);
  for (const id of scenes) {
    const times = [[], []];
    for (const p of pages) { await gotoScene(p, id); await block(p, 3); }
    for (let round = 0; round < 10; round++) for (const i of round % 2 ? [1, 0] : [0, 1]) times[i].push(median(await block(pages[i], 5)));
    const ratios = times[0].map((t, i) => t / times[1][i]);
    console.log(id.padEnd(8), JSON.stringify({ 旧: +median(times[0]).toFixed(1), 新: +median(times[1]).toFixed(1), 旧最小: +Math.min(...times[0]).toFixed(1), 新最小: +Math.min(...times[1]).toFixed(1), 快几倍: +median(ratios).toFixed(2) }));
  }
  for (const p of pages) await p.close();
}

if (what !== 'frame') {
  const shots = await Promise.all(sides.map(async (s) => {
    const page = await openPage(s, { width: 1280, height: 720 }, true), out = {};
    for (const id of scenes) {
      await gotoScene(page, id);
      out[id] = await page.evaluate((id) => {
        const { view: v, game } = window.__aurora;
        // 游动相位按动物对象累计，冻结前跑了几帧就差几帧；换成新对象，两边从同一相位开始
        game.ocean.whale = { ...game.ocean.whale };
        game.ocean.creatures = game.ocean.creatures.map((c) => ({ ...c }));
        const snow = v.env.root.children.find((o) => o.isPoints && o.material.map); // 飘雪位置依赖帧历史，不参与对比
        if (snow) snow.removeFromParent();
        if (id === 'suite') game.cam.yaw = 1;
        for (let i = 0; i < 100; i++) v.update(5, 1 / 60);
        return v.renderer.domElement.toDataURL('image/png');
      }, id);
    }
    await page.close();
    return out;
  }));
  const page = await browser.newPage();
  for (const id of scenes) {
    const r = await page.evaluate(async (urls) => {
      const [p, q] = await Promise.all(urls.map(async (u) => {
        const i = new Image(); i.src = u; await i.decode();
        const x = new OffscreenCanvas(i.width, i.height).getContext('2d');
        x.drawImage(i, 0, 0);
        return x.getImageData(0, 0, i.width, i.height).data;
      }));
      let se = 0, max = 0, big = 0, light = 0;
      for (let i = 0; i < p.length; i += 4) {
        let m = 0;
        for (let k = 0; k < 3; k++) { const d = Math.abs(p[i + k] - q[i + k]); se += d * d; m = Math.max(m, d); light += p[i + k]; }
        max = Math.max(max, m);
        if (m > 8) big++;
      }
      const n = p.length / 4;
      return { psnr: se ? 10 * Math.log10(65025 / (se / (n * 3))) : 999, max, big: (big / n) * 100, light: light / n / 3 };
    }, shots.map((s) => s[id]));
    const ok = r.psnr >= MIN_PSNR && r.big <= MAX_DIFF_PIXELS && r.light > 1;
    failed ||= !ok;
    if (!ok) { // 存下来供人看
      await mkdir('test-results/compare', { recursive: true });
      for (const [i, name] of ['旧', '新'].entries()) await writeFile(`test-results/compare/${id}-${name}.png`, Buffer.from(shots[i][id].split(',')[1], 'base64'));
    }
    console.log(id.padEnd(8), JSON.stringify({ PSNR: +r.psnr.toFixed(1), 最大差: r.max, '差异>8像素%': +r.big.toFixed(3), 平均亮度: Math.round(r.light), 合格: ok }));
  }
}
await browser.close();
for (const s of sides) s.server.close();
if (failed) process.exitCode = 1;
