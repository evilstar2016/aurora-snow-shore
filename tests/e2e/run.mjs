// 真实浏览器验收：键盘/鼠标走通关键路线。用法：npm run build && npm run test:e2e [-- <url>]
// 时钟由 ?dev 钩子控制（暂停实时循环后 advance），按键走页面真实事件。
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { serve, open } from './lib.mjs';
import { coastZ } from '../../src/core/terrain.js';
import { OBSERVE, EXIT, route, chamber } from '../../src/core/whale-space.js';

const server = process.argv[2] ? null : await serve('dist');
const base = process.argv[2] || server.url;
const out = 'test-results/e2e';
await mkdir(out, { recursive: true });
const { browser, page, errors, requests } = await open(`${base}?dev`);
await page.waitForFunction(() => window.__aurora);
await page.click('#enter');
await page.evaluate(() => {
  const a = window.__aurora;
  a.setPaused(true);
  window.__warm = new Set(a.view.renderer.info.programs);
  a.game.cooldown.fish = a.game.cooldown.whale = 1e9;
  a.game.ocean.creatures = a.game.ocean.creatures.filter((c) => c.kind !== 'shark');
});

const ev = (fn, arg) => page.evaluate(fn, arg);
const state = () => ev(() => {
  const g = window.__aurora.game, p = g.player;
  return { x: p.x, y: p.y, z: p.z, mode: p.mode, space: g.space, pose: g.pose?.kind ?? null, prompt: g.prompt?.label ?? null,
    promptId: g.prompt?.id ?? null, panel: g.panel?.type ?? null, hunger: g.survival.hunger, lives: g.survival.lives, freeze: g.survival.freeze };
});
const advance = (s) => ev((v) => window.__aurora.advance(v), s);
const press = async (code) => { await page.keyboard.press(code); await advance(0.05); };
const hold = async (code, s) => { await page.keyboard.down(code); await advance(s); await page.keyboard.up(code); await advance(0.02); };
const shot = async (name) => { await advance(0.4); await page.screenshot({ path: `${out}/${name}.png` }); };

async function goTo(x, z, { tol = 0.4, timeout = 60 } = {}) {
  await ev(() => { window.__aurora.game.cam.view = 'back'; });
  await page.keyboard.down('KeyW');
  const ok = await ev(([x, z, tol, timeout]) => {
    const a = window.__aurora, g = a.game, p = g.player;
    for (let t = 0; t < timeout; t += 0.05) {
      if (Math.hypot(p.x - x, p.z - z) < tol || g.space !== 'world') return true;
      g.cam.yaw = Math.atan2(x - p.x, z - p.z);
      a.advance(0.04);
    }
    return false;
  }, [x, z, tol, timeout]);
  await page.keyboard.up('KeyW');
  await advance(0.05);
  if (!ok) assert.fail(`走不到 ${x},${z}：${JSON.stringify(await state())}`);
}
const walk = async (points) => { for (const [x, z] of points) await goTo(x, z); };
async function interact(id) {
  await advance(0.05);
  const s = await state();
  assert.equal(s.promptId, id, `期望交互 ${id}：${JSON.stringify(s)}`);
  await press('KeyT');
}

const results = [];
async function scenario(name, fn) {
  const before = errors.length;
  try {
    await fn();
    assert.equal(errors.length, before, errors.slice(before).join('\n'));
    results.push(['通过', name]);
  } catch (e) {
    results.push(['失败', name, e.message.slice(0, 600)]);
    await page.screenshot({ path: `${out}/FAIL-${results.length}.png` });
  }
}

const canvasFills = async () => {
  const [cw, ch, w, h] = await ev(() => { const c = document.getElementById('view').getBoundingClientRect(); return [c.width, c.height, innerWidth, innerHeight]; });
  assert.deepEqual([cw, ch], [w, h], '画布应铺满视口');
};

