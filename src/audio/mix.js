// 各声源目标音量（纯函数，便于测试关门衰减、距离衰减）。
import { TVS, sameRoomAsTv } from '../core/layout.js';
import { inHouse, inStructure } from '../core/collision.js';
import { coastZ } from '../core/terrain.js';
import { heartDistance } from '../core/whale-space.js';
import { clamp, dist3d } from '../core/math.js';

const falloff = (d, near, far) => clamp(1 - (d - near) / (far - near), 0, 1);

export function mixLevels(game) {
  const p = game.player;
  const out = { wind: 0, waves: 0, cutoff: 12000, fire: 0, whale: 0, heart: 0, underwater: 0, tv: { cabin: 0, glass: 0 } };
  if (game.space === 'whale') {
    out.underwater = 0.5;
    out.cutoff = 700;
    out.heart = falloff(heartDistance({ x: p.x, y: p.y + 1.05, z: p.z }), 4, 40) ** 2;
    return out;
  }
  if (game.space === 'fantasy') { out.underwater = 0.4; return out; }
  const indoors = inHouse(p.x, p.y, p.z);
  const dry = inStructure(p.x, p.y + 0.2, p.z);
  const under = !dry && p.y < -0.4 && (p.mode === 'swim' || p.mode === 'sub');
  const sea = falloff(coastZ(p.x) - p.z, 0, 55);
  // 关上门后屋内只剩很小的外声
  const door = indoors ? (game.doors.front ? 0.55 : 0.14) : 1;
  out.wind = (dry ? 0.08 : under ? 0.05 : 0.55) * door;
  out.waves = (dry ? 0.18 : under ? 0.2 : 0.15 + sea * 0.75) * door;
  out.cutoff = under ? 550 : dry ? 600 : indoors ? (game.doors.front ? 2600 : 480) : 12000;
  out.underwater = under ? 0.5 : dry && p.y < -5 ? 0.15 : 0;
  if (indoors) out.fire = falloff(Math.hypot(p.x - 5.2, p.y - 1.5, p.z + 6.2), 1.2, 10) ** 1.5;
  if (under || (dry && p.y < -5)) out.whale = falloff(dist3d(p, game.ocean.whale), 10, 110) * (dry ? 0.45 : 1);
  for (const [key, t] of Object.entries(TVS)) {
    const tv = game.tv[key];
    out.tv[key] = tv.playing && sameRoomAsTv(key, p) ? tv.volume * falloff(Math.hypot(p.x - t.x, p.z - t.z), 2, 12) : 0;
  }
  return out;
}
