import { FLOOR } from './layout.js';
import { groundAt } from './collision.js';
import { rng } from './math.js';

// 猫沿房间/门洞节点行走，不穿墙。
const N = {
  living: [-1, -8], house: [3.9, -12.4], stairFoot: [-1.8, -13], stairTop: [-8.6, -13], attic: [-11.5, -10.8],
  lh: [2, -13], hall: [1, -15.5], hg: [-4, -15.6], guest: [-4, -19.5], hb: [3, -15.6], bath: [2.6, -19.5],
  hp: [-8, -15.5], play: [-10, -16], play2: [-10.4, -20],
  lm: [-8, -8], master: [-10.6, -8.2], ld: [6, -9.2], dining: [8, -9.4], dk: [9.7, -14], kitchen: [10, -19],
};
const E = [
  ['living', 'house'], ['living', 'stairFoot'], ['stairFoot', 'stairTop'], ['stairTop', 'attic'],
  ['living', 'lh'], ['stairFoot', 'lh'], ['lh', 'hall'], ['hall', 'hg'], ['hg', 'guest'], ['hall', 'hb'], ['hb', 'bath'],
  ['hall', 'hp'], ['hg', 'hp'], ['hp', 'play'], ['play', 'play2'], ['living', 'lm'], ['lm', 'master'],
  ['living', 'ld'], ['ld', 'dining'], ['dining', 'dk'], ['dk', 'kitchen'],
];

export function nearestNode(p) {
  const up = p.y > FLOOR + 2.2;
  let best = 'living', bd = Infinity;
  for (const [id, [x, z]] of Object.entries(N)) {
    const nodeUp = id === 'attic' || id === 'stairTop';
    if (nodeUp !== up) continue;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

export function catPath(from, to) {
  const prev = { [from]: null }, q = [from];
  while (q.length) {
    const cur = q.shift();
    for (const [a, b] of E) {
      const n = a === cur ? b : b === cur ? a : null;
      if (n && !(n in prev)) { prev[n] = cur; q.push(n); }
    }
  }
  const path = [];
  for (let c = to; c; c = prev[c]) path.unshift(c);
  return path;
}

export const createCat = () => ({
  x: 1, y: FLOOR, z: -9, yaw: 0, state: 'sit', t: 4, energy: 60, speed: 0, path: [], r: rng(5),
});

export function stepCat(cat, dt, ctx) {
  const { player, playerIndoors } = ctx;
  cat.t -= dt;
  cat.speed = 0;
  if (cat.state === 'petted') { if (cat.t <= 0) { cat.state = 'sit'; cat.t = 4; } return; }
  if (cat.state === 'sleep') {
    cat.energy += dt * 3;
    if (cat.energy >= 60) { cat.state = 'sit'; cat.t = 3; }
    return;
  }
  const dist = Math.hypot(player.x - cat.x, player.z - cat.z) + Math.abs(player.y - cat.y);
  if (cat.state === 'sit') {
    if (cat.t <= 0 && playerIndoors && dist > 2.4) cat.state = 'follow';
    return;
  }
  // follow / toHouse
  let goal = null;
  if (cat.state === 'toHouse') goal = { x: 4.8, y: FLOOR, z: -13, node: 'house' };
  else if (!playerIndoors || (dist < 1.6 && cat.state !== 'play')) { cat.state = 'sit'; cat.t = 3 + cat.r() * 4; return; }
  else goal = { x: player.x, y: player.y, z: player.z, node: nearestNode(player) };

  const here = nearestNode(cat);
  if (here !== goal.node && !cat.path.length) cat.path = catPath(here, goal.node);
  if (cat.path.length && cat.path[cat.path.length - 1] !== goal.node) cat.path = catPath(cat.path[0], goal.node);
  let tx = goal.x, tz = goal.z;
  if (cat.path.length) {
    [tx, tz] = N[cat.path[0]];
    if (Math.hypot(tx - cat.x, tz - cat.z) < 0.25) { cat.path.shift(); return; }
  }
  const d = Math.hypot(tx - cat.x, tz - cat.z);
  const run = dist > 5 && cat.state !== 'toHouse';
  cat.speed = run ? 3.8 : 1.5;
  if (d > 0.05) {
    const step = Math.min(d, cat.speed * dt);
    cat.x += ((tx - cat.x) / d) * step;
    cat.z += ((tz - cat.z) / d) * step;
    cat.yaw = Math.atan2(tx - cat.x, tz - cat.z);
  }
  const g = groundAt(cat.x, cat.z, cat.y);
  if (g > -Infinity) cat.y = g;
  cat.energy -= dt * (run ? 1.6 : 0.8);
  if (cat.state === 'toHouse' && Math.hypot(cat.x - 4.8, cat.z + 13) < 0.35) { cat.state = 'sleep'; cat.path = []; cat.yaw = -2.4; }
  else if (cat.energy <= 0 && cat.state !== 'toHouse') { cat.state = 'toHouse'; cat.path = []; }
}

export function petCat(cat) { cat.state = 'petted'; cat.t = 2.6; cat.speed = 0; cat.path = []; }
export function callCat(cat) { if (cat.state !== 'petted') { cat.state = 'follow'; cat.energy = Math.max(cat.energy, 25); cat.path = []; } }