await scenario('画布铺满、缩放后仍铺满，首次点击后音频启动，音量与静音可用', async () => {
  await advance(0.2);
  await canvasFills();
  await page.setViewportSize({ width: 900, height: 1000 });
  await advance(0.2);
  await canvasFills();
  await page.setViewportSize({ width: 1280, height: 720 });
  await advance(0.2);
  await canvasFills();
  assert.equal(await ev(() => window.__aurora.audio.running), true);
  await press('KeyM');
  assert.equal(await ev(() => window.__aurora.audio.state.muted), true);
  await press('KeyM');
  await page.fill('#volume', '0.4');
  assert.equal(await ev(() => window.__aurora.audio.state.volume), 0.4);
});

await scenario('雪地行走留脚印，开门进屋，关门后外声减弱、近壁炉有柴火声', async () => {
  await shot('01-spawn');
  await goTo(0, 4);
  assert.ok(await ev(() => window.__aurora.view.env.printCount()) >= 6, '应有脚印');
  await page.mouse.move(700, 400);
  await page.mouse.down();
  await page.mouse.move(420, 380, { steps: 8 });
  await page.mouse.up();
  await advance(0.3);
  await shot('02-snow-footprints');
  await goTo(0, -2.8);
  const outside = await ev(() => window.__aurora.audio.state.levels);
  await interact('door:front');
  await goTo(0, -5.4);
  await interact('door:front');
  await goTo(2.6, -6.4);
  const inside = await ev(() => window.__aurora.audio.state.levels);
  assert.ok(inside.wind < outside.wind * 0.3 && inside.cutoff < 800, '关门后外声减弱');
  assert.ok(inside.fire > 0.3, '壁炉声');
  await ev(() => { const g = window.__aurora.game; g.cam.view = 'auto'; g.cam.yaw = Math.PI / 2; });
  await shot('03-fireplace');
});

await scenario('V 循环四种视角且位置不变', async () => {
  await ev(() => window.__aurora.travel('spawn'));
  const a = await state();
  const names = [];
  for (let i = 0; i < 4; i++) {
    await press('KeyV');
    const view = await ev(() => window.__aurora.game.cam.view);
    names.push(view);
    await shot(`04-view-${view}`);
  }
  assert.equal(new Set(names).size, 4);
  const b = await state();
  assert.deepEqual([a.x, a.z], [b.x, b.z]);
});

await scenario('下水有水花并游泳，Q 下潜，回浅水恢复步行', async () => {
  await ev(() => window.__aurora.travel('shore'));
  await goTo(14, coastZ(14) - 3);
  await goTo(14, coastZ(14) + 9);
  assert.equal((await state()).mode, 'swim');
  await shot('05-swim-surface');
  await hold('KeyQ', 2);
  assert.ok((await state()).y < -2);
  await page.keyboard.down('KeyW');
  await shot('06-swim-under');
  await page.keyboard.up('KeyW');
  await hold('KeyE', 4);
  await goTo(14, coastZ(14) - 4);
  assert.equal((await state()).mode, 'walk');
});

await scenario('G 平稳起飞降落；落海进入游泳', async () => {
  await ev(() => window.__aurora.travel('spawn'));
  await press('KeyG');
  await advance(2.5);
  let s = await state();
  assert.equal(s.mode, 'fly');
  assert.ok(s.y > 4);
  await shot('07-flying');
  await press('KeyG');
  let last = (await state()).y, jump = 0;
  for (let i = 0; i < 80 && (await state()).mode === 'fly'; i++) {
    await advance(0.1);
    const y = (await state()).y;
    jump = Math.max(jump, Math.abs(y - last));
    last = y;
  }
  s = await state();
  assert.equal(s.mode, 'walk');
  assert.ok(jump < 0.5, `下降速度应平缓 ${jump}`);
  await press('KeyG');
  await advance(2);
  await goTo(8, coastZ(8) + 14);
  await press('KeyG');
  await advance(8);
  assert.equal((await state()).mode, 'swim');
});

