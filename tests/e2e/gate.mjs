// 性能门槛：不达标就以非零码退出。用法：node tests/e2e/gate.mjs [dist目录] [冷启动次数] [boot|tour|all] [带宽Mbps/延迟ms]
// 要在有显卡的机器上跑；冷启动每次都用全新的浏览器配置，没有着色器缓存。
import { serve, launch, SCENES, gotoScene, freeze } from './lib.mjs';

const [dir = 'dist', runs = '5', what = 'all', net] = process.argv.slice(2);
// 点击到响应含显卡把画面真正显示出来的时间，集显一帧约 30 毫秒，实测中位 88；100 毫秒以内人感觉不到等待
const LIMIT = { 点击到响应: 100, 进入后最长阻塞: 50, 进入后新编译: 0, 走遍场景新编译: 0, 每帧: 45 };
const server = await serve(dir);
const median = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v]));
const problems = [];
const check = (name, value) => { if (value > LIMIT[name]) problems.push(`${name} ${Math.round(value * 10) / 10} 超过 ${LIMIT[name]}`); };

/** 页面脚本运行之前装好探针：统计着色器链接数、主线程长任务、点击到画面呈现（浏览器的事件计时，精度 8 毫秒）。 */
const probe = () => {
  const p = window.__probe = { links: 0, long: [], enabled: 0, shown: 0, clicked: 0, linksAtEnter: 0 };
  const { linkProgram } = WebGL2RenderingContext.prototype;
  WebGL2RenderingContext.prototype.linkProgram = function (...a) { p.links++; return linkProgram.apply(this, a); };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) p.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) if (e.name === 'click' && !p.clicked) { p.clicked = e.startTime; p.shown = e.startTime + e.duration; }
  }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  addEventListener('DOMContentLoaded', () => {
    const b = document.getElementById('enter');
    new MutationObserver((_, o) => { if (b.disabled) return; o.disconnect(); p.enabled = performance.now(); p.linksAtEnter = p.links; const r = b.getBoundingClientRect(); window.__enabled?.([r.x + r.width / 2, r.y + r.height / 2]); }).observe(b, { attributes: true });
  });
};

if (what !== 'tour') {
  const rows = [];
  for (let i = 0; i < Number(runs); i++) {
    const browser = await launch();
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => problems.push(`页面错误：${e.message}`));
    let enabled;
    const ready = new Promise((r) => { enabled = r; });
    await page.exposeFunction('__enabled', (at) => enabled(at));
    await page.addInitScript(probe);
    if (net) {
      const [mbps, latency] = net.split('/').map(Number), cdp = await page.context().newCDPSession(page);
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: mbps * 125000, uploadThroughput: mbps * 125000 });
    }
    await page.goto(server.url, { waitUntil: 'commit' });
    await page.mouse.click(...await ready); // 按钮一亮就点，不等页面空闲
    await page.waitForFunction(() => window.__probe.shown, null, { timeout: 60000 });
    await page.waitForTimeout(net ? 4000 : 2500);
    rows.push(await page.evaluate(() => {
      const p = window.__probe, worst = (f) => Math.max(0, ...p.long.filter(f).map((e) => e[1]));
      return { 可进入: p.enabled, 点击到响应: p.shown - p.clicked, 可玩: p.shown, 进入前最长阻塞: worst((e) => e[0] < p.enabled), 进入后最长阻塞: worst((e) => e[0] >= p.enabled), 进入后新编译: p.links - p.linksAtEnter, 程序数: p.links };
    }));
    await browser.close();
  }
  const mid = Object.fromEntries(Object.keys(rows[0]).map((k) => [k, median(rows.map((r) => r[k]))]));
  const max = Object.fromEntries(Object.keys(rows[0]).map((k) => [k, Math.max(...rows.map((r) => r[k]))]));
  console.log(`冷启动 ${runs} 次 中位`, JSON.stringify(round(mid)));
  console.log(`冷启动 ${runs} 次 最差`, JSON.stringify(round(max)));
  for (const k of ['点击到响应', '进入后最长阻塞']) check(k, mid[k]);
  if (!net) check('进入后新编译', max.进入后新编译); // 慢网下动物在进入后才到，会异步编译
}

if (what !== 'boot') {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => problems.push(`页面错误：${e.message}`));
  await page.addInitScript(probe);
  await page.goto(`${server.url}?dev`);
  await freeze(page);
  const start = await page.evaluate(() => window.__probe.links);
  for (const id of Object.keys(SCENES)) {
    const before = await page.evaluate(() => { window.__sync(); window.__known = new Set(window.__aurora.view.renderer.info.programs); window.__t = performance.now(); return window.__probe.links; });
    await gotoScene(page, id);
    const r = await page.evaluate((before) => {
      const { view } = window.__aurora, times = [];
      view.update(1, 1 / 60);
      window.__sync();
      const first = performance.now() - window.__t;
      const added = view.renderer.info.programs.filter((p) => !window.__known.has(p)).map((p) => p.name || p.type);
      for (let i = 0; i < 24; i++) { const t = performance.now(); view.update(2 + i / 60, 1 / 60); window.__sync(); if (i > 3) times.push(performance.now() - t); }
      times.sort((a, b) => a - b);
      return { 首次进入: first, 每帧: times[times.length >> 1], 新编译: window.__probe.links - before, 程序: added.join(',') };
    }, before);
    console.log(id.padEnd(8), JSON.stringify(round(r)));
    if (r.每帧 > LIMIT.每帧) problems.push(`${id} 每帧 ${Math.round(r.每帧)} 毫秒超过 ${LIMIT.每帧}`);
  }
  // 逼它自动降画质，期间也不该重新编译
  const drop = await page.evaluate(() => {
    const { view } = window.__aurora, worst = [];
    window.__aurora.travel('spawn');
    for (let i = 0; i < 600 && view.quality > 0; i++) { const q = view.quality, t = performance.now(); view.update(3 + i / 30, 1 / 30); window.__sync(); if (view.quality !== q) worst.push(Math.round(performance.now() - t)); }
    return { 画质: view.quality, 切换帧: worst };
  });
  const total = (await page.evaluate(() => window.__probe.links)) - start;
  console.log('降画质', JSON.stringify(drop), '走遍场景新编译', total);
  check('走遍场景新编译', total);
  await browser.close();
}
server.close();
console.log(problems.length ? `未达标：\n  ${problems.join('\n  ')}` : '全部达标');
if (problems.length) process.exitCode = 1;
