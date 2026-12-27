// 载入的几种不顺利情况：动物晚到、动物失败、主角失败。用法：npm run build && node tests/e2e/load.mjs
import assert from 'node:assert/strict';
import { serve, launch } from './lib.mjs';

const server = await serve('dist'), browser = await launch();
const start = async (route, query = '') => {
  const page = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
  for (const [file, act] of Object.entries(route)) await page.route(`**/${file}.glb*`, act);
  await page.goto(server.url + query);
  return page;
};
const ready = (page) => page.waitForFunction(() => !document.getElementById('enter').disabled, null, { timeout: 60000 });
const overlay = (page) => page.evaluate(() => document.getElementById('start').style.display);
const abort = (r) => r.abort();

{
  let release;
  const held = new Promise((r) => { release = r; });
  const page = await start({ sea: async (r) => { await held; await r.continue(); } }, '?dev');
  await page.keyboard.press('KeyW');
  assert.equal(await overlay(page), '', '没准备好时按键不该进入');
  await ready(page);
  await page.click('#enter');
  assert.equal(await overlay(page), 'none');
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => !!window.__aurora), false, '此时动物还没到');
  release();
  await page.waitForFunction(() => window.__aurora);
  await page.evaluate(() => { const a = window.__aurora; a.setPaused(true); a.travelToWhale(); a.game.cooldown.whale = 1e9; });
  assert.ok(await page.evaluate(() => { let whale = false; window.__aurora.view.scene.traverse((o) => { if (o.name === 'swarm-whale') whale = o.visible && o.count === 1; }); return whale; }), '动物到了以后应出现');
  await page.context().close();
  console.log('PASS 动物晚到：先进入，到了再出现');
}
{
  const page = await start({ sea: abort });
  await ready(page);
  await page.click('#enter');
  await page.waitForFunction(() => /部分模型没有载入/.test(document.getElementById('toast').textContent) && document.getElementById('toast').classList.contains('show'));
  await page.context().close();
  console.log('PASS 动物失败：照样能进入，并有提示');
}
{
  const page = await start({ hero: abort });
  await page.waitForFunction(() => /模型载入失败/.test(document.getElementById('enter').textContent));
  await page.waitForTimeout(1500);
  assert.ok(await page.evaluate(() => document.getElementById('enter').disabled && /模型载入失败/.test(document.getElementById('enter').textContent)));
  await page.context().close();
  console.log('PASS 主角失败：提示刷新，不让进入');
}
await browser.close();
server.close();
