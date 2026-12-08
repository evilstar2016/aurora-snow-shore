import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, run, press, DT } from './helpers.js';
import * as W from '../../src/core/whale-space.js';
import { navPoints, navInfo, toMap, edgeArrow, bearing } from '../../src/core/navigation.js';
import { SUB_DOCK, POI } from '../../src/core/layout.js';
import { fishingSpot, coastZ } from '../../src/core/terrain.js';
import { createCards, hit, stand, handValue, createBowling, rollBall, stepBowling } from '../../src/core/games.js';
import { pickInteraction } from '../../src/core/interaction.js';

function swimTo(p, target) {
  for (let i = 0; i < 3000; i++) {
    const dx = target.x - p.x, dy = target.y - p.y, dz = target.z - p.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.4) return true;
    const k = Math.min(d, 0.1) / d;
    p.x += dx * k; p.y += dy * k; p.z += dz * k;
    W.constrainWhale(p);
  }
  return false;
}

test('鲸鱼内部：每个观察点从出生点可达，并能回到嘴边出口', () => {
  const start = { fore: 'fore', main: 'main', side: 'side', heart: 'heart', lungs: 'lungs', gut: 'gut4' };
  for (const [id, obs] of Object.entries(W.OBSERVE)) {
    const p = { ...W.SPAWN };
    assert.ok(W.insideWhale(p));
    for (const c of W.route('fore', start[id])) assert.ok(swimTo(p, W.chamber(c).c), `${id}: 去 ${c}`);
    assert.ok(swimTo(p, obs), `${id} 观察点不可达`);
    for (const c of W.route(start[id], 'mouth')) assert.ok(swimTo(p, W.chamber(c).c), `${id}: 回程 ${c}`);
    assert.ok(swimTo(p, W.EXIT), `${id}: 出口不可达`);
  }
});

test('碰到鲸鱼进入内部；只有在嘴边按 T 才离开，并有冷却', () => {
  const g = setup();
  g.cooldown.whale = 0;
  const w = g.ocean.whale;
  Object.assign(g.player, { x: w.x, y: w.y - 0.8, z: w.z, mode: 'swim' });
  run(g, DT);
  assert.equal(g.space, 'whale');
  press(g, 'KeyT');
  assert.equal(g.space, 'whale', '出生点按 T 不应离开');
  run(g, 1, ['KeyS']);
  assert.equal(g.space, 'whale');
  g.cam.yaw = 0; g.cam.pitch = 0;
  run(g, 4, ['KeyW']);
  assert.ok(g.prompt, '到嘴边出现提示');
  press(g, 'KeyT');
  assert.equal(g.space, 'world');
  assert.equal(g.player.mode, 'swim');
  assert.ok(g.player.z > coastZ(g.player.x) + 5 && g.player.y < -1);
  assert.ok(g.cooldown.whale > 5);
  run(g, 1);
  assert.equal(g.space, 'world');
});

test('撞到小鱼进入简短幻想空间后返回原处', () => {
  const g = setup();
  g.cooldown.fish = 0;
  const f = g.ocean.creatures.find((c) => c.kind === 'silver');
  Object.assign(g.player, { x: f.x, y: f.y - 0.8, z: f.z, mode: 'swim' });
  run(g, DT);
  assert.equal(g.space, 'fantasy');
  const from = { ...g.fantasy.from };
  run(g, 8.1);
  assert.equal(g.space, 'world');
  assert.ok(Math.hypot(g.player.x - from.x, g.player.z - from.z) < 1);
});

test('鲨鱼追上扣一次血，上岸结束追逐', () => {
  const g = setup();
  g.ocean.creatures = [{ kind: 'shark', x: 0, y: -4, z: 80, target: { x: 0, y: -4, z: 90 }, yaw: 0, speed: 2.4, size: 1, retreat: 0, chasing: false, school: 0 }];
  Object.assign(g.player, { x: 0, y: -4, z: 70, mode: 'swim' });
  run(g, 4);
  assert.equal(g.survival.lives, 9);
  g.ocean.creatures[0].retreat = 0;
  Object.assign(g.ocean.creatures[0], { x: 0, y: -4, z: 78 });
  Object.assign(g.player, { x: 0, y: 1.5, z: 0, mode: 'walk' });
  run(g, 1);
  assert.equal(g.ocean.creatures[0].chasing, false);
});

test('导航、小地图和潜艇共用世界坐标', () => {
  const g = setup();
  const pts = navPoints(g);
  assert.deepEqual([pts.dock.x, pts.dock.z], [SUB_DOCK.x, SUB_DOCK.z]);
  assert.deepEqual(pts.house, POI.house);
  assert.deepEqual(pts.fishing, fishingSpot());
  g.sub.x = 12; g.sub.z = 90;
  assert.equal(navPoints(g).sub.x, 12);
  Object.assign(g.player, { x: 12, z: 100 });
  const n = navInfo(g, 'sub');
  assert.equal(Math.round(n.distance), 10);
  assert.equal(Math.round(n.bearing), 0, '正北');
  assert.equal(Math.round(bearing({ x: 0, z: 0 }, { x: 5, z: 0 })), 90, '东');
  assert.ok(toMap(0, 0, 100, 100).v < toMap(0, 50, 100, 100).v, '北朝上');
  const a = edgeArrow(3, 0.2, false);
  assert.ok(a.off && a.x === 0.88);
  assert.ok(edgeArrow(0.2, 0.1, true).off);
  assert.equal(edgeArrow(0.2, 0.1, false).off, false);
});

test('T 键仲裁一次只选一个目标', () => {
  const g = setup();
  const list = [
    { id: 'a', pos: { x: 0, y: g.player.y, z: g.player.z - 1 }, r: 2, label: () => 'a' },
    { id: 'b', pos: { x: 0, y: g.player.y, z: g.player.z - 1.5 }, r: 2, label: () => 'b' },
  ];
  assert.equal(pickInteraction(list, g).it.id, 'a');
});

test('卧室灯分别控制', () => {
  const g = setup();
  g.interactables.find((i) => i.id === 'switch:master').act(g);
  assert.equal(g.lights.master, false);
  assert.equal(g.lights.guest, true);
});

test('21 点与滚球可玩', () => {
  const c = createCards(() => 0.42);
  hit(c); stand(c);
  assert.ok(c.over && c.result);
  assert.equal(handValue([{ v: 1 }, { v: 13 }]), 21);
  const b = createBowling();
  rollBall(b);
  let score = null;
  for (let i = 0; i < 600 && score === null; i++) score = stepBowling(b, DT);
  assert.ok(score >= 4, `击倒 ${score}`);
});
