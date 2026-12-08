// 鲸鱼内部幻想空间：由球腔与胶囊通道的并集构成，碰撞即“限制在并集内”。
const v = (x, y, z) => ({ x, y, z });

export const CHAMBERS = [
  { id: 'mouth', name: '嘴边', c: v(0, 0, 0), r: 6, color: 0xd8707c },
  { id: 'fore', name: '前胃', c: v(0, -1, -15), r: 7, color: 0xd98d78 },
  { id: 'main', name: '主胃', c: v(0, -3, -34), r: 10.5, color: 0xc9675f },
  { id: 'side', name: '侧腔', c: v(18, -2, -34), r: 6.5, color: 0x9b6fa8 },
  { id: 'heart', name: '心脏', c: v(-20, 2, -30), r: 8.5, color: 0xb8404c },
  { id: 'lungs', name: '肺', c: v(-18, 8, -52), r: 8.5, color: 0xc98ca0 },
  { id: 'gut1', name: '肠道', c: v(2, -6, -52), r: 4.2, color: 0xd9a06a },
  { id: 'gut2', name: '肠道', c: v(12, -7, -62), r: 4.2, color: 0xd9a06a },
  { id: 'gut3', name: '肠道', c: v(1, -9, -72), r: 4.2, color: 0xd9a06a },
  { id: 'gut4', name: '肠道深处', c: v(13, -9, -81), r: 5, color: 0xcf8f5e },
];

export const LINKS = [
  ['mouth', 'fore'], ['fore', 'main'], ['main', 'side'], ['main', 'heart'], ['heart', 'lungs'],
  ['main', 'gut1'], ['gut1', 'gut2'], ['gut2', 'gut3'], ['gut3', 'gut4'],
];
export const TUBE_R = 3;

/** 器官实体（不可穿过）。 */
export const ORGANS = [
  { id: 'heartOrgan', c: v(-24, 2, -31), r: 2.6 },
  { id: 'lungL', c: v(-21.5, 9, -54), r: 2.4 },
  { id: 'lungR', c: v(-15, 9.5, -56), r: 2.4 },
];

export const SPAWN = v(0, -1, -13);
export const EXIT = v(0, 0, 3.2);
export const EXIT_RADIUS = 3.2;

export const OBSERVE = {
  fore: v(0, -1, -17),
  main: v(0, -3, -34),
  side: v(19.5, -2, -34),
  heart: v(-18.2, 2.4, -29.4),
  lungs: v(-18, 7, -49),
  gut: v(13, -9, -81),
};

export const chamber = (id) => CHAMBERS.find((c) => c.id === id);

const closestOnSegment = (p, a, b) => {
  const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
  const t = Math.max(0, Math.min(1,
    ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / (abx * abx + aby * aby + abz * abz)));
  return v(a.x + abx * t, a.y + aby * t, a.z + abz * t);
};

const SHAPES = [
  ...CHAMBERS.map((c) => ({ r: c.r, near: () => c.c })),
  ...LINKS.map(([a, b]) => ({ r: TUBE_R, near: (p) => closestOnSegment(p, chamber(a).c, chamber(b).c) })),
];

export const PAD = 0.5;

export function insideWhale(p, pad = PAD) {
  return SHAPES.some((s) => {
    const q = s.near(p);
    return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) <= s.r - pad + 1e-6;
  });
}

/** 把位置限制在腔体内、器官外。 */
export function constrainWhale(p) {
  if (!insideWhale(p)) {
    let best = null, bd = Infinity;
    for (const s of SHAPES) {
      const q = s.near(p);
      const d = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      const over = d - (s.r - PAD);
      if (over < bd) { bd = over; best = { q, d, r: s.r - PAD }; }
    }
    const k = best.r / best.d;
    p.x = best.q.x + (p.x - best.q.x) * k;
    p.y = best.q.y + (p.y - best.q.y) * k;
    p.z = best.q.z + (p.z - best.q.z) * k;
  }
  for (const o of ORGANS) {
    const dx = p.x - o.c.x, dy = p.y - o.c.y, dz = p.z - o.c.z;
    const d = Math.hypot(dx, dy, dz), min = o.r + PAD;
    if (d < min && d > 1e-6) {
      p.x = o.c.x + (dx / d) * min; p.y = o.c.y + (dy / d) * min; p.z = o.c.z + (dz / d) * min;
    }
  }
  return p;
}

/** 腔室图上的最短路径（用于测试与“带我去”引导）。 */
export function route(fromId, toId) {
  const prev = { [fromId]: null }, queue = [fromId];
  while (queue.length) {
    const cur = queue.shift();
    for (const [a, b] of LINKS) {
      const n = a === cur ? b : b === cur ? a : null;
      if (n && !(n in prev)) { prev[n] = cur; queue.push(n); }
    }
  }
  const path = [];
  for (let c = toId; c; c = prev[c]) path.unshift(c);
  return path;
}

export const heartDistance = (p) => {
  const h = ORGANS[0].c;
  return Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z);
};
