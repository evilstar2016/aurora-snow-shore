import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, run, press, goTo, path, interact, enterHouse, DT } from './helpers.js';
import { SEATS, FLOOR, ATTIC_Y, SUITE, BAY, SUB_DOCK } from '../../src/core/layout.js';
import { coastZ } from '../../src/core/terrain.js';
import { travelTo } from '../../src/core/travel.js';
import { mixLevels } from '../../src/audio/mix.js';
import { inHouse, blocked, groundAt } from '../../src/core/collision.js';
import { emptyInput } from '../../src/core/game.js';

test('雪地走到门口，关门挡人，开门走进去', () => {
  const g = setup();
  run(g, 3, ['KeyW']);
  assert.ok(g.player.z > -4, '门关着进不去');
  goTo(g, 0, -2.8);
  interact(g, 'door:front');
  goTo(g, 0, -7);
  assert.ok(inHouse(g.player.x, g.player.y, g.player.z));
});

test('自动镜头：W 看背影，S 看正面', () => {
  const g = setup();
  run(g, 1, ['KeyW']);
  assert.ok(Math.cos(g.player.yaw - g.cam.yaw) > 0.99);
  run(g, 1.5, ['ArrowDown']);
  assert.ok(Math.cos(g.player.yaw - g.cam.yaw) < -0.99);
});

test('室内各房间走得通', () => {
  const g = setup();
  enterHouse(g);
  path(g, [[0, -8], [2, -13], [2, -15.5], [3, -16], [3, -19], [2, -22]]);          // 卫生间
  path(g, [[3, -19], [3, -16], [-4, -15.5], [-4, -19], [-3, -22]]);                  // 客房
  path(g, [[-4, -19], [-4, -15.5], [-9, -15.5], [-10, -18], [-10, -23]]);            // 娱乐室
  path(g, [[-10, -18], [-9, -15.5], [2, -15.5], [2, -12], [0, -8], [-6, -8], [-9.5, -8]]); // 主卧
  path(g, [[-6, -8], [0, -8], [5, -9.2], [8, -9.2], [8.2, -12], [9.7, -13], [9.7, -19]]);  // 餐厅与厨房
});

test('楼梯上阁楼再下来', () => {
  const g = setup();
  enterHouse(g);
  path(g, [[0, -9], [-1.4, -13], [-5, -13], [-9, -13], [-11, -11]]);
  assert.equal(g.player.y, ATTIC_Y);
  path(g, [[-9, -13], [-5, -13], [-1.4, -13]]);
  assert.equal(g.player.y, FLOOR);
});

test('每个座位都能进入、转头并用 X 退出到不卡住的位置', () => {
  for (const [id, s] of Object.entries(SEATS)) {
    const g = setup();
    g.doors.front = true;
    g.takeSeat(id);
    const input = emptyInput();
    const yaw = g.cam.yaw;
    input.look.dx = 60;
    g.update(DT, input);
    assert.notEqual(g.cam.yaw, yaw, `${id} 可转头`);
    run(g, 0.5, ['KeyW']);
    assert.equal(g.player.x, s.x, `${id} 坐着时不移动`);
    press(g, 'KeyX');
    assert.equal(g.pose, null);
    const p = g.player;
    assert.ok(!blocked(g.solids(), p.x, p.y, p.z), `${id} 退出点被卡住`);
    assert.ok(Number.isFinite(groundAt(p.x, p.z, p.y)), `${id} 退出点有地面`);
    const x = p.x, z = p.z;
    for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) run(g, 0.3, [k]);
    assert.ok(Math.hypot(p.x - x, p.z - z) > 0.05 || p.x !== x, `${id} 退出后可移动`);
  }
});

test('下水自动游泳，回浅水恢复步行', () => {
  const g = setup();
  goTo(g, 8, coastZ(8) + 8, { timeout: 40 });
  assert.equal(g.player.mode, 'swim');
  assert.ok(g.events.some((e) => e.type === 'splash'));
  run(g, 2, ['KeyQ']);
  assert.ok(g.player.y < -2);
  run(g, 4, ['KeyE']);
  goTo(g, 8, coastZ(8) - 4);
  assert.equal(g.player.mode, 'walk');
});

