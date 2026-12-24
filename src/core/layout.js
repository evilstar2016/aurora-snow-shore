// 世界坐标的唯一来源：碰撞、渲染、小地图和导航都从这里读。
// 坐标系：x 向东，z 向南（北 = -z），y 向上，海平面 y = 0。

import { rng } from './math.js';

export const FLOOR = 1.5;          // 陆地与木屋一层地面
export const WALL_H = 3.4;
export const ATTIC_Y = FLOOR + WALL_H + 0.2;
export const BOUNDS = { x0: -100, x1: 100, z0: -55, z1: 165 };

export const SPAWN = { x: 0, y: FLOOR, z: 12, yaw: Math.PI };

export const HOUSE = { x0: -18, x1: 14, z0: -26, z1: -4 };

export const ROOMS = [
  { id: 'living', name: '客厅', x0: -8, x1: 6, z0: -14, z1: -4 },
  { id: 'dining', name: '餐厅', x0: 6, x1: 14, z0: -14, z1: -4 },
  { id: 'kitchen', name: '厨房', x0: 6, x1: 14, z0: -26, z1: -14 },
  { id: 'master', name: '主卧', x0: -18, x1: -8, z0: -14, z1: -4 },
  { id: 'hall', name: '走廊', x0: -8, x1: 6, z0: -17, z1: -14 },
  { id: 'guest', name: '客房', x0: -8, x1: -1, z0: -26, z1: -17 },
  { id: 'bath', name: '卫生间', x0: -1, x1: 6, z0: -26, z1: -17 },
  { id: 'play', name: '娱乐室', x0: -18, x1: -8, z0: -26, z1: -14 },
];

// 墙：axis='x' 表示墙沿 x 方向延伸、位于 z=at；openings 为 [起, 止] 门洞。
export const HOUSE_WALLS = [
  { axis: 'x', at: -4, from: -18, to: 14, openings: [[-1, 1]], outer: true },
  { axis: 'x', at: -26, from: -18, to: 14, openings: [], outer: true },
  { axis: 'z', at: -18, from: -26, to: -4, openings: [[-25, -23]], outer: true },
  { axis: 'z', at: 14, from: -26, to: -4, openings: [], outer: true },
  { axis: 'z', at: -8, from: -26, to: -4, openings: [[-16.5, -14.6], [-9, -7]] },
  { axis: 'z', at: 6, from: -26, to: -4, openings: [[-10.5, -8]] },
  { axis: 'x', at: -14, from: -18, to: -8, openings: [] },
  { axis: 'x', at: -14, from: -8, to: 6, openings: [[0.8, 3.2]] },
  { axis: 'x', at: -14, from: 6, to: 14, openings: [[8.5, 11]] },
  { axis: 'x', at: -17, from: -8, to: 6, openings: [[-5, -3], [2, 4]] },
  { axis: 'z', at: -1, from: -26, to: -17, openings: [] },
];

export const FRONT_DOOR = { x: 0, z: -4, x0: -1, x1: 1 };
export const SECRET_DOOR = { x: -18, z: -24, z0: -25, z1: -23 };

// 楼梯：沿客厅北墙由东向西上行到阁楼。
export const STAIRS = { x0: -8, x1: -2.4, z0: -13.8, z1: -12.2, yEast: FLOOR, yWest: ATTIC_Y };
export const ATTIC = { x0: -16, x1: -8, z0: -13.8, z1: -8 };

