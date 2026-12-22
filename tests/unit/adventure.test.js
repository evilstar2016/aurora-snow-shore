import test from 'node:test';
import assert from 'node:assert/strict';
import { SHARDS, SNOWMEN, QUESTS, currentQuest, questTarget } from '../../src/core/adventure.js';
import { terrainHeight, coastZ } from '../../src/core/terrain.js';
import { blocked } from '../../src/core/collision.js';
import { CHAMBERS } from '../../src/core/whale-space.js';
import { navInfo } from '../../src/core/navigation.js';
import { placePlayer } from '../../src/core/travel.js';
import { setup, run, press, goTo, enterHouse } from './helpers.js';

test('碎片位置都能到达：不埋在地形、墙体或器官外', () => {
  const g = setup();
  assert.equal(new Set(SHARDS.map((s) => s.id)).size, SHARDS.length);
  for (const s of SHARDS) {
    if (s.space === 'whale') { assert.ok(CHAMBERS.some((c) => Math.hypot(c.c.x - s.x, c.c.y - s.y, c.c.z - s.z) < c.r - 1), s.id); continue; }
    if (!['tunnel', 'suite'].includes(s.id)) assert.ok(s.y > terrainHeight(s.x, s.z) + 0.3, `${s.id} 在地下`);
    assert.ok(!blocked(g.solids(), s.x, s.y - 0.9, s.z, 1, 0.1), `${s.id} 在墙里`);
  }
  for (const m of SNOWMEN) assert.ok(coastZ(m.x) - m.z > 4 && !blocked(g.solids(), m.x, m.y, m.z), `雪人 ${m.x},${m.z}`);
});

test('走近碎片会拾取且只算一次，集齐后开启极光祭', () => {
  const g = setup();
  goTo(g, SHARDS[0].x, SHARDS[0].z);
  assert.equal(g.shards.size, 1);
  run(g, 1);
  assert.equal(g.shards.size, 1);
  for (const s of SHARDS.slice(1, -1)) { placePlayer(g, { x: s.x, y: s.y - 1, z: s.z, mode: 'fly' }); run(g, 1 / 60); }
  assert.equal(g.shards.size, SHARDS.length - 1);
  assert.equal(g.festival, 0);
  g.enterWhale();
  Object.assign(g.player, { x: 18, y: -3, z: -34 });
  run(g, 1 / 60);
  assert.equal(g.shards.size, SHARDS.length);
  assert.ok(g.festival > 80);
  assert.ok(g.quests.has('shards'));
});

test('雪球打散雪人，雪人会重新堆起来；室内与飞行不能扔', () => {
  const g = setup(), m = g.snowmen[0];
  placePlayer(g, { x: m.x, y: terrainHeight(m.x, m.z + 6), z: m.z + 6, yaw: Math.PI });
  g.cam.pitch = 0;
  press(g, 'KeyF');
  assert.equal(g.snowballs.length, 1);
  press(g, 'KeyF');
  assert.equal(g.snowballs.length, 1, '有冷却');
  run(g, 1);
  assert.ok(m.down > 0);
  assert.equal(g.stats.snowmen, 1);
  run(g, 15);
  assert.equal(m.down, 0);
  press(g, 'KeyG');
  press(g, 'KeyF');
  assert.equal(g.snowballs.length, 0);
  const h = setup();
  enterHouse(h);
  press(h, 'KeyF');
  assert.equal(h.snowballs.length, 0);
});

test('任务链给出目标与导航，提前完成也算数', () => {
  const g = setup();
  assert.equal(currentQuest(g).id, 'warm');
  assert.equal(navInfo(g, 'quest').target.name, '任务');
  g.stats.fish = 1;
  run(g, 1 / 60);
  assert.ok(g.quests.has('fish'));
  enterHouse(g);
  goTo(g, 3.4, -6.4);
  assert.ok(g.quests.has('warm'));
  assert.equal(currentQuest(g).id, 'cat');
  assert.ok(questTarget(g));
  for (const q of QUESTS) g.quests.add(q.id);
  assert.equal(questTarget(g), null);
  assert.equal(navInfo(g, 'quest').target.name, '木屋');
});

test('跳跃缓冲：落地前按空格会在落地后起跳', () => {
  const g = setup();
  press(g, 'Space');
  const ground = terrainHeight(g.player.x, g.player.z);
  for (let i = 0; i < 120 && !(g.player.vy < 0 && g.player.y - ground < 0.3); i++) run(g, 1 / 60);
  assert.equal(g.player.grounded, false, '应仍在空中');
  press(g, 'Space');
  run(g, 0.12);
  assert.ok(g.player.vy > 0);
});
