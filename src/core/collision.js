import {
  FLOOR, WALL_H, ATTIC_Y, HOUSE, HOUSE_WALLS, FURNITURE, STAIRS, ATTIC, FRONT_DOOR, SECRET_DOOR,
  SUITE, SUITE_WALLS, SUITE_FURNITURE, TUNNEL, VESTIBULE, BAY, MOONPOOL, GLASS_DOOR, TOP_FLAP, tunnelY, LADDER, TREES,
} from './layout.js';
import { terrainHeight, coastZ } from './terrain.js';

export const RADIUS = 0.34;
export const STEP = 0.55;

export const box = (x0, x1, y0, y1, z0, z1, tag) => ({ x0, x1, y0, y1, z0, z1, tag });

/** 把带门洞的墙拆成实体段；渲染层复用同一结果，保证看到的墙就是撞到的墙。 */
export function wallSegments(w) {
  const out = [];
  let cur = w.from;
  for (const [a, b] of [...w.openings].sort((p, q) => p[0] - q[0])) {
    if (a > cur) out.push([cur, a]);
    cur = b;
  }
  if (cur < w.to) out.push([cur, w.to]);
  return out;
}

const wallBox = (w, a, b, y0, y1, t = 0.12) =>
  w.axis === 'x' ? box(a - t, b + t, y0, y1, w.at - t, w.at + t) : box(w.at - t, w.at + t, y0, y1, a - t, b + t);

function buildStatic() {
  const solids = [];
  for (const w of HOUSE_WALLS)
    for (const [a, b] of wallSegments(w)) solids.push(wallBox(w, a, b, FLOOR - 0.2, FLOOR + WALL_H));
  for (const o of [...FURNITURE, ...SUITE_FURNITURE])
    if (o.solid) solids.push(box(o.x - o.w / 2, o.x + o.w / 2, o.y, o.y + o.h, o.z - o.d / 2, o.z + o.d / 2, o.type));

  // 楼梯外侧扶手与阁楼围墙
  const st = STAIRS;
  for (let x = st.x0; x < st.x1 - 0.01; x += 0.8) {
    const y = st.yWest + ((st.yEast - st.yWest) * (x + 0.4 - st.x0)) / (st.x1 - st.x0);
    if (x >= ATTIC.x1 - 0.01) solids.push(box(x, x + 0.8, y - 0.4, y + 0.9, st.z1, st.z1 + 0.1, 'rail'));
  }
  const ay0 = ATTIC_Y, ay1 = ATTIC_Y + 2.4;
  solids.push(box(ATTIC.x0 - 0.2, ATTIC.x0, ay0, ay1, ATTIC.z0 - 0.2, ATTIC.z1 + 0.2));
  solids.push(box(ATTIC.x0, ATTIC.x1, ay0, ay1, ATTIC.z0 - 0.2, ATTIC.z0));
  solids.push(box(ATTIC.x0, ATTIC.x1, ay0, ay1, ATTIC.z1, ATTIC.z1 + 0.2));
  solids.push(box(ATTIC.x1, ATTIC.x1 + 0.12, ay0, ay1, STAIRS.z1, ATTIC.z1));

  // 玻璃套间
  for (const w of SUITE_WALLS)
    for (const [a, b] of wallSegments(w)) solids.push(wallBox(w, a, b, SUITE.y - 0.2, SUITE.y + SUITE.h));

  // 通道两侧：分段，高度随坡度走，不影响地面行人。
  for (let z = -23; z < 56; z += 2) {
    const y = tunnelY(z + 1);
    const y0 = Math.min(tunnelY(z), tunnelY(z + 2)) - 0.2, y1 = y + 2.6;
    solids.push(box(TUNNEL.x0 - 0.2, TUNNEL.x0, y0, y1, z, z + 2));
    solids.push(box(TUNNEL.x1, TUNNEL.x1 + 0.2, y0, y1, z, z + 2));
  }
  solids.push(box(TUNNEL.x0 - 0.2, TUNNEL.x0, FLOOR, FLOOR + 3, -25.2, -23));
  solids.push(box(TUNNEL.x0, TOP_FLAP.x0, FLOOR, FLOOR + 3, -25.2, -25));
  solids.push(box(TOP_FLAP.x1, VESTIBULE.x1, FLOOR, FLOOR + 3, -25.2, -25));
  solids.push(box(VESTIBULE.x0, VESTIBULE.x1, FLOOR, FLOOR + 3, VESTIBULE.z1, VESTIBULE.z1 + 0.2));

  for (const t of TREES) {
    if (t.z > coastZ(t.x) - 6) continue;
    const y = terrainHeight(t.x, t.z), r = 0.22 * t.s;
    solids.push(box(t.x - r, t.x + r, y - 1, y + 4 * t.s, t.z - r, t.z + r, 'tree'));
  }

  // 潜艇舱四壁与月池护栏
  const by0 = BAY.y - 0.2, by1 = BAY.y + BAY.h;
  solids.push(box(BAY.x0 - 0.3, BAY.x0, by0, by1, BAY.z0, BAY.z1));
  solids.push(box(BAY.x1, BAY.x1 + 0.3, by0, by1, BAY.z0, BAY.z1));
  solids.push(box(BAY.x0, BAY.x1, by0, by1, BAY.z0 - 0.3, BAY.z0));
  solids.push(box(BAY.x0, BAY.x1, by0, by1, BAY.z1, BAY.z1 + 0.3));
  const r = { y0: BAY.y, y1: BAY.y + 1.2 };
  solids.push(box(MOONPOOL.x0 - 0.1, MOONPOOL.x0, r.y0, r.y1, MOONPOOL.z0, MOONPOOL.z1, 'rail'));
  solids.push(box(MOONPOOL.x1, MOONPOOL.x1 + 0.1, r.y0, r.y1, MOONPOOL.z0, MOONPOOL.z1, 'rail'));
  solids.push(box(MOONPOOL.x0, MOONPOOL.x1, r.y0, r.y1, MOONPOOL.z0 - 0.1, MOONPOOL.z0, 'rail'));
  solids.push(box(MOONPOOL.x0, MOONPOOL.x1, r.y0, r.y1, MOONPOOL.z1, MOONPOOL.z1 + 0.1, 'rail'));
  return solids;
}

