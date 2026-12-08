// “快速前往”捷径与开发测试出生点共用。
import { FLOOR, SUITE, BAY, SPAWN, SUB_DOCK } from './layout.js';
import { fishingSpot } from './terrain.js';

export function placePlayer(game, { x, y, z, yaw = 0, mode = 'walk' }) {
  if (game.space !== 'world') { game.space = 'world'; game.fantasy = null; game.emit('space', { space: 'world' }); }
  // 驾驶中离开时把潜艇送回泊位，避免再也登不上
  if (game.pose?.kind === 'drive') Object.assign(game.sub, { ...SUB_DOCK, light: false, view: 'ext', speed: 0 });
  game.pose = null;
  game.panel = null;
  Object.assign(game.player, { x, y, z, yaw, mode, vy: 0, speed: 0, grounded: mode === 'walk', crouch: false, landing: false, flyY: y });
  game.cam.yaw = yaw;
  game.cam.pitch = -0.15;
  game.emit('teleport');
}

export const SPOTS = {
  spawn: { name: '木屋门外', ...SPAWN },
  living: { name: '客厅壁炉旁', x: 1, y: FLOOR, z: -7, yaw: Math.PI / 2 },
  kitchen: { name: '厨房', x: 9.5, y: FLOOR, z: -22.5, yaw: Math.PI },
  play: { name: '娱乐室', x: -11.5, y: FLOOR, z: -19.5, yaw: Math.PI },
  attic: { name: '阁楼', x: -11, y: FLOOR + 3.6, z: -11, yaw: 0 },
  shore: { name: '海边钓点', x: fishingSpot().x, y: 1, z: fishingSpot().z - 1, yaw: 0 },
  suite: { name: '海底玻璃套间', x: -24, y: SUITE.y, z: 62, yaw: -1.2 },
  bay: { name: '潜艇舱', x: -23.8, y: BAY.y, z: 65.3, yaw: -Math.PI / 2 },
};

export function travelTo(game, id) {
  placePlayer(game, SPOTS[id]);
}

/** 放到鲸鱼侧前方的水里。 */
export function travelToWhale(game) {
  const w = game.ocean.whale;
  const side = w.yaw + Math.PI / 2;
  const x = w.x + Math.sin(side) * 9, z = w.z + Math.cos(side) * 9;
  placePlayer(game, { x, y: w.y - 0.8, z, yaw: Math.atan2(w.x - x, w.z - z), mode: 'swim' });
  game.cooldown.whale = 0;
}