await scenario('钓鱼 → 厨房库存 → 做鱼菜 → 端上桌 → 坐着吃（饥饿 -1）', async () => {
  await ev(() => window.__aurora.travel('shore'));
  let fish = 0;
  for (let i = 0; i < 12 && !fish; i++) {
    await interact('fishing');
    if (i === 0) await shot('08-fishing');
    await ev(() => { const a = window.__aurora; for (let t = 0; t < 10 && a.game.pose?.state !== 'bite'; t += 0.1) a.advance(0.1); });
    await press('KeyT');
    fish = await ev(() => window.__aurora.game.inventory.fish);
  }
  assert.ok(fish > 0);
  await ev(() => { window.__aurora.game.survival.hunger = 4; window.__aurora.travel('kitchen'); });
  await goTo(9.5, -23.8);
  await interact('stove');
  await shot('09-kitchen-panel');
  await page.click('[data-ingredient="fish"]');
  await page.click('[data-recipe="grilledFish"]');
  await advance(6);
  await interact('stove');
  await walk([[9.7, -15], [9.7, -13], [8.2, -11], [8.4, -8.6]]);
  await interact('table:cabin');
  await goTo(9, -7.6);
  await interact('seat:chairA');
  await ev(() => { window.__aurora.game.cam.view = 'auto'; window.__aurora.game.cam.pitch = -0.45; });
  await shot('10-dining');
  await press('KeyT');
  await advance(4);
  assert.equal((await state()).hunger, 3);
  await press('KeyX');
  assert.equal((await state()).pose, null);
});

await scenario('每道菜与饮料都能摆上桌', async () => {
  await ev(() => {
    const g = window.__aurora.game;
    g.tables.cabin = ['salad', 'risotto', 'soup', 'friedRice', 'pancake', 'noodle'].map((id) => ({ kind: 'food', id }));
    window.__aurora.place({ x: 10.4, y: 1.5, z: -7, yaw: Math.PI });
    g.cam.view = 'first'; g.cam.pitch = -0.7;
  });
  await shot('11-dishes');
  await ev(() => { const g = window.__aurora.game; g.tables.cabin = [{ kind: 'food', id: 'grilledFish' }, { kind: 'food', id: 'fishSoup' }, ...['cocoa', 'orange', 'berry', 'soda'].map((id) => ({ kind: 'drink', id }))]; });
  await shot('12-dishes-drinks');
  await ev(() => { window.__aurora.game.tables.cabin = []; window.__aurora.game.cam.view = 'auto'; window.__aurora.place({ x: 12.2, y: 1.5, z: -6, yaw: Math.PI / 2 }); });
  await interact('drinks');
  await page.click('[data-drink="cocoa"]');
  await advance(0.2);
  assert.equal(await ev(() => window.__aurora.game.carry.id), 'cocoa');
});

await scenario('衣柜独立搭配；化妆特写可绘制、擦除、撤销', async () => {
  await ev(() => { window.__aurora.game.carry = null; window.__aurora.place({ x: -12.5, y: 1.5, z: -6, yaw: Math.PI }); });
  await ev(() => { window.__aurora.game.player.yaw = 0; });
  await interact('wardrobe');
  await page.click('[data-outfit="coat:indigo"]');
  await page.click('[data-outfit="kimono:ice"]');
  await page.click('[data-outfit="hair:frost"]');
  await ev(() => { const g = window.__aurora.game; g.player.yaw = Math.PI; g.cam.yaw = 0; g.cam.pitch = -0.1; });
  await shot('13-wardrobe');
  await press('KeyX');
  await ev(() => window.__aurora.place({ x: 4.2, y: 1.5, z: -19.4, yaw: Math.PI / 2 }));
  await interact('vanity');
  await ev(() => { window.__aurora.game.player.yaw = -Math.PI / 2; });
  await shot('14-makeup-before');
  const painted = () => ev(() => window.__aurora.view.girl.face.painted());
  assert.equal(await painted(), 0);
  const stroke = async () => { await page.mouse.move(600, 400); await page.mouse.down(); await page.mouse.move(690, 400, { steps: 10 }); await page.mouse.up(); await advance(0.1); };
  await stroke();
  const first = await painted();
  assert.ok(first > 100, `应画上颜色 ${first}`);
  await shot('15-makeup-after');
  await page.click('[data-act="erase"]');
  await stroke();
  assert.ok((await painted()) < first, '橡皮擦');
  await page.click('[data-act="undo"]');
  assert.equal(await painted(), first, '撤销');
  await press('KeyX');
  await ev(() => { const g = window.__aurora.game; g.cam.view = 'front'; g.cam.yaw = -Math.PI / 2; g.player.yaw = -Math.PI / 2; });
  await shot('16-selfie');
  await ev(() => { window.__aurora.game.cam.view = 'auto'; });
});