export const STATIC_SOLIDS = buildStatic();

export const DOOR_BOXES = {
  front: box(FRONT_DOOR.x0, FRONT_DOOR.x1, FLOOR, FLOOR + WALL_H, FRONT_DOOR.z - 0.12, FRONT_DOOR.z + 0.12, 'front'),
  secret: box(SECRET_DOOR.x - 0.12, SECRET_DOOR.x + 0.12, FLOOR, FLOOR + WALL_H, SECRET_DOOR.z0, SECRET_DOOR.z1, 'secret'),
  glass: box(GLASS_DOOR.x0, GLASS_DOOR.x1, SUITE.y, SUITE.y + SUITE.h, GLASS_DOOR.z - 0.12, GLASS_DOOR.z + 0.12, 'glass'),
  flap: box(TOP_FLAP.x0, TOP_FLAP.x1, FLOOR, FLOOR + 3, TOP_FLAP.z - 0.2, TOP_FLAP.z, 'flap'),
};

const inRect = (x, z, r, pad = 0) => x >= r.x0 - pad && x <= r.x1 + pad && z >= r.z0 - pad && z <= r.z1 + pad;

/** 干燥的人造空间（通道、套间、舱室）内部：没有海水，也不踩地形。 */
export function inStructure(x, y, z) {
  if (inRect(x, z, VESTIBULE) && y > FLOOR - 0.5 && y < FLOOR + 3) return true;
  if (x >= TUNNEL.x0 && x <= TUNNEL.x1 && z >= -25 && z <= 56.2) {
    const f = tunnelY(z);
    if (y > f - 0.8 && y < f + 3) return true;
  }
  if (inRect(x, z, SUITE) && y > SUITE.y - 0.5 && y < SUITE.y + SUITE.h) return true;
  if (inRect(x, z, BAY) && y > BAY.y - 0.5 && y < SUITE.y - 0.5) {
    // 月池口以内、地板以下是海水
    return !(inRect(x, z, MOONPOOL) && y < BAY.y - 0.05);
  }
  return false;
}

