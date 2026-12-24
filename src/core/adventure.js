// 冒险内容：任务链、极光碎片、雪球与雪人。纯逻辑，渲染与 HUD 只读这里的状态。
import { FLOOR, ATTIC_Y, SUITE, tunnelY } from './layout.js';
import { terrainHeight, coastZ, fishingSpot } from './terrain.js';
import { blocked } from './collision.js';
import { nearestNode } from './cat.js';

const onLand = (x, z, up = 1.1) => ({ x, y: terrainHeight(x, z) + up, z });
const spot = fishingSpot();

/** 每枚碎片都放在值得去一趟的地方。space 缺省为主世界。 */
export const SHARDS = [
  { id: 'path', hint: '门前雪地', ...onLand(-5, 9) },
  { id: 'woods', hint: '西边松林', ...onLand(-33, -14) },
  { id: 'hill', hint: '东边雪丘', ...onLand(62, -8) },
  { id: 'roof', hint: '木屋屋脊上空', x: -2, y: FLOOR + 11.4, z: -15 },
  { id: 'pier', hint: '栈台尽头', x: spot.x, y: 1.4, z: spot.z + 1.4 },
  { id: 'sky', hint: '海面高空', x: 20, y: 17, z: 58 },
  { id: 'attic', hint: '阁楼角落', x: -14.4, y: ATTIC_Y + 1, z: -12.4 },
  { id: 'shallow', hint: '近岸水下', x: 6, y: -5, z: coastZ(6) + 12 },
  { id: 'coral', hint: '西南珊瑚丛', x: -48, y: terrainHeight(-48, 62) + 2, z: 62 },
  { id: 'tunnel', hint: '海底玻璃通道', x: -23, y: tunnelY(24) + 1.2, z: 24 },
  { id: 'suite', hint: '玻璃套间卧室', x: -25, y: SUITE.y + 1.2, z: 76 },
  { id: 'whale', hint: '鲸鱼的侧腔', x: 18, y: -2, z: -34, space: 'whale' },
];

export const SNOWMEN = [[-7, 4], [8, 6], [-12, 15], [12, 17], [4, 21], [-24, 12], [27, 10]].map(([x, z]) => onLand(x, z, 0));

export const QUESTS = [
  { id: 'warm', text: '走进木屋，在壁炉边暖暖手', at: { x: 4, y: FLOOR, z: -6.2 }, done: (g) => g.isIndoors() && Math.hypot(g.player.x - 4.6, g.player.z + 6.2) < 2.4 },
  { id: 'cat', text: '找到橘猫，摸摸它', at: (g) => g.cat, done: (g) => g.stats.pets > 0 },
  { id: 'snowball', text: '按 F 扔雪球，打散 3 个雪人', goal: 3, count: (g) => g.stats.snowmen, at: (g) => nearest(g.player, g.snowmen.filter((s) => s.down <= 0)) },
  { id: 'fish', text: '去海边栈台钓一条鱼', at: spot, done: (g) => g.stats.fish > 0 },
  { id: 'meal', text: '在厨房做一道菜，端上餐桌吃掉', at: { x: 9.5, y: FLOOR, z: -24 }, done: (g) => g.stats.meals > 0 },
  { id: 'fly', text: '按 G 起飞，越过木屋屋顶', at: { x: 0, y: FLOOR, z: 6 }, done: (g) => g.player.mode === 'fly' && g.player.y > FLOOR + 9 },
  { id: 'suite', text: '从娱乐室暗门走到海底玻璃套间', at: { x: -17, y: FLOOR, z: -24 }, done: (g) => inSuite(g) },
  { id: 'sub', text: '登上潜艇，驶出泊位 20 米', at: { x: -29, y: -26, z: 65.3 }, done: (g) => g.pose?.kind === 'drive' && Math.hypot(g.sub.x + 29, g.sub.z - 65.3) > 20 },
  { id: 'whale', text: '游进蓝鲸的肚子', at: (g) => g.ocean.whale, done: (g) => g.space === 'whale' },
  { id: 'shards', text: '集齐极光碎片，点亮夜空', goal: SHARDS.length, count: (g) => g.shards.size, at: (g) => nearest(g.player, SHARDS.filter((s) => !s.space && !g.shards.has(s.id))) },
];

const inSuite = (g) => {
  const p = g.player;
  return g.space === 'world' && p.mode === 'walk' && p.x > SUITE.x0 && p.x < SUITE.x1 && p.z > SUITE.z0 && p.z < SUITE.z1 && Math.abs(p.y - SUITE.y) < 1;
};
function nearest(p, list) {
  let best = null, bd = Infinity;
  for (const s of list) { const d = Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z); if (d < bd) { bd = d; best = s; } }
  return best;
}

