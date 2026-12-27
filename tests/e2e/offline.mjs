// 离线缓存：第二次打开不再下载资源、断网能进入、发布新版后刷新就是新版且不重复下载没变的模型。
// 用法：npm run build && node tests/e2e/offline.mjs
import { cp, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { serve, launch } from './lib.mjs';

const server = await serve('dist'), browser = await launch(), context = await browser.newContext();
const visit = async () => {
  server.hits.length = 0;
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(server.url);
  await page.waitForFunction(() => !document.getElementById('enter').disabled, null, { timeout: 60000 });
  return { page, errors };
};
const cached = (page) => page.evaluate(async () => (await (await caches.open('aurora-snow-shore')).keys()).map((r) => r.url.split('/').pop()));
/** 条件是异步的，逐次取值判断。 */
const until = async (what, check) => {
  for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise((r) => { setTimeout(r, 100); }); }
  assert.fail(`等不到：${what}`);
};
const heavy = () => server.hits.filter((p) => /\.(glb|js|css)$/.test(p) && p !== 'sw.js');

const first = await visit();
await first.page.evaluate(() => navigator.serviceWorker.ready);
const names = await cached(first.page);
for (const kind of [/^hero\.glb\?v=/, /^sea\.glb\?v=/, /^cat\.glb\?v=/, /^index-.*\.js$/, /^index-.*\.css$/, /^$/]) assert.ok(names.some((n) => kind.test(n)), `缓存里缺 ${kind}：${names}`);
await first.page.close();
console.log('PASS 首次打开后资源都已存下');

const second = await visit();
assert.deepEqual(heavy(), [], '第二次打开不该再下载资源');
await second.page.close();
console.log('PASS 第二次打开不再下载资源');

server.use(null);
const offline = await visit();
await offline.page.click('#enter');
assert.equal(await offline.page.evaluate(() => document.getElementById('start').style.display), 'none');
assert.deepEqual(offline.errors, []);
await offline.page.close();
console.log('PASS 断网也能进入');

// 造一个新版：脚本换名、标题改掉，模型不变
const next = await mkdtemp(join(tmpdir(), 'aurora-next-'));
try {
  await cp('dist', next, { recursive: true });
  const old = (await readdir(join(next, 'assets'))).find((f) => f.endsWith('.js')), fresh = 'index-NEXT0000.js';
  await rename(join(next, 'assets', old), join(next, 'assets', fresh));
  for (const f of ['index.html', 'sw.js']) await writeFile(join(next, f), (await readFile(join(next, f), 'utf8')).replaceAll(old, fresh).replace('<title>极光雪岸', '<title>新版'));
  server.use(next);
  const updated = await visit();
  assert.equal(await updated.page.title(), '新版', '发布后第一次打开就应是新版');
  await until('新的缓存脚本装好待命', () => updated.page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting));
  assert.ok(!server.hits.some((p) => p.endsWith('.glb')), `没变的模型不该重新下载：${server.hits}`);
  await updated.page.close(); // 旧页面都关掉后新的缓存脚本才接管
  const after = await visit();
  await until('旧文件清掉', async () => !(await cached(after.page)).includes(old));
  assert.ok((await cached(after.page)).includes(fresh));
  assert.deepEqual(heavy(), []);
  console.log('PASS 新版立即生效，旧文件清掉，模型不重复下载');
} finally {
  await rm(next, { recursive: true, force: true });
}
await browser.close();
server.close();
