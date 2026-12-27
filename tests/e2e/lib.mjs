// 真实浏览器测试的公共部分：起静态服务器（挂在子目录下，模拟 Pages）、开浏览器、收集错误。
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary' };

/** hits 记录服务器实际收到的请求；use(目录) 模拟发布新版，use(null) 模拟断网。 */
export async function serve(dir, prefix = '/aurora-snow-shore/') {
  const hits = [];
  const server = createServer(async (req, res) => {
    if (!dir) { req.socket.destroy(); return; }
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith(prefix)) { res.writeHead(404).end(); return; }
    path = normalize(path.slice(prefix.length) || 'index.html');
    hits.push(path);
    try {
      const body = await readFile(join(dir, path));
      res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream', 'content-length': body.length }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}${prefix}`, hits, use(next) { dir = next; }, close: () => server.close() };
}

export const launch = () => chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'],
});

/** 性能检查走遍的场景：名字 → 在页面里执行的进入方式。 */
export const SCENES = {
  spawn: "a.travel('spawn')", living: "a.travel('living')", kitchen: "a.travel('kitchen')", play: "a.travel('play')", attic: "a.travel('attic')",
  mirror: 'a.place({ x: 3.7, y: 1.5, z: -19.4, yaw: Math.PI / 2 })', shore: "a.travel('shore')", suite: "a.travel('suite')", bay: "a.travel('bay')",
  whale: 'a.travelToWhale(); a.game.cooldown.whale = 1e9', inside: 'a.game.enterWhale()', fantasy: "a.game.enterFantasy('blue'); a.game.fantasy.t = 1e9",
};
/** 等页面可以进入，停掉实时循环；__sync() 等显卡画完当前帧。 */
export async function freeze(page) {
  await page.waitForFunction(() => window.__aurora && !document.getElementById('enter').disabled);
  await page.evaluate(() => {
    const a = window.__aurora, gl = a.view.renderer.getContext(), px = new Uint8Array(4);
    a.setPaused(true);
    window.__sync = () => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  });
}
export const gotoScene = (page, id) => page.evaluate(`(() => { const a = window.__aurora; if (a.game.space !== 'world') a.travel('spawn'); ${SCENES[id]}; })()`);

export async function open(url, { width = 1280, height = 720 } = {}) {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [], requests = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));
  page.on('response', (r) => { requests.push([r.status(), r.url()]); if (r.status() >= 400) errors.push(`HTTP ${r.status()} ${r.url()}`); });
  await page.goto(url, { waitUntil: 'load' });
  return { browser, page, errors, requests };
}