test('G 起飞、减速下降、接地步行；落海转游泳', () => {
  const g = setup();
  press(g, 'KeyG');
  run(g, 3);
  assert.equal(g.player.mode, 'fly');
  assert.ok(g.player.y > FLOOR + 2.5);
  press(g, 'KeyG');
  let maxStep = 0, last = g.player.y;
  for (let i = 0; i < 600 && g.player.mode === 'fly'; i++) {
    run(g, DT);
    maxStep = Math.max(maxStep, Math.abs(g.player.y - last));
    last = g.player.y;
  }
  assert.equal(g.player.mode, 'walk');
  assert.equal(g.player.y, FLOOR);
  assert.ok(maxStep < 0.1, `下降不应突变 ${maxStep}`);
  press(g, 'KeyG');
  run(g, 2);
  goTo(g, 10, coastZ(10) + 15);
  press(g, 'KeyG');
  run(g, 8);
  assert.equal(g.player.mode, 'swim');
});

test('室内不能起飞', () => {
  const g = setup();
  enterHouse(g);
  press(g, 'KeyG');
  assert.equal(g.player.mode, 'walk');
});

test('钓鱼 → 做饭 → 端到桌上 → 坐着吃', () => {
  const g = setup();
  goTo(g, 22, coastZ(22) - 2);
  for (let i = 0; i < 12 && g.inventory.fish === 0; i++) {
    interact(g, 'fishing');
    for (let t = 0; t < 10 && g.pose?.state !== 'bite'; t += 0.1) run(g, 0.1);
    press(g, 'KeyT');
  }
  assert.ok(g.inventory.fish > 0);
  const fish = g.inventory.fish;
  g.survival.hunger = 3;
  path(g, [[12, 18], [0, 6]]);
  enterHouse(g);
  path(g, [[5, -9.2], [8, -9.2], [8.2, -12], [9.7, -13], [9.5, -23.8]]);
  interact(g, 'stove');
  assert.equal(g.panel.type, 'kitchen');
  assert.ok(g.cook('grilledFish'));
  assert.equal(g.inventory.fish, fish - 1);
  run(g, 6);
  interact(g, 'stove');
  assert.equal(g.carry.id, 'grilledFish');
  path(g, [[9.7, -15], [9.7, -13], [8.2, -11], [8.4, -8.6]]);
  interact(g, 'table:cabin');
  assert.equal(g.carry, null);
  goTo(g, 9, -7.6);
  interact(g, 'seat:chairA');
  press(g, 'KeyT');
  run(g, 4);
  assert.equal(g.survival.hunger, 2);
  assert.equal(g.tables.cabin.length, 0);
  press(g, 'KeyX');
  assert.equal(g.pose, null);
});

test('没有鱼时做不了鱼菜', () => {
  const g = setup();
  assert.equal(g.cook('fishSoup'), false);
});

test('娱乐室暗门 → 玻璃通道 → 密室 → 餐桌与浴缸', () => {
  const g = setup();
  enterHouse(g);
  path(g, [[2, -13], [2, -15.5], [-9, -15.5], [-10, -19], [-16.5, -24]]);
  interact(g, 'door:secret');
  path(g, [[-19, -24], [-23, -24], [-23, -20], [-23, 0], [-23, 30], [-23, 54.5]]);
  assert.ok(Math.abs(g.player.y - SUITE.y) < 0.6, `y=${g.player.y}`);
  assert.equal(g.player.mode, 'walk');
  interact(g, 'door:glass');
  path(g, [[-23, 59], [-21.5, 62.5], [-18, 62.5], [-15.8, 59]]);
  interact(g, 'seat:glassChairA');
  press(g, 'KeyX');
  path(g, [[-18, 62.5], [-22, 62.5], [-25.8, 66], [-25.8, 70], [-21, 72.5], [-16, 72.7], [-14, 75]]);
  interact(g, 'seat:glassTub');
  assert.equal(g.pose.kind, 'bath');
  press(g, 'KeyX');
  assert.equal(g.pose, null);
});

test('通道顶端小门可以出到户外', () => {
  const g = setup();
  enterHouse(g);
  path(g, [[2, -13], [2, -15.5], [-9, -15.5], [-10, -19], [-16.5, -24]]);
  interact(g, 'door:secret');
  path(g, [[-19, -24], [-23, -24]]);
  interact(g, 'door:flap');
  goTo(g, -23, -29);
  assert.equal(g.player.y, FLOOR);
});

test('地面行走不受地下通道影响', () => {
  const g = setup();
  path(g, [[-15, 6], [-30, 6], [-23, 12]]);
  assert.ok(g.player.y > 1);
});