await scenario('细节特写：镜子映出角色、手指与渐变指甲', async () => {
  await ev(() => { window.__aurora.place({ x: 3.7, y: 1.5, z: -19.4, yaw: Math.PI / 2 }); const g = window.__aurora.game; g.cam.view = 'first'; g.cam.yaw = Math.PI / 2; g.cam.pitch = -0.05; });
  await shot('42-mirror');
  await ev(() => {
    const a = window.__aurora;
    a.game.cam.view = 'auto';
    a.place({ x: 0, y: 1.5, z: 3, yaw: 0 });
    a.advance(1);
    const v = a.view, hand = v.girl.root.position;
    v.camera.fov = 18; v.camera.updateProjectionMatrix();
    v.camera.position.set(hand.x + 0.35, hand.y + 0.85, hand.z + 1.1);
    v.camera.lookAt(hand.x + 0.18, hand.y + 0.72, hand.z);
    v.renderer.render(v.scene, v.camera); // 绕过后处理直接画，会另外编译一批程序，不计入
    for (const p of v.renderer.info.programs) window.__warm.add(p);
  });
  await page.screenshot({ path: `${out}/43-hand.png` });
});

await scenario('卧室灯、躺下转头、马桶、洗手、泡澡换浴巾', async () => {
  await ev(() => window.__aurora.place({ x: -9.2, y: 1.5, z: -6.4, yaw: Math.PI / 2 }));
  await interact('switch:master');
  assert.equal(await ev(() => window.__aurora.game.lights.master), false);
  await interact('switch:master');
  await ev(() => window.__aurora.place({ x: -13.2, y: 1.5, z: -10.5, yaw: -Math.PI / 2 }));
  await interact('seat:bedBig');
  const yaw = await ev(() => window.__aurora.game.cam.yaw);
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(800, 360, { steps: 5 });
  await page.mouse.up();
  await advance(0.1);
  assert.notEqual(await ev(() => window.__aurora.game.cam.yaw), yaw);
  await ev(() => { const g = window.__aurora.game; g.cam.yaw = Math.PI * 0.75; g.cam.pitch = -0.55; });
  await shot('17-lie');
  await press('KeyX');
  await ev(() => window.__aurora.place({ x: 3.4, y: 1.5, z: -22.6, yaw: 0 }));
  await ev(() => { window.__aurora.game.player.yaw = Math.PI * 0.8; });
  await interact('seat:bathtub');
  await ev(() => { const g = window.__aurora.game; g.cam.yaw = 0.9 + Math.PI; g.cam.pitch = -0.45; });
  assert.equal(await ev(() => window.__aurora.view.girl.parts.towel.visible), true);
  await shot('18-bath');
  await press('KeyX');
  await advance(0.1);
  assert.equal(await ev(() => window.__aurora.view.girl.parts.towel.visible), false);
});

