import { clamp, smooth } from './math.js';
import { FLOOR, FISHING_SPOT, TUNNEL, tunnelY } from './layout.js';

/** 不规则海岸线：z 小于它是陆地。 */
export const coastZ = (x) =>
  30 + 6 * Math.sin(x / 17) + 3 * Math.sin(x / 7 + 1) + 1.2 * Math.sin(x / 2.9);

export function terrainHeight(x, z) {
  const d = coastZ(x) - z; // >0 为陆地
  if (d >= 0) {
    let h = FLOOR * smooth(d / 10);
    // 远离营地处隆起成雪丘，再远接雪山，遮住地图边缘。
    const far = Math.max(0, Math.abs(x) - 52) * 0.32 + Math.max(0, -z - 40) * 0.42;
    h += far * (1 + 0.25 * Math.sin(x / 6) * Math.cos(z / 5)) * smooth(d / 10);
    return h;
  }
  const off = -d;
  let h = -Math.min(off * 1.15, 34) - Math.max(0, off - 90) * 0.2;
  if (off > 6) h += 0.7 * Math.sin(x / 4.3) * Math.sin(z / 5.1);
  // 玻璃通道穿过浅海坡时，海床让出一条沟。
  if (x > TUNNEL.x0 - 3 && x < TUNNEL.x1 + 3 && z < 58) h = Math.min(h, tunnelY(z) - 0.8);
  return h;
}

export function fishingSpot() {
  return { name: '钓点', x: FISHING_SPOT.x, y: 0.6, z: coastZ(FISHING_SPOT.x) - 1.6, color: '#8dff9a' };
}

/** 距离海岸（水线）的带状区域内即可抛竿。 */
export const isShore = (x, z) => {
  const d = coastZ(x) - z;
  return d > -1.5 && d < 4.5;
};

export const waterDepth = (x, z) => clamp(-terrainHeight(x, z), 0, 100);
