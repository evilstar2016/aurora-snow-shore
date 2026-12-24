import test from 'node:test';
import assert from 'node:assert/strict';
import { createSurvival, stepSurvival, eatMeal, sharkHit, HUNGER_SECONDS } from '../../src/core/survival.js';
import { setup, run, goTo, enterHouse } from './helpers.js';

test('初始 10 格生命、0 格饥饿', () => {
  assert.deepEqual([setup().survival.lives, setup().survival.hunger], [10, 0]);
});

test('每 10 分钟 +1 饥饿，进屋停止累计并保留余量', () => {
  const g = setup();
  run(g, 1);
  g.survival.outdoor = HUNGER_SECONDS - 30;
  enterHouse(g);
  const kept = g.survival.outdoor;
  run(g, 120);
  assert.equal(g.survival.outdoor, kept);
  assert.equal(g.survival.hunger, 0);
  goTo(g, 0, 2);
  run(g, 40);
  assert.equal(g.survival.hunger, 1);
});

test('满 10 格暂停 10 秒，结束只扣一次血并归零，恢复操控', () => {
  const g = setup();
  g.survival.hunger = 9;
  g.survival.outdoor = HUNGER_SECONDS - 0.5;
  run(g, 1, ['KeyW']);
  assert.ok(g.survival.freeze > 0);
  const z = g.player.z;
  run(g, 8, ['KeyW']);
  assert.equal(g.player.z, z, '暂停期间不能移动');
  assert.equal(g.survival.lives, 10, '暂停结束前不扣血');
  assert.ok(g.survival.freeze > 0 && g.survival.freeze < 2, '倒计时在走');
  run(g, 3);
  assert.deepEqual([g.survival.lives, g.survival.hunger, g.survival.freeze], [9, 0, 0]);
  assert.ok(g.survival.outdoor < 2);
  run(g, 20);
  assert.equal(g.survival.lives, 9, '只扣一次');
  run(g, 0.5, ['KeyW']);
  assert.notEqual(g.player.z, z, '恢复操控');
});

test('暂停期间不能交互', () => {
  const g = setup();
  goTo(g, 0, -2.8);
  g.survival.freeze = 10;
  run(g, 0.1);
  assert.equal(g.prompt, null);
});

test('吃饭最低到 0；鲨鱼有无敌时间；生命最低 0', () => {
  const s = createSurvival();
  eatMeal(s);
  assert.equal(s.hunger, 0);
  assert.equal(sharkHit(s), true);
  assert.equal(sharkHit(s), false);
  assert.equal(s.lives, 9);
  s.lives = 0;
  stepSurvival(s, 4, false);
  sharkHit(s);
  assert.equal(s.lives, 0);
});

test('刷新（新建游戏）重置生命与装扮', () => {
  const a = setup();
  a.survival.lives = 3;
  a.outfit.coat = 'snow';
  const b = setup();
  assert.equal(b.survival.lives, 10);
  assert.equal(b.outfit.coat, 'cocoa');
});