// 家具：solid=true 参与碰撞；渲染层按 type 建模，位置只写在这里。
const f = (type, x, z, w, d, h, extra = {}) => ({ type, x, z, w, d, h, y: FLOOR, solid: true, ...extra });
export const FURNITURE = [
  // 客厅
  f('fireplace', 5.5, -6.2, 0.8, 2.4, 1.5),
  f('sofa', -3, -10.2, 1.1, 3, 0.9, { face: -Math.PI / 2 }),
  f('coffeeTable', -5, -10.2, 0.8, 1.4, 0.45),
  f('tvStand', -7.6, -10.5, 0.5, 2.5, 0.5),
  f('catHouse', 4.8, -13, 1.1, 1.1, 1.0),
  // 餐厅
  f('diningTable', 10.4, -9, 2.6, 1.4, 0.82),
  f('chair', 9.8, -7.8, 0.6, 0.6, 0.5, { face: Math.PI, solid: false }),
  f('chair', 11, -7.8, 0.6, 0.6, 0.5, { face: Math.PI, solid: false }),
  f('chair', 9.8, -10.2, 0.6, 0.6, 0.5, { face: 0, solid: false }),
  f('chair', 11, -10.2, 0.6, 0.6, 0.5, { face: 0, solid: false }),
  f('drinkCabinet', 13.5, -6, 0.7, 2, 1.9),
  // 厨房
  f('counter', 13.4, -21, 1, 6, 0.95),
  f('stove', 9.5, -25.4, 1.6, 1, 0.95),
  f('pantry', 6.7, -24, 1, 2.6, 2.2),
  // 主卧
  f('bedBig', -15.4, -10.5, 3, 2.6, 0.6),
  f('nightstand', -17.4, -8.6, 0.7, 0.7, 0.6),
  f('nightstand', -17.4, -12.4, 0.7, 0.7, 0.6),
  f('wardrobe', -12.5, -4.6, 2.6, 0.8, 2.4),
  f('readingChair', -9.4, -12.8, 1, 1, 0.55, { face: -Math.PI / 4, solid: false }),
  f('bookshelf', -9, -4.5, 1.4, 0.5, 2),
  // 客房
  f('bedSmall', -6.4, -23.6, 1.6, 2.6, 0.55),
  f('nightstand', -4.9, -25.4, 0.7, 0.7, 0.6),
  f('dresser', -1.6, -20.5, 0.7, 1.6, 1),
  // 卫生间
  f('bathtub', 4.4, -24.4, 2.2, 1.1, 0.7),
  f('toilet', 0, -25.2, 0.8, 0.9, 0.55),
  f('sink', -0.5, -21.5, 0.7, 1.2, 0.9),
  f('vanity', 5.5, -19.4, 0.7, 1.4, 0.9),
  // 娱乐室
  f('bowlingLane', -14.2, -17.4, 6.4, 1.4, 0.12, { solid: false }),
  f('cardTable', -12, -22, 1.6, 1.6, 0.8),
  f('arcade', -9, -25.3, 1.1, 1, 1.9),
  // 阁楼
  f('crate', -15.2, -9, 1.2, 1.2, 0.9, { y: ATTIC_Y }),
  f('crate', -15.3, -10.5, 1, 1, 0.7, { y: ATTIC_Y }),
  f('toyShelf', -12, -8.4, 2.2, 0.6, 1, { y: ATTIC_Y }),
];

// 可坐/卧的位置。exit 是退出后站立的安全点。
export const SEATS = {
  sofa: { x: -3.1, y: FLOOR, z: -10.2, yaw: -Math.PI / 2, type: 'sit', exit: { x: -3, z: -7.8 }, tv: 'cabin' },
  chairA: { x: 9.8, y: FLOOR, z: -7.8, yaw: Math.PI, type: 'sit', exit: { x: 8.6, z: -7.2 }, table: 'cabin' },
  chairB: { x: 11, y: FLOOR, z: -10.2, yaw: 0, type: 'sit', exit: { x: 12.2, z: -11 }, table: 'cabin' },
  reading: { x: -9.4, y: FLOOR, z: -12.8, yaw: -Math.PI / 4, type: 'sit', exit: { x: -10.6, z: -11.8 } },
  bedBig: { x: -15.4, y: FLOOR + 0.1, z: -10.5, yaw: Math.PI / 2, type: 'lie', exit: { x: -13, z: -10.5 } },
  bedSmall: { x: -6.4, y: FLOOR + 0.05, z: -23.6, yaw: 0, type: 'lie', exit: { x: -4.6, z: -22.6 } },
  bathtub: { x: 4.7, y: FLOOR, z: -24.4, yaw: -Math.PI / 2, type: 'bath', exit: { x: 3.4, z: -22.6 } },
  toilet: { x: 0, y: FLOOR - 0.04, z: -25.3, yaw: 0, type: 'sit', exit: { x: 0, z: -23.6 } },
};

export const TABLES = {
  cabin: { x: 10.4, y: FLOOR + 0.84, z: -9, name: '餐桌' },
  glass: { x: -14.5, y: -18.5 + 0.8, z: 60.5, name: '玻璃餐桌' },
};

export const SWITCHES = [
  { id: 'master', name: '主卧灯', x: -8.3, y: FLOOR + 1.3, z: -6.4 },
  { id: 'guest', name: '客房灯', x: -5.6, y: FLOOR + 1.3, z: -17.3 },
  { id: 'living', name: '客厅灯', x: 2.2, y: FLOOR + 1.3, z: -4.3 },
];