await scenario('客厅沙发看电视：暂停、换集、音量', async () => {
  await ev(() => window.__aurora.place({ x: -1.8, y: 1.5, z: -10.2, yaw: -Math.PI / 2 }));
  await interact('seat:sofa');
  await ev(() => { const g = window.__aurora.game; g.cam.view = 'first'; g.cam.pitch = 0.05; });
  const tv = () => ev(() => ({ ...window.__aurora.game.tv.cabin }));
  await press('KeyP');
  assert.equal((await tv()).playing, false);
  await press('KeyP');
  await press('KeyK');
  assert.equal((await tv()).episode, 1);
  await press('BracketRight');
  assert.ok((await tv()).volume > 0.7);
  await shot('19-tv');
  await press('KeyX');
  await ev(() => { window.__aurora.game.cam.view = 'auto'; });
});

await scenario('娱乐室：滚球、21 点、电子游戏；阁楼玩具；摸猫', async () => {
  await ev(() => window.__aurora.place({ x: -10.4, y: 1.5, z: -17.4, yaw: -Math.PI / 2 }));
  await interact('bowling');
  await press('KeyT');
  await advance(0.8);
  await shot('20-bowling');
  await advance(2);
  assert.ok(await ev(() => window.__aurora.game.bowling.score) > 0);
  await press('KeyX');
  await ev(() => window.__aurora.place({ x: -12, y: 1.5, z: -20.4, yaw: Math.PI }));
  await interact('cards');
  await page.click('[data-act="stand"]');
  await shot('21-cards');
  await press('KeyX');
  await ev(() => window.__aurora.place({ x: -9, y: 1.5, z: -24, yaw: Math.PI }));
  await interact('arcade');
  await page.waitForTimeout(1500);
  await shot('22-arcade');
  await press('KeyX');
  await ev(() => window.__aurora.travel('living'));
  await walk([[-1.4, -13], [-5, -13], [-9, -13], [-12, -9.9]]);
  assert.ok((await state()).y > 5, '上到阁楼');
  await interact('toy:treat');
  await ev(() => { window.__aurora.game.cam.view = 'auto'; });
  await shot('23-attic');
  await ev(() => { const g = window.__aurora.game; g.carry = null; Object.assign(g.cat, { x: -1, y: 1.5, z: -8.4, state: 'sit', t: 99, path: [] }); window.__aurora.place({ x: 0, y: 1.5, z: -8.4, yaw: -Math.PI / 2 }); });
  await interact('cat');
  await ev(() => { const g = window.__aurora.game; g.cam.yaw = Math.PI; g.cam.pitch = -0.3; });
  await shot('24-pet-cat');
});

await scenario('暗门 → 玻璃通道（感应灯）→ 玻璃门 → 餐椅用餐 → 浴缸', async () => {
  await advance(3);
  await ev(() => window.__aurora.travel('play'));
  await goTo(-16.5, -24);
  await interact('door:secret');
  assert.equal(await ev(() => window.__aurora.game.lights.tunnelD), false);
  await walk([[-19, -24], [-23, -24], [-23, -20], [-23, 0], [-23, 22]]);
  await ev(() => { window.__aurora.game.cam.view = 'auto'; });
  await shot('25-tunnel');
  await goTo(-23, 54.5);
  assert.equal(await ev(() => window.__aurora.game.lights.tunnelD), true);
  await interact('door:glass');
  await ev(() => { window.__aurora.game.tables.glass = [{ kind: 'food', id: 'risotto' }]; window.__aurora.game.survival.hunger = 2; });
  await walk([[-23, 59], [-21.5, 62.5], [-18, 62.5], [-15.8, 59]]);
  await interact('seat:glassChairA');
  await ev(() => { const g = window.__aurora.game; g.cam.view = 'auto'; g.cam.pitch = -0.4; g.cam.yaw = 0.5; });
  await shot('26-glass-dining');
  await press('KeyT');
  await advance(4);
  assert.equal((await state()).hunger, 1);
  await press('KeyX');
  await walk([[-18, 62.5], [-22, 62.5], [-25.8, 66], [-25.8, 70], [-21, 72.5], [-16, 72.7], [-14, 75]]);
  await interact('seat:glassTub');
  await ev(() => { const g = window.__aurora.game; g.cam.view = 'first'; g.cam.yaw = 0.7; g.cam.pitch = 0; });
  await shot('27-glass-tub');
  await press('KeyX');
  await canvasFills();
});

