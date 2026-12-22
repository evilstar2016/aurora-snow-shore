import { POI } from './layout.js';
import { fishingSpot } from './terrain.js';
import { wrapAngle } from './math.js';
import { questTarget } from './adventure.js';

export const NAV_TARGETS = ['quest', 'house', 'fishing', 'sub', 'dock'];

/** 小地图、指南针、水下箭头共用的目标表，全部是真实世界坐标。 */
export function navPoints(game) {
  const s = game.sub, quest = questTarget(game);
  return {
    ...(quest && { quest }),
    house: POI.house,
    fishing: fishingSpot(),
    sub: { name: '潜艇', x: s.x, y: s.y, z: s.z, color: '#ffe46b' },
    dock: POI.dock,
  };
}

/** 方位角：0=北（-z），顺时针为正，单位度。 */
export function bearing(from, to) {
  const deg = (Math.atan2(to.x - from.x, -(to.z - from.z)) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export const compassName = (deg) => ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.round(deg / 45) % 8];

export function navInfo(game, key) {
  // 任务全部完成后，任务目标退回木屋
  const points = navPoints(game), t = points[key] ?? points.house;
  const p = game.player;
  const b = bearing(p, t);
  return {
    key, target: t, bearing: b,
    distance: Math.hypot(t.x - p.x, t.z - p.z),
    depth: t.y - p.y,
    // 相对镜头朝向的角度，供屏幕指示使用
    relative: wrapAngle(Math.atan2(t.x - p.x, t.z - p.z) - game.cam.yaw),
  };
}

/** 世界范围到小地图像素：北朝上、东朝右。 */
export const MAP_VIEW = { x0: -60, x1: 60, z0: -40, z1: 100 };
export function toMap(x, z, w, h) {
  return {
    u: ((x - MAP_VIEW.x0) / (MAP_VIEW.x1 - MAP_VIEW.x0)) * w,
    v: ((z - MAP_VIEW.z0) / (MAP_VIEW.z1 - MAP_VIEW.z0)) * h,
  };
}

/** 目标在屏幕外时箭头贴边。ndc 为投影坐标，behind 表示在相机背后。 */
export function edgeArrow(ndcX, ndcY, behind, margin = 0.88) {
  let x = behind ? -ndcX : ndcX, y = behind ? -ndcY : ndcY;
  const off = behind || Math.abs(x) > margin || Math.abs(y) > margin;
  if (off) {
    if (Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6) y = -1;
    const k = margin / Math.max(Math.abs(x), Math.abs(y));
    x *= k; y *= k;
  }
  return { x, y, off, angle: Math.atan2(x, y) };
}