// 虚拟光源：渲染层只把离相机最近的几盏分配给真实 PointLight。
export const LIGHTS = [
  { id: 'fire', x: 4.7, y: FLOOR + 0.8, z: -6.2, color: 0xff8a3a, power: 18, range: 12, flicker: true },
  { id: 'living', x: -2, y: FLOOR + 3, z: -9, color: 0xffd9a0, power: 14, range: 11 },
  { id: 'dining', x: 10.4, y: FLOOR + 2.7, z: -9, color: 0xffd9a0, power: 11, range: 9 },
  { id: 'kitchen', x: 10, y: FLOOR + 3, z: -20, color: 0xffe8c4, power: 14, range: 11 },
  { id: 'master', x: -13, y: FLOOR + 2.8, z: -9, color: 0xffc890, power: 14, range: 10 },
  { id: 'guest', x: -4.5, y: FLOOR + 2.8, z: -21.5, color: 0xffc890, power: 12, range: 9 },
  { id: 'bath', x: 2.5, y: FLOOR + 2.8, z: -21.5, color: 0xfff0dc, power: 12, range: 9 },
  { id: 'play', x: -13, y: FLOOR + 3, z: -20, color: 0xffd0a8, power: 16, range: 11 },
  { id: 'attic', x: -12, y: ATTIC_Y + 1.9, z: -11, color: 0xd8b888, power: 7, range: 8 },
  { id: 'porch', x: 0, y: FLOOR + 2.9, z: -3, color: 0xffb060, power: 14, range: 13 },
  { id: 'tunnelA', x: -23, y: 2.6, z: -21, color: 0xbfe8ff, power: 8, range: 9, sensor: true },
  { id: 'tunnelB', x: -23, y: -3, z: -2, color: 0xbfe8ff, power: 10, range: 12, sensor: true },
  { id: 'tunnelC', x: -23, y: -9, z: 24, color: 0xbfe8ff, power: 10, range: 14, sensor: true },
  { id: 'tunnelD', x: -23, y: -15, z: 48, color: 0xbfe8ff, power: 10, range: 14, sensor: true },
  { id: 'suiteLiving', x: -28, y: -15.6, z: 62, color: 0xffdcb0, power: 14, range: 13 },
  { id: 'suiteDining', x: -15, y: -15.6, z: 62, color: 0xffdcb0, power: 11, range: 11 },
  { id: 'suiteBed', x: -27, y: -16.2, z: 74, color: 0xffc890, power: 10, range: 11 },
  { id: 'suiteBath', x: -14, y: -15.8, z: 73, color: 0xe4f4ff, power: 9, range: 9 },
  { id: 'bay', x: -29, y: -20.4, z: 65, color: 0x9fd8ff, power: 18, range: 15 },
];

// ---------- 海底玻璃套间 ----------
export const SUITE = { x0: -34, x1: -10, z0: 56, z1: 78, y: -18.5, h: 3.6 };
export const SUITE_WALLS = [
  { axis: 'x', at: 56, from: -34, to: -10, openings: [[-24, -22]] },
  { axis: 'x', at: 78, from: -34, to: -10, openings: [] },
  { axis: 'z', at: -34, from: 56, to: 78, openings: [] },
  { axis: 'z', at: -10, from: 56, to: 78, openings: [] },
  { axis: 'z', at: -20, from: 56, to: 68, openings: [[61, 64]] },
  { axis: 'x', at: 68, from: -34, to: -10, openings: [[-27, -24.6]] },
  { axis: 'z', at: -18, from: 68, to: 78, openings: [[71.5, 73.8]] },
];
export const GLASS_DOOR = { x: -23, z: 56, x0: -24, x1: -22 };
export const TOP_FLAP = { x: -23, z: -25, x0: -23.7, x1: -22.3 };

// 通道：按 z 单调下降的折线（x 固定 -24..-22），前端有一段通向娱乐室的平台。
export const TUNNEL = {
  x0: -24, x1: -22, h: 3,
  profile: [{ z: -25, y: FLOOR }, { z: -23, y: FLOOR }, { z: -8, y: -5 }, { z: 56, y: -18.5 }],
};
export const VESTIBULE = { x0: -22, x1: -18, z0: -25, z1: -23, y: FLOOR };

export function tunnelY(z) {
  const p = TUNNEL.profile;
  if (z <= p[0].z) return p[0].y;
  for (let i = 1; i < p.length; i++) {
    if (z <= p[i].z) return p[i - 1].y + ((p[i].y - p[i - 1].y) * (z - p[i - 1].z)) / (p[i].z - p[i - 1].z);
  }
  return p[p.length - 1].y;
}