export const createAdventure = () => ({
  stats: { pets: 0, fish: 0, meals: 0, snowmen: 0 },
  shards: new Set(),
  quests: new Set(),
  snowballs: [],
  snowmen: SNOWMEN.map((s) => ({ ...s, down: 0 })),
  throwCooldown: 0,
  festival: 0,
});

/** 当前任务：第一个没完成的。 */
export const currentQuest = (g) => QUESTS.find((q) => !g.quests.has(q.id)) ?? null;
export function questTarget(g) {
  const q = currentQuest(g);
  const at = q && (typeof q.at === 'function' ? q.at(g) : q.at);
  return at ? { name: '任务', x: at.x, y: at.y, z: at.z, color: '#ffd76a' } : null;
}

const GRAVITY = 11;
export function throwSnowball(g) {
  const p = g.player;
  if (g.throwCooldown > 0 || g.space !== 'world' || p.mode !== 'walk' || g.pose || g.carry) return false;
  if (!g.isExposed()) { g.message('屋里没有雪'); g.throwCooldown = 0.5; return false; }
  // 沿镜头方向出手，略微上抛，准星就是画面中央
  const front = g.cam.view === 'front' ? Math.PI : 0;
  const yaw = g.cam.yaw + front, pitch = g.cam.pitch * (front ? -1 : 1) + 0.16;
  p.yaw = yaw;
  const c = Math.cos(pitch), v = 16;
  g.snowballs.push({ x: p.x + Math.sin(yaw) * 0.35, y: p.y + 1.35, z: p.z + Math.cos(yaw) * 0.35, vx: Math.sin(yaw) * c * v, vy: Math.sin(pitch) * v, vz: Math.cos(yaw) * c * v, t: 0 });
  if (g.snowballs.length > 12) g.snowballs.shift();
  g.throwCooldown = 0.42;
  g.throwAt = g.time;
  g.emit('throw');
  return true;
}

function stepSnowballs(g, dt) {
  const solids = g.snowballs.length ? g.solids() : null;
  g.snowballs = g.snowballs.filter((b) => {
    // 分小步，快球也不会穿过雪人
    for (let i = 0; i < 3; i++) {
      const h = dt / 3;
      b.vy -= GRAVITY * h;
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      const hit = g.snowmen.find((s) => s.down <= 0 && Math.hypot(b.x - s.x, b.z - s.z) < 0.62 && b.y > s.y - 0.1 && b.y < s.y + 1.75);
      if (hit) {
        hit.down = 14;
        g.stats.snowmen += 1;
        g.emit('smash', { x: hit.x, y: hit.y + 0.8, z: hit.z });
        return false;
      }
      const ground = Math.max(terrainHeight(b.x, b.z), 0);
      if (b.y <= ground || blocked(solids, b.x, b.y - 0.35, b.z, 0.4, 0.05)) { g.emit('puff', { x: b.x, y: Math.max(b.y, ground), z: b.z }); return false; }
    }
    b.t += dt;
    return b.t < 6;
  });
  for (const s of g.snowmen) s.down = Math.max(0, s.down - dt);
}

function collect(g) {
  const p = g.player, space = g.space;
  if (space === 'fantasy') return;
  const reach = p.mode === 'sub' ? 3 : p.mode === 'fly' ? 2.2 : 1.6;
  for (const s of SHARDS) {
    if (g.shards.has(s.id) || (s.space ?? 'world') !== space) continue;
    if (Math.hypot(s.x - p.x, s.y - p.y - 1, s.z - p.z) > reach) continue;
    g.shards.add(s.id);
    g.emit('shard', { n: g.shards.size, x: s.x, y: s.y, z: s.z });
    g.message(`极光碎片 ${g.shards.size}/${SHARDS.length} · ${s.hint}`);
    if (g.shards.size === SHARDS.length) { g.festival = 90; g.emit('festival'); g.message('夜空被点亮了——极光祭开始'); }
  }
}

export function stepAdventure(g, dt) {
  g.throwCooldown = Math.max(0, g.throwCooldown - dt);
  g.festival = Math.max(0, g.festival - dt);
  stepSnowballs(g, dt);
  collect(g);
  // 提前做完的任务同样算数，不强迫按顺序
  for (const q of QUESTS) {
    if (g.quests.has(q.id)) continue;
    if (q.goal ? q.count(g) < q.goal : !q.done(g)) continue;
    g.quests.add(q.id);
    g.emit('quest', { id: q.id, text: q.text });
  }
}
