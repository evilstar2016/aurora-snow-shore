import { rng, dist3d } from './math.js';
import { SUITE, BAY, BOUNDS } from './layout.js';
import { terrainHeight, coastZ } from './terrain.js';

export const WHALE_HALF = 13;
export const WHALE_RADIUS = 3.6;

const KINDS = {
  shark: { n: 3, size: 1.2, speed: 2.4, depth: [-14, -3] },
  clown: { n: 12, size: 0.35, speed: 0.8, depth: [-12, -5] },
  silver: { n: 22, size: 0.4, speed: 1.9, depth: [-16, -2.5] },
  blue: { n: 18, size: 0.5, speed: 1.6, depth: [-24, -6] },
  edible: { n: 10, size: 0.65, speed: 1.2, depth: [-20, -3] },
  toxic: { n: 7, size: 0.5, speed: 0.7, depth: [-22, -4] },
  jelly: { n: 16, size: 0.6, speed: 0.35, depth: [-22, -4] },
  crab: { n: 16, size: 0.4, speed: 0.5, depth: null },
};
export const FISH_KINDS = ['clown', 'silver', 'blue', 'edible', 'toxic'];
export const CORAL_CENTERS = [[-48, 62], [8, 58], [30, 76], [-6, 92], [-54, 90]];

const nearBuildings = (x, y, z) =>
  x > Math.min(SUITE.x0, BAY.x0) - 4 && x < SUITE.x1 + 4 && z > 52 && z < SUITE.z1 + 4 && y > BAY.y - 4 && y < SUITE.y + SUITE.h + 3;

function randomWater(r, kind, school) {
  const k = KINDS[kind];
  for (let i = 0; i < 40; i++) {
    let x, z;
    if (kind === 'clown') {
      const c = CORAL_CENTERS[school % CORAL_CENTERS.length];
      x = c[0] + (r() - 0.5) * 9; z = c[1] + (r() - 0.5) * 9;
    } else {
      x = -75 + r() * 150; z = coastZ(0) + 8 + r() * 105;
    }
    const floor = terrainHeight(x, z);
    if (z < coastZ(x) + 6) continue;
    let y = k.depth ? k.depth[0] + r() * (k.depth[1] - k.depth[0]) : floor + 0.2;
    y = Math.max(y, floor + (kind === 'crab' ? 0.2 : 1));
    if (y > -1.2 || nearBuildings(x, y, z)) continue;
    return { x, y, z };
  }
  return { x: 30, y: -8, z: 80 };
}

export function createOcean(seed = 11) {
  const r = rng(seed);
  const creatures = [];
  for (const [kind, k] of Object.entries(KINDS)) {
    for (let i = 0; i < k.n; i++) {
      const school = i % 5;
      const p = randomWater(r, kind, school);
      creatures.push({
        kind, school, ...p, target: randomWater(r, kind, school), yaw: r() * 6.28, pitch: 0,
        size: k.size * (0.75 + r() * 0.6), speed: k.speed * (0.75 + r() * 0.55), retreat: 0, chasing: false,
      });
    }
  }
  const whale = { x: 34, y: -22, z: 96, yaw: 0, pitch: 0, t: 0, angle: 0, nextSpout: 40, surfacing: 0, spouted: false };
  placeWhale(whale);
  return { r, creatures, whale };
}

function placeWhale(w) {
  const x = 6 + Math.cos(w.angle) * 40, z = 98 + Math.sin(w.angle) * 26;
  w.yaw = Math.atan2(x - w.x, z - w.z);
  w.x = x; w.z = z;
}

function stepWhale(o, dt, events) {
  const w = o.whale;
  w.t += dt;
  w.angle += dt * 0.045;
  const prevY = w.y;
  placeWhale(w);
  if (w.surfacing > 0) {
    w.surfacing -= dt;
    w.y += (-2.2 - w.y) * Math.min(1, dt * 0.5);
    if (!w.spouted && w.y > -4.2) { w.spouted = true; events.push({ type: 'spout', x: w.x, y: 0, z: w.z }); }
    if (w.surfacing <= 0) w.nextSpout = w.t + 55 + o.r() * 40;
  } else {
    w.y += (-22 + Math.sin(w.t * 0.2) * 3 - w.y) * Math.min(1, dt * 0.25);
    if (w.t >= w.nextSpout) { w.surfacing = 14; w.spouted = false; }
  }
  w.pitch = Math.max(-0.35, Math.min(0.35, (w.y - prevY) / Math.max(dt, 1e-3) / 4));
}

/** 点到鲸鱼躯干（胶囊近似）的距离，<=0 视为碰到。 */
export function whaleGap(whale, p) {
  const fx = Math.sin(whale.yaw), fz = Math.cos(whale.yaw);
  const dx = p.x - whale.x, dy = p.y + 0.8 - whale.y, dz = p.z - whale.z;
  const t = Math.max(-WHALE_HALF + WHALE_RADIUS, Math.min(WHALE_HALF - WHALE_RADIUS, dx * fx + dz * fz));
  return Math.hypot(dx - fx * t, dy, dz - fz * t) - WHALE_RADIUS;
}

/** player: {x,y,z, swimming}。返回事件：spout / bite。 */
export function stepOcean(o, dt, player) {
  const events = [];
  stepWhale(o, dt, events);
  for (const c of o.creatures) {
    let tx = c.target.x, ty = c.target.y, tz = c.target.z, speed = c.speed;
    if (c.kind === 'shark') {
      c.retreat = Math.max(0, c.retreat - dt);
      const d = dist3d(c, player);
      // 上岸（不在游泳）立即结束追逐
      if (!player.swimming) c.chasing = false;
      else if (c.retreat <= 0 && d < 15) c.chasing = true;
      else if (d > 28) c.chasing = false;
      if (c.chasing) {
        tx = player.x; ty = player.y + 0.8; tz = player.z; speed = 4.3;
        if (d < 1.9) { events.push({ type: 'bite' }); c.chasing = false; c.retreat = 7; c.target = randomWater(o.r, c.kind, c.school); }
      }
    }
    const dx = tx - c.x, dy = ty - c.y, dz = tz - c.z;
    const d = Math.hypot(dx, dy, dz);
    if (d < 0.8 && !c.chasing) { c.target = randomWater(o.r, c.kind, c.school); continue; }
    const k = (speed * dt) / (d || 1);
    c.x += dx * k;
    c.z += dz * k;
    c.y = c.kind === 'crab' ? terrainHeight(c.x, c.z) + 0.2 : c.y + dy * k;
    const yaw = Math.atan2(dx, dz);
    c.yaw += Math.atan2(Math.sin(yaw - c.yaw), Math.cos(yaw - c.yaw)) * Math.min(1, dt * 3);
    c.pitch = Math.atan2(dy, Math.hypot(dx, dz));
    const floor = terrainHeight(c.x, c.z) + 0.2;
    if (c.y < floor) c.y = floor;
    if (c.y > -1.2) c.y = -1.2;
    c.x = Math.max(BOUNDS.x0, Math.min(BOUNDS.x1, c.x));
    if (nearBuildings(c.x, c.y, c.z)) { c.y = Math.min(-8, SUITE.y + SUITE.h + 3.2); c.target = randomWater(o.r, c.kind, c.school); }
  }
  return events;
}