export const SUITE_FURNITURE = [
  f('glassSofa', -29.2, 66.6, 3.4, 1.1, 0.8, { face: Math.PI }),
  f('glassTV', -28.6, 56.3, 3.6, 0.2, 0.2, { solid: false }),
  f('glassTable', -14.5, 60.5, 1.8, 1.2, 0.8),
  f('glassChair', -14.5, 59.3, 0.6, 0.6, 0.5, { solid: false, face: 0 }),
  f('glassChair', -14.5, 61.7, 0.6, 0.6, 0.5, { solid: false, face: Math.PI }),
  f('glassBed', -31.6, 74, 3, 2.4, 0.6),
  f('glassNight', -33.2, 76.2, 0.7, 0.7, 0.6),
  f('glassShelf', -33.5, 70.2, 0.5, 2, 2),
  f('roundTable', -22, 74.5, 1.1, 1.1, 0.7),
  f('stool', -22, 73.3, 0.5, 0.5, 0.45, { solid: false }),
  f('glassTub', -12.2, 75.6, 1.3, 2.6, 0.7),
].map((o) => ({ ...o, y: SUITE.y }));

Object.assign(SEATS, {
  glassSofa: { x: -29.2, y: SUITE.y, z: 66.4, yaw: Math.PI, type: 'sit', exit: { x: -26.4, z: 65.2 }, tv: 'glass' },
  glassChairA: { x: -14.5, y: SUITE.y, z: 59.3, yaw: 0, type: 'sit', exit: { x: -16.4, z: 59 }, table: 'glass' },
  glassChairB: { x: -14.5, y: SUITE.y, z: 61.7, yaw: Math.PI, type: 'sit', exit: { x: -16.4, z: 62.4 }, table: 'glass' },
  glassBed: { x: -31.6, y: SUITE.y + 0.1, z: 74, yaw: Math.PI / 2, type: 'lie', exit: { x: -29, z: 74 } },
  stool: { x: -22, y: SUITE.y, z: 73.3, yaw: 0, type: 'sit', exit: { x: -23.4, z: 72.4 } },
  glassTub: { x: -12.2, y: SUITE.y, z: 75.95, yaw: Math.PI, type: 'bath', exit: { x: -14.6, z: 75 } },
});

// ---------- 潜艇舱 ----------
export const BAY = { x0: -36, x1: -22, z0: 57, z1: 73, y: -27, h: 8 };
export const MOONPOOL = { x0: -32.6, x1: -25.4, z0: 60.6, z1: 70 };
export const LADDER = { x: -33.6, z: 59.4 };
export const SUB_DOCK = { x: -29, y: -26.2, z: 65.3, yaw: 0 };

// ---------- 兴趣点 ----------
export const FISHING_SPOT = { x: 22, z: 0 }; // z 由海岸线决定，见 terrain.fishingSpot()
export const POI = {
  house: { name: '木屋', x: 0, y: FLOOR, z: -8, color: '#ffb457' },
  dock: { name: '潜艇泊位', x: SUB_DOCK.x, y: SUB_DOCK.y - 4, z: SUB_DOCK.z, color: '#7ef0ff' },
};

export const TVS = {
  cabin: { x: -7.84, y: FLOOR + 1.75, z: -10.5, yaw: Math.PI / 2, w: 2.5, h: 1.4 },
  glass: { x: -28.6, y: SUITE.y + 1.9, z: 56.18, yaw: 0, w: 3.6, h: 2 },
};

// 松树位置（确定性生成），碰撞与渲染共用。
export const TREES = (() => {
  const r = rng(77);
  // 营地周围固定几棵近景松树
  const out = [[-13, 9, 1.2], [-15.5, 4, 0.9], [14, 7, 1.1], [18, 1, 1.4], [19, -14, 1.2], [-34, -2, 1.5], [-9, -32, 1.3], [6, -33, 1.1]]
    .map(([x, z, s]) => ({ x, z, s }));
  while (out.length < 260) {
    const x = -95 + r() * 190, z = -54 + r() * 80;
    const nearHouse = x > -30 && x < 22 && z > -34 && z < 14;
    const nearShore = z > 18;
    const nearTunnel = x > -29 && x < -17;
    if (nearHouse || nearShore || nearTunnel) continue;
    out.push({ x, z, s: 0.7 + r() * 0.9 });
  }
  return out;
})();

/** 玩家与电视是否同处一个房间（隔墙不能遥控、也听不到清晰声音）。 */
export function sameRoomAsTv(key, p) {
  const t = TVS[key];
  if (Math.abs(p.y - (key === 'cabin' ? FLOOR : SUITE.y)) > 1.5) return false;
  const r = key === 'cabin' ? ROOMS[0] : { x0: SUITE.x0, x1: -20, z0: SUITE.z0, z1: 68 };
  return p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1 && Math.hypot(p.x - t.x, p.z - t.z) < 9;
}