await scenario('取书坐读；玻璃客厅大电视', async () => {
  await ev(() => window.__aurora.place({ x: -31.8, y: -18.5, z: 70.4, yaw: -Math.PI / 2 }));
  await interact('glassShelf');
  await page.click('[data-book="stars"]');
  await ev(() => window.__aurora.place({ x: -22.9, y: -18.5, z: 72.6, yaw: 0.5 }));
  await interact('seat:stool');
  await press('KeyT');
  await press('KeyT');
  assert.equal(await ev(() => window.__aurora.game.carry.page), 1);
  await shot('28-reading');
  await press('KeyX');
  await ev(() => { window.__aurora.game.carry = null; window.__aurora.place({ x: -27, y: -18.5, z: 65.4, yaw: Math.PI }); });
  await interact('seat:glassSofa');
  await ev(() => { const g = window.__aurora.game; g.cam.view = 'first'; g.cam.yaw = Math.PI; g.cam.pitch = 0.05; });
  await shot('29-glass-tv');
  await press('KeyX');
  await ev(() => { window.__aurora.game.cam.view = 'auto'; });
});

await scenario('暗板 → 梯子 → 潜艇出舱 → 驾驶座与探照灯 → 返航离艇 → 原路返回', async () => {
  await ev(() => window.__aurora.travel('suite'));
  await goTo(-32.8, 59.6);
  await interact('hatch');
  await interact('hatch');
  await advance(3);
  await walk([[-33.8, 58.4], [-24, 58.6], [-24, 65]]);
  await ev(() => { window.__aurora.game.cam.view = 'auto'; });
  await shot('30-bay');
  await interact('board');
  await hold('KeyQ', 3);
  await ev(() => { window.__aurora.game.sub.yaw = 0; window.__aurora.game.cam.yaw = 0; });
  await hold('KeyW', 6);
  assert.ok(await ev(() => window.__aurora.game.sub.z) > 77, '驶出舱外');
  await hold('KeyE', 3);
  await press('KeyL');
  await shot('31-sub-outside');
  await press('KeyV');
  await shot('33-cockpit');
  await press('KeyV');
  await hold('KeyQ', 14);
  await page.keyboard.down('KeyW');
  await ev(() => {
    const a = window.__aurora, s = a.game.sub;
    for (let i = 0; i < 2000; i++) {
      const dx = -29 - s.x, dz = 65.3 - s.z, d = Math.hypot(dx, dz);
      if (d < 0.6) break;
      s.yaw = Math.atan2(dx, dz);
      s.speed = Math.min(s.speed, d);
      a.advance(1 / 60);
    }
    s.speed = 0;
  });
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyE');
  await ev(() => { const a = window.__aurora; for (let i = 0; i < 600 && a.game.sub.y < -26.3; i++) a.advance(1 / 60); });
  await page.keyboard.up('KeyE');
  assert.equal(await ev(() => window.__aurora.game.subDocked()), true, '返航靠泊');
  await press('KeyT');
  assert.equal((await state()).mode, 'walk');
  await walk([[-24, 58.6], [-32.8, 58.8]]);
  await interact('ladderUp');
  await advance(3);
  assert.equal((await state()).y, -18.5);
});

await scenario('从海里看套间：墙面磨砂，轮廓可辨', async () => {
  await ev(() => { window.__aurora.place({ x: -6, y: -15, z: 94, yaw: -2.5, mode: 'swim' }); window.__aurora.game.cam.pitch = -0.05; window.__aurora.game.cam.view = 'first'; });
  await shot('32-suite-from-sea');
  await ev(() => { window.__aurora.game.cam.view = 'auto'; });
});