export const inHouse = (x, y, z) => inRect(x, z, HOUSE) && y > FLOOR - 0.6 && y < ATTIC_Y + 2.6;

/** 脚下可站立的高度；没有任何支撑时返回 -Infinity。 */
export function groundAt(x, z, y) {
  let best = -Infinity;
  const offer = (h) => { if (h <= y + STEP && h > best) best = h; };
  const st = STAIRS;
  if (inRect(x, z, st)) offer(st.yWest + ((st.yEast - st.yWest) * (x - st.x0)) / (st.x1 - st.x0));
  if (inRect(x, z, ATTIC) && !(inRect(x, z, st) && x > ATTIC.x1)) offer(ATTIC_Y);
  if (inRect(x, z, HOUSE)) offer(FLOOR);
  if (inRect(x, z, VESTIBULE, 0.2)) offer(FLOOR);
  if (x >= TUNNEL.x0 && x <= TUNNEL.x1 && z >= -25 && z <= 56.2) offer(tunnelY(z));
  if (inRect(x, z, SUITE)) offer(SUITE.y);
  if (inRect(x, z, BAY) && !inRect(x, z, MOONPOOL)) offer(BAY.y);
  if (!inStructure(x, y + 0.1, z)) offer(terrainHeight(x, z));
  return best;
}

export function solidsFor(doors) {
  const extra = Object.keys(DOOR_BOXES).filter((k) => !doors[k]).map((k) => DOOR_BOXES[k]);
  return STATIC_SOLIDS.concat(extra);
}

const overlaps = (s, x, z, y0, y1, r) =>
  y1 > s.y0 && y0 < s.y1 && x > s.x0 - r && x < s.x1 + r && z > s.z0 - r && z < s.z1 + r;

export const blocked = (solids, x, y, z, height = 1.6, r = RADIUS) =>
  solids.some((s) => overlaps(s, x, z, y + 0.3, y + height, r));

/** 逐轴移动，撞到就贴着滑行。原本已嵌入时允许移出。 */
export function moveWithCollision(solids, p, dx, dz, height = 1.6, r = RADIUS) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.8)));
  const stuck = blocked(solids, p.x, p.y, p.z, height, r);
  for (let i = 0; i < n; i++) {
    if (stuck || !blocked(solids, p.x + dx / n, p.y, p.z, height, r)) p.x += dx / n;
    if (stuck || !blocked(solids, p.x, p.y, p.z + dz / n, height, r)) p.z += dz / n;
  }
}

/** 从 from 指向 to 的线段被实体挡住时，返回可用比例（第三人称镜头防穿墙）。 */
export function segmentClip(solids, from, to) {
  let best = 1;
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  for (const s of solids) {
    let t0 = 0, t1 = best, hit = true;
    for (const a of ['x', 'y', 'z']) {
      const lo = s[a + '0'] - 0.15, hi = s[a + '1'] + 0.15;
      if (Math.abs(d[a]) < 1e-9) { if (from[a] < lo || from[a] > hi) { hit = false; break; } continue; }
      let u = (lo - from[a]) / d[a], v = (hi - from[a]) / d[a];
      if (u > v) [u, v] = [v, u];
      if (u > t0) t0 = u;
      if (v < t1) t1 = v;
      if (t0 > t1) { hit = false; break; }
    }
    if (hit && t0 > 0 && t0 < best) best = t0;
  }
  return best;
}

export const nearLadder = (p) => Math.hypot(p.x - LADDER.x, p.z - LADDER.z) < 1.8;

/** 飞行时整栋木屋（含屋顶）视作实体，不能穿顶而入。 */
export const ROOF_BOX = box(HOUSE.x0 - 0.3, HOUSE.x1 + 0.3, FLOOR - 1, FLOOR + 8.2, HOUSE.z0 - 0.3, HOUSE.z1 + 0.3, 'roof');
export const VESTIBULE_ROOF = box(TUNNEL.x0 - 0.3, VESTIBULE.x1, FLOOR - 1, FLOOR + 3.1, -25.3, -13, 'roof');