test('暗板 → 梯子 → 潜艇出舱 → 返航 → 离艇 → 原路返回', () => {
  const g = setup();
  Object.assign(g.player, { x: -30, y: SUITE.y, z: 60 });
  goTo(g, -32.8, 59.6);
  interact(g, 'hatch');
  assert.equal(g.doors.hatch, true);
  interact(g, 'hatch');
  run(g, 3);
  assert.equal(g.player.y, BAY.y);
  path(g, [[-33.8, 58.4], [-24, 58.6], [-24, 65]]);
  interact(g, 'board');
  assert.equal(g.pose.kind, 'drive');
  run(g, 3, ['KeyQ']);
  assert.ok(g.sub.y < BAY.y - 1.6, `下潜出舱 y=${g.sub.y}`);
  g.sub.yaw = 0;
  run(g, 6, ['KeyW']);
  assert.ok(g.sub.z > 77, `驶出 z=${g.sub.z}`);
  run(g, 3, ['KeyE']);
  press(g, 'KeyT');
  assert.equal(g.pose.kind, 'drive', '未靠泊不能离艇');
  press(g, 'KeyL');
  assert.equal(g.sub.light, true);
  press(g, 'KeyV');
  assert.equal(g.sub.view, 'cockpit');
  // 返航：降到舱底以下，对准月池，上浮
  run(g, 14, ['KeyQ']);
  for (let i = 0; i < 4000; i++) {
    const dx = SUB_DOCK.x - g.sub.x, dz = SUB_DOCK.z - g.sub.z;
    if (Math.hypot(dx, dz) < 0.6) break;
    g.sub.yaw = Math.atan2(dx, dz);
    g.sub.speed = Math.min(g.sub.speed, Math.hypot(dx, dz));
    run(g, DT, ['KeyW']);
  }
  g.sub.speed = 0;
  for (let i = 0; i < 600 && g.sub.y < SUB_DOCK.y - 0.1; i++) run(g, DT, ['KeyE']);
  assert.ok(g.subDocked(), JSON.stringify(g.sub));
  press(g, 'KeyT');
  assert.equal(g.pose, null);
  assert.equal(g.player.mode, 'walk');
  path(g, [[-24, 58.6], [-32.8, 58.8]]);
  interact(g, 'ladderUp');
  run(g, 3);
  assert.equal(g.player.y, SUITE.y);
});

test('猫跟随、累了回猫屋睡觉、可以摸', () => {
  const g = setup();
  enterHouse(g);
  path(g, [[2, -13], [2, -15.5], [-9, -15.5], [-10, -19]]);
  run(g, 14);
  assert.ok(Math.hypot(g.cat.x - g.player.x, g.cat.z - g.player.z) < 3.5, `猫在 ${g.cat.x},${g.cat.z}`);
  goTo(g, g.cat.x + 0.7, g.cat.z, { tol: 0.5 });
  interact(g, 'cat');
  assert.equal(g.cat.state, 'petted');
  assert.ok(g.events.some((e) => e.type === 'purr'));
  run(g, 3);
  g.cat.energy = 0;
  path(g, [[-9, -15.5], [2, -15.5], [2, -12], [0, -7]]);
  run(g, 25);
  assert.equal(g.cat.state, 'sleep');
});

test('地下通道穿过海岸线时不会出现钓鱼提示', () => {
  const g = setup();
  for (let z = 20; z <= 40; z += 1) {
    Object.assign(g.player, { x: -23, y: -9, z });
    run(g, DT);
    assert.notEqual(g.prompt?.id, 'fishing', `z=${z}`);
  }
});

test('驾驶中用快速前往离开，潜艇回到泊位', () => {
  const g = setup();
  g.boardSub();
  Object.assign(g.sub, { x: 20, y: -15, z: 100 });
  travelTo(g, 'bay');
  assert.ok(g.subDocked());
  run(g, DT);
  assert.equal(g.prompt?.id, 'board');
});

test('关门减弱外声；壁炉随距离变化；隔墙听不到电视', () => {
  const g = setup();
  const outside = mixLevels(g);
  Object.assign(g.player, { x: 3, y: FLOOR, z: -6.2 });
  g.doors.front = true;
  const open = mixLevels(g);
  g.doors.front = false;
  const closed = mixLevels(g);
  assert.ok(closed.wind < open.wind && open.wind < outside.wind);
  assert.ok(closed.cutoff < 600);
  Object.assign(g.player, { x: -3, z: -10 });
  assert.ok(mixLevels(g).fire < closed.fire);
  assert.ok(mixLevels(g).tv.cabin > 0);
  Object.assign(g.player, { x: -11, z: -10 });
  assert.equal(mixLevels(g).tv.cabin, 0);
});