await scenario('水下返航箭头：多方向指向泊位，出屏贴边', async () => {
  const dirs = [];
  for (const [x, z, yaw] of [[10, 65, 0], [10, 65, Math.PI], [-29, 105, 1.5], [-60, 65, -1.5]]) {
    await ev(([x, z, yaw]) => window.__aurora.place({ x, y: -12, z, yaw, mode: 'swim' }), [x, z, yaw]);
    await advance(0.5);
    dirs.push(await ev(() => { const a = document.getElementById('navArrow'); const r = a.getBoundingClientRect(); return { show: a.style.display, off: a.dataset.off, x: r.x + r.width / 2, y: r.y + r.height / 2 }; }));
  }
  for (const d of dirs) {
    assert.equal(d.show, 'block');
    assert.ok(d.x > 0 && d.x < 1280 && d.y > 0 && d.y < 720, JSON.stringify(d));
  }
  assert.ok(dirs.some((d) => d.off === 'true'));
  await shot('34-arrow');
});

await scenario('撞鲸进入内部 → 游近心脏与各观察点 → 嘴边 T 退出', async () => {
  await ev(() => { window.__aurora.travelToWhale(); window.__aurora.game.cooldown.fish = 1e9; window.__aurora.game.cam.view = 'auto'; });
  await shot('35-whale');
  await page.keyboard.down('KeyW');
  await ev(() => {
    const a = window.__aurora, g = a.game;
    for (let i = 0; i < 400 && g.space === 'world'; i++) {
      const w = g.ocean.whale, p = g.player;
      g.cam.yaw = Math.atan2(w.x - p.x, w.z - p.z);
      p.y = w.y - 0.8;
      a.advance(0.05);
    }
  });
  await page.keyboard.up('KeyW');
  assert.equal((await state()).space, 'whale');
  await canvasFills();
  await shot('36-inside-fore');
  const swim = async (to) => {
    await page.keyboard.down('KeyW');
    const d = await ev((to) => {
      const a = window.__aurora, g = a.game, p = g.player;
      let d = 99;
      for (let i = 0; i < 400; i++) {
        const dx = to.x - p.x, dy = to.y - (p.y + 1.05), dz = to.z - p.z;
        d = Math.hypot(dx, dy, dz);
        if (d < 0.6 || g.space !== 'whale') break;
        g.cam.yaw = Math.atan2(dx, dz);
        g.cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        a.advance(0.03);
      }
      return d;
    }, to);
    await page.keyboard.up('KeyW');
    assert.ok(d < 1, `游不到 ${JSON.stringify(to)} 还差 ${d}`);
  };
  const names = { fore: 'fore', main: 'main', side: 'side', heart: 'heart', lungs: 'lungs', gut: 'gut4' };
  let at = 'fore';
  for (const id of ['main', 'side', 'heart', 'lungs', 'gut']) {
    for (const c of route(at, names[id])) await swim(chamber(c).c);
    await swim(OBSERVE[id]);
    at = names[id];
    const look = { side: [26, -2, -34], heart: [-24, 2, -31], lungs: [-18, 9, -56], gut: [20, -9, -85], main: [0, -5, -48] }[id];
    await ev((l) => { const g = window.__aurora.game, p = g.player; const dx = l[0] - p.x, dy = l[1] - (p.y + 1.05), dz = l[2] - p.z; g.cam.yaw = Math.atan2(dx, dz); g.cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, look);
    await shot(`37-inside-${id}`);
    if (id === 'heart') assert.ok(await ev(() => window.__aurora.audio.state.levels.heart) > 0.4, '近处心跳更响');
    if (id === 'gut') assert.ok(await ev(() => window.__aurora.audio.state.levels.heart) < 0.1, '远处心跳变弱');
    await press('KeyT');
    assert.equal((await state()).space, 'whale', '离嘴远时 T 不退出');
  }
  for (const c of route('gut4', 'mouth')) await swim(chamber(c).c);
  await swim(EXIT);
  await shot('38-inside-mouth');
  await press('KeyT');
  const s = await state();
  assert.equal(s.space, 'world');
  assert.equal(s.mode, 'swim');
  assert.ok(await ev(() => window.__aurora.game.cooldown.whale) > 5);
  await canvasFills();
});

await scenario('小鱼碰撞进入简短幻想空间后返回', async () => {
  await ev(() => {
    const a = window.__aurora, g = a.game;
    const f = g.ocean.creatures.find((c) => c.kind === 'blue');
    a.place({ x: f.x, y: f.y - 0.8, z: f.z, mode: 'swim' });
    g.cooldown.fish = 0;
    g.cooldown.whale = 1e9;
    a.advance(0.05);
  });
  assert.equal((await state()).space, 'fantasy');
  await shot('39-fantasy');
  await canvasFills();
  await advance(9);
  assert.equal((await state()).space, 'world');
});

await scenario('鲸鱼喷水：水花、玻璃水痕逐渐淡去', async () => {
  await ev(() => {
    const a = window.__aurora, g = a.game, w = g.ocean.whale;
    w.surfacing = 0; w.nextSpout = w.t + 0.1; w.angle = -Math.PI / 2;
    g.cooldown.fish = 1e9;
    a.place({ x: 20, y: 1, z: coastZ_(20), yaw: 0 });
    function coastZ_(x) { return 30 + 6 * Math.sin(x / 17) + 3 * Math.sin(x / 7 + 1) + 1.2 * Math.sin(x / 2.9) - 2; }
    for (let i = 0; i < 300 && !document.querySelector('#droplets i'); i++) a.advance(0.1);
  });
  assert.ok(await page.locator('#droplets i').count() > 20);
  await shot('40-spout-droplets');
  await page.waitForTimeout(7000);
  assert.equal(await page.locator('#droplets i').count(), 0);
});

await scenario('饥饿满格：倒计时 10 秒内不能动，结束扣一次血', async () => {
  await ev(() => {
    window.__aurora.travel('spawn');
    const s = window.__aurora.game.survival;
    s.lives = 10; s.hunger = 9; s.outdoor = 599.8; s.freeze = 0;
  });
  await advance(0.5);
  await shot('41-freeze');
  assert.ok((await page.textContent('#countdown')) > 0);
  const z = (await state()).z;
  await hold('KeyW', 5);
  assert.equal((await state()).z, z);
  await advance(6);
  const s = await state();
  assert.deepEqual([s.lives, s.hunger, s.freeze], [9, 0, 0]);
  await hold('KeyW', 0.5);
  assert.notEqual((await state()).z, z);
});

await scenario('以上操作全程没有临时编译着色器', async () => {
  const late = await ev(() => window.__aurora.view.renderer.info.programs.filter((p) => !window.__warm.has(p)).map((p) => `${p.type} ${p.name}`));
  assert.deepEqual(late, [], '这些程序没有预热到，首次出现时会卡一下');
});

await scenario('刷新页面恢复默认装扮与生命', async () => {
  await page.reload();
  await page.waitForFunction(() => window.__aurora);
  const d = await ev(() => [window.__aurora.game.survival.lives, window.__aurora.game.survival.hunger, window.__aurora.game.outfit.coat, window.__aurora.game.outfit.kimono, window.__aurora.view.girl.face.painted()]);
  assert.deepEqual(d, [10, 0, 'cocoa', 'sakura', 0]);
});

console.log(results.map((r) => r.join(' | ')).join('\n'));
const bad = results.filter((r) => r[0] === '失败').length;
console.log(`\n${results.length - bad}/${results.length} 通过`);
console.log('资源请求:', [...new Set(requests.map(([s, u]) => `${s} ${u.replace(base, './')}`))].join(', '));
console.log('控制台错误/警告:', errors.length ? errors.slice(0, 10) : '无');
await browser.close();
server?.close();
process.exit(bad || errors.length ? 1 : 0);
