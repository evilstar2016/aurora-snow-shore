import assert from 'node:assert/strict';
import { createGame, emptyInput } from '../../src/core/game.js';

export const DT = 1 / 60;

export function setup() {
  const game = createGame({ seed: 3 });
  // 动物触发单独测试，路线测试里先关掉
  game.cooldown.fish = 1e9;
  game.cooldown.whale = 1e9;
  game.ocean.creatures = game.ocean.creatures.filter((c) => c.kind !== 'shark');
  return game;
}

export function run(game, seconds, held = []) {
  const input = emptyInput();
  input.held = new Set(held);
  for (let i = 0; i < Math.round(seconds / DT); i++) game.update(DT, input);
}

export function press(game, code) {
  const input = emptyInput();
  input.pressed.add(code);
  game.update(DT, input);
}

/** 面朝目标按住 W 走过去（背后视角下角色朝向 = 镜头朝向）。 */
export function goTo(game, x, z, { tol = 0.35, timeout = 60, held = [] } = {}) {
  game.cam.view = 'back';
  const input = emptyInput();
  input.held = new Set(['KeyW', ...held]);
  const p = game.player;
  for (let t = 0; t < timeout; t += DT) {
    if (Math.hypot(p.x - x, p.z - z) < tol || game.space !== 'world') return;
    game.cam.yaw = Math.atan2(x - p.x, z - p.z);
    game.update(DT, input);
  }
  assert.fail(`走不到 (${x}, ${z})，停在 (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}) ${p.mode}`);
}

export const path = (game, points, opts) => points.forEach(([x, z]) => goTo(game, x, z, opts));

export function interact(game, id) {
  run(game, DT);
  assert.equal(game.prompt?.id, id, `期望交互 ${id}，实际 ${game.prompt?.id} @ ${game.player.x.toFixed(2)},${game.player.z.toFixed(2)}`);
  press(game, 'KeyT');
}

export function enterHouse(game) {
  goTo(game, 0, -2.8);
  interact(game, 'door:front');
  goTo(game, 0, -6);
}
