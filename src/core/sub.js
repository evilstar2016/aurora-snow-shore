import { BAY, MOONPOOL, SUITE, TUNNEL, tunnelY, SUB_DOCK, BOUNDS } from './layout.js';
import { terrainHeight } from './terrain.js';

export const SUB_R = 1.4;

const within = (x, z, r, pad) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;

/** 潜艇中心能否位于该点：月池竖井、舱内上空，或不撞建筑与海床的开阔水域。 */
export function subAllowed(x, y, z) {
  const R = SUB_R;
  if (within(x, z, MOONPOOL, -R) && y >= BAY.y - 3 && y <= BAY.y + 2) return true;
  if (within(x, z, BAY, -R) && y >= BAY.y + 1.8 && y <= BAY.y + BAY.h - R) return true;
  if (y > -1.4 || x < BOUNDS.x0 || x > BOUNDS.x1 || z > BOUNDS.z1) return false;
  if (y < terrainHeight(x, z) + 1.1) return false;
  if (within(x, z, BAY, R) && y > BAY.y - R && y < BAY.y + BAY.h + R) return false;
  if (within(x, z, SUITE, R) && y > SUITE.y - R && y < SUITE.y + SUITE.h + R) return false;
  if (within(x, z, { x0: TUNNEL.x0, x1: TUNNEL.x1, z0: -25, z1: 56 }, R)) {
    const f = tunnelY(z);
    if (y > f - R && y < f + TUNNEL.h + R) return false;
  }
  return true;
}

export function moveSub(sub, dx, dy, dz) {
  if (subAllowed(sub.x + dx, sub.y, sub.z)) sub.x += dx;
  if (subAllowed(sub.x, sub.y + dy, sub.z)) sub.y += dy;
  if (subAllowed(sub.x, sub.y, sub.z + dz)) sub.z += dz;
}

export const subDocked = (sub) =>
  Math.hypot(sub.x - SUB_DOCK.x, sub.z - SUB_DOCK.z) < 2.2 && Math.abs(sub.y - SUB_DOCK.y) < 1.2;
