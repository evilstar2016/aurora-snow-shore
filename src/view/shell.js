// 木屋房体：圆木外墙、隔墙、地板、屋顶、门廊、楼梯和阁楼。尺寸与碰撞共用 layout。
import * as THREE from 'three';
import { FLOOR, WALL_H, ATTIC_Y, HOUSE, ROOMS, HOUSE_WALLS, STAIRS, ATTIC, FRONT_DOOR, SECRET_DOOR } from '../core/layout.js';
import { wallSegments } from '../core/collision.js';
import { rng } from '../core/math.js';
import { geo, mat, glow, mesh, box, group, noiseTexture, dotTexture, canvasTexture } from './kit.js';

/** 各种表面一张贴图铺多少米。贴图的木纹一律沿横向。 */
const SIZE = { logs: 2.4, floor: 2.4, panel: 2.1, plaster: 2.6, tile: 2.2, stone: 1.9, old: 2.4 };
const ROUGH = { logs: 0.9, floor: 0.55, panel: 0.7, plaster: 0.95, tile: 0.42, stone: 0.95, old: 0.85 };

let shared = null;
/** 贴图到齐之前用随机噪点代替，贴图坐标相同，到了直接换材质。木屋和栈台共用一份。 */
export const surfaces = () => (shared ??= plainSurfaces());
function plainSurfaces() {
  const noise = (name, ...a) => Object.assign(new THREE.MeshStandardMaterial({ map: noiseTexture(...a), roughness: ROUGH[name] }), { name });
  return {
    logs: noise('logs', '#6e4a30', ['#8a6040', '#4a2f1e'], 128, 1, true), floor: noise('floor', '#8a6240', ['#a67a52', '#5f3f28'], 128, 1, true),
    panel: noise('panel', '#9c7a58', ['#b08c66', '#7a5a3e'], 128, 1, true), plaster: noise('plaster', '#d9c7a8', ['#c9b494', '#e8dabc'], 128, 1),
    tile: noise('tile', '#b9c6cc', ['#a2b2ba', '#d5dee2'], 128, 1), stone: noise('stone', '#6d6a68', ['#8a8683', '#4f4c4b', '#9a928a'], 128, 1),
    old: noise('old', '#7d6a54', ['#a89c88', '#5c4a38'], 128, 1, true),
  };
}
/** 用 home.glb 里的贴图做成正式材质，与 surfaces() 一一对应。 */
export function photoSurfaces(pick) {
  return Object.fromEntries(Object.keys(SIZE).map((name) => {
    const { map, normalMap } = pick(`surface-${name}`).material;
    return [name, Object.assign(new THREE.MeshStandardMaterial({ map, normalMap, roughness: ROUGH[name] }), { name })];
  }));
}

const AXES = { x: 0, y: 1, z: 2 };
/** 长方体，贴图按实际尺寸铺，相邻的板子纹理连续。grain 是木纹方向。 */
export function slab(parent, surface, w, h, d, x, y, z, grain = 'x') {
  const g = new THREE.BoxGeometry(w, h, d), { position, normal, uv } = g.attributes, at = [x, y, z], s = SIZE[surface.name], along = AXES[grain];
  for (let i = 0; i < uv.count; i++) {
    const facing = [0, 1, 2].find((a) => Math.abs(normal.getComponent(i, a)) > 0.5), rest = [0, 1, 2].filter((a) => a !== facing);
    const u = facing === along ? rest[0] : along, v = rest.find((a) => a !== u);
    uv.setXY(i, (position.getComponent(i, u) + at[u]) / s, (position.getComponent(i, v) + at[v]) / s);
  }
  return mesh(parent, g, surface, x, y, z);
}

const trim = () => mat(0x3b2618, { roughness: 0.7 }), cut = () => mat(0xb0834f, { roughness: 0.95 });
const PITCH = 0.34, LOG_R = 0.182;
let logSeed = 0;
/** 一根沿 axis 方向、从 a 到 b 的圆木，两端露出年轮色的断面。 */
function log(parent, surface, axis, a, b, at, y, r = LOG_R) {
  const len = b - a, g = new THREE.CylinderGeometry(r, r, len, 12, 1, true), { uv } = g.attributes, s = SIZE.logs, shift = (logSeed = (logSeed * 7 + 3) % 97) / 97;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getY(i) * len) / s + shift * 5, (uv.getX(i) * r * 6.283) / s + shift);
  const place = (m) => { if (axis === 'x') { m.position.set((a + b) / 2, y, at); m.rotation.z = Math.PI / 2; } else if (axis === 'z') { m.position.set(at, y, (a + b) / 2); m.rotation.x = Math.PI / 2; } return m; };
  place(mesh(parent, g, surface));
  place(mesh(parent, geo.cyl(r * 0.97, r * 0.97, len + 0.004, 12), cut()));
}

/** 圆木外墙：两个方向的圆木错开半根，在转角处交叉出头。 */
function logWall(root, surface, w) {
  const corner = 0.38, jamb = w.axis === 'x' ? 0.06 : 0, low = w.axis === 'x' ? PITCH / 2 : 0, rows = w.axis === 'x' ? 10 : 11;
  for (let i = 0; i < rows; i++) {
    const y = low + i * PITCH, spans = y > 2.46 ? [[w.from, w.to]] : wallSegments(w);
    // 正门两侧让出门框的厚度；暗门要严丝合缝
    for (const [a, b] of spans) log(root, surface, w.axis, a === w.from ? a - corner : a + jamb, b === w.to ? b + corner : b - jamb, w.at, FLOOR + y);
  }
}

/** 隔墙：上半灰泥、下半木墙裙，压顶和踢脚线用深色木条。 */
function innerWall(root, s, w) {
  const put = (surface, a, b, y0, y1, thick) => {
    const len = b - a, mid = (a + b) / 2, h = y1 - y0, y = FLOOR + (y0 + y1) / 2, X = w.axis === 'x';
    const [bw, bd, x, z] = X ? [len, thick, mid, w.at] : [thick, len, w.at, mid];
    if (surface.name) slab(root, surface, bw, h, bd, x, y, z, X ? 'x' : 'z'); else box(root, bw, h, bd, surface, x, y, z);
  };
  for (const [a, b] of wallSegments(w)) {
    const from = a === w.from ? a : a + 0.02, to = b === w.to ? b : b - 0.02;
    put(s.plaster, a, b, 0, WALL_H, 0.2);
    put(s.panel, from, to, 0.1, 0.98, 0.235);
    put(trim(), from, to, 0.96, 1.02, 0.27);
    put(trim(), from, to, 0, 0.13, 0.265);
  }
  for (const [a, b] of w.openings) {
    put(s.plaster, a, b, 2.5, WALL_H, 0.2);
    // 门套
    put(trim(), a - 0.1, b + 0.1, 2.44, 2.56, 0.3);
    for (const e of [a, b]) put(trim(), e - 0.055, e + 0.055, 0, 2.5, 0.3);
  }
}

const rug = (base, edge, motif) => canvasTexture(256, 256, (x) => {
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = edge; x.lineWidth = 8; x.strokeRect(14, 14, 228, 228); x.lineWidth = 3; x.strokeRect(26, 26, 204, 204);
  // 北欧式的菱形与雪花
  const diamond = (cx, cy, r, c) => { x.fillStyle = c; for (let i = 0; i <= r; i += 4) { const k = r - i; x.fillRect(cx - k, cy - i - 2, k * 2, 4); x.fillRect(cx - k, cy + i - 2, k * 2, 4); } };
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const cx = 64 + i * 64, cy = 64 + j * 64; diamond(cx, cy, 26, (i + j) % 2 ? motif : edge); diamond(cx, cy, 15, base); diamond(cx, cy, 6, (i + j) % 2 ? edge : motif); }
  for (let i = 0; i < 9000; i++) { x.fillStyle = i % 2 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)'; x.fillRect(Math.random() * 256, Math.random() * 256, 1, 3); }
});
function carpet(root, w, d, x, z, texture) {
  const m = new THREE.MeshStandardMaterial({ map: texture, roughness: 1 });
  mesh(root, new THREE.PlaneGeometry(w, d), m, x, FLOOR + 0.026, z).rotation.x = -Math.PI / 2;
  box(root, w, 0.018, d, mat(0x3a2a26, { roughness: 1 }), x, FLOOR + 0.014, z);
}

const wave = (x, k) => Math.sin(x * 1.3 + k) * 0.5 + Math.sin(x * 0.47 + k * 2.1) * 0.5;
/** 屋顶积雪：盖过屋脊的一整张厚雪，边缘圆润下坠。 */
function roofSnow(parent, { x0, x1, zc, half, eave, rise, depth = 0.4, cols = 84, rows = 30 }) {
  const pos = [], index = [], reach = half + 0.1;
  for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) {
    const x = x0 + ((x1 - x0) * i) / cols, k = (j / rows) * 2 - 1, z = k * reach;
    const side = Math.sqrt(Math.max(0, 1 - Math.abs(k) ** 14)) * Math.sqrt(Math.max(0, 1 - Math.abs((i / cols) * 2 - 1) ** 60));
    const line = rise * (1 - Math.abs(z) / half), top = depth * (0.85 + 0.16 * wave(x, k > 0 ? 1 : 4) + 0.08 * wave(x * 2.3, z)) * side - 0.55 * depth * Math.exp(-((z / 0.7) ** 2));
    pos.push(x, eave + line + 0.06 + top - (1 - side) * 0.12, zc + z * (1 + 0.012 * wave(x * 1.7, 9) * Math.abs(k) ** 6));
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry().setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return mesh(parent, g, mat(0xe4edf8, { roughness: 1 }));
}
/** 山墙：竖向木板的三角形，正反两面。turn 是朝向。 */
function gable(parent, surface, half, h, x, y, z, turn) {
  const tri = new THREE.Shape();
  tri.moveTo(-half, 0); tri.lineTo(half, 0); tri.lineTo(0, h);
  for (const f of [0, Math.PI]) {
    const g = new THREE.ShapeGeometry(tri), { uv } = g.attributes, s = SIZE[surface.name];
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) / s, uv.getX(i) / s);
    const m = mesh(parent, g, surface, x, y, z);
    m.rotation.y = turn + f;
    m.translateZ(0.05);
  }
}
function icicles(parent, x0, x1, y, z, seed, skip = () => false) {
  const r = rng(seed), ice = mat(0xcfe9f8, { roughness: 0.12 });
  for (let x = x0; x < x1; x += 0.18 + r() * 0.5) {
    const len = 0.12 + r() ** 2 * 0.6;
    if (skip(x)) continue;
    const c = mesh(parent, geo.cone(0.03, 1, 5), ice, x, y - len / 2, z + (r() - 0.5) * 0.06);
    c.scale.set(0.7 + len, len, 0.7 + len);
    c.rotation.x = Math.PI;
  }
}

/** 窗：外侧木框、窗台积雪和百叶，透出暖光；屋里一侧是夜色和窗帘。 */
function windowAt(root, s, x, z, ry, inside) {
  const g = group(root, x, FLOOR + 1.8, z), frame = mat(0x3a2618), pane = glow(0xffc270, 0.9);
  g.rotation.y = ry;
  const cross = (o, face) => {
    for (const k of [-1, 1]) { box(g, 0.1, 1.33, 0.14, frame, k * 0.83, 0, o); box(g, 1.76, 0.1, 0.14, frame, 0, k * 0.63, o); }
    box(g, 0.05, 1.2, 0.07, frame, 0, 0, o); box(g, 1.6, 0.05, 0.07, frame, 0, 0.12, o);
    box(g, 1.6, 1.2, 0.02, face, 0, 0, o - Math.sign(o) * 0.02);
  };
  cross(0.2, pane);
  box(g, 1.96, 0.07, 0.28, frame, 0, -0.7, 0.26);
  const drift = mesh(g, geo.capsule(0.09, 1.6), mat(0xe4edf8, { roughness: 1 }), 0, -0.655, 0.28);
  drift.rotation.z = Math.PI / 2; drift.scale.set(0.55, 1, 1.25);
  for (const k of [-1, 1]) {
    const shutter = group(g, k * 1.13, 0, 0.21);
    slab(shutter, s.old, 0.46, 1.3, 0.05, 0, 0, 0, 'y');
    for (const y of [-0.42, 0.42]) box(shutter, 0.44, 0.08, 0.03, frame, 0, y, 0.035);
  }
  if (!inside) return;
  cross(-0.2, mat(0x0d1a33, { emissive: 0x14294d, emissiveIntensity: 0.5, roughness: 0.08 }));
  const cloth = mat(0xa8977c, { roughness: 1 });
  for (const k of [-1, 1]) for (let i = 0; i < 5; i++) mesh(g, geo.cyl(0.05, 0.062, 1.62, 7), cloth, k * (0.62 + i * 0.078), -0.06, -0.31 - (i % 2) * 0.025);
  const rod = mesh(g, geo.cyl(0.018, 0.018, 2.2, 8), trim(), 0, 0.79, -0.32);
  rod.rotation.z = Math.PI / 2;
}

/** 房梁：每间几道，避开吊灯和楼梯口。 */
const BEAMS = [
  ...[-16.6, -14.4, -11.4, -9.4].map((x) => [x, -13.9, -4.1]), ...[-6.3, -4.1].map((x) => [x, -12.1, -4.1]), ...[-0.4, 1.9, 4.2].map((x) => [x, -13.9, -4.1]),
  ...[7.4, 9.2, 11.7, 13].map((x) => [x, -13.9, -4.1]), ...[7.6, 11.6, 13].map((x) => [x, -25.9, -14.1]), ...[-6.4, -2.6].map((x) => [x, -25.9, -17.1]),
  ...[0.6, 4.4].map((x) => [x, -25.9, -17.1]), ...[-16.4, -14.6, -11.2, -9.4].map((x) => [x, -25.9, -14.1]),
];

export function createShell(root, s) {
  const exterior = group(root);
  for (const w of HOUSE_WALLS) (w.outer ? logWall : innerWall)(root, w.outer ? s.logs : s, w);
  for (const r of ROOMS) slab(root, r.id === 'bath' || r.id === 'kitchen' ? s.tile : s.floor, r.x1 - r.x0, 0.1, r.z1 - r.z0, (r.x0 + r.x1) / 2, FLOOR - 0.045, (r.z0 + r.z1) / 2);
  // 天花板（楼梯口留洞）
  const ceil = (x0, x1, z0, z1) => slab(root, s.panel, x1 - x0, 0.14, z1 - z0, (x0 + x1) / 2, FLOOR + WALL_H + 0.09, (z0 + z1) / 2);
  ceil(HOUSE.x0, HOUSE.x1, HOUSE.z0, STAIRS.z0);
  ceil(HOUSE.x0, HOUSE.x1, STAIRS.z1, HOUSE.z1);
  ceil(HOUSE.x0, STAIRS.x0, STAIRS.z0, STAIRS.z1);
  ceil(STAIRS.x1, HOUSE.x1, STAIRS.z0, STAIRS.z1);
  for (const [x, a, b] of BEAMS) slab(root, s.old, 0.17, 0.2, b - a, x, FLOOR + WALL_H - 0.08, (a + b) / 2, 'z');
  carpet(root, 3.4, 3.8, -4.4, -10.2, rug('#8f3a30', '#e2c9a0', '#2f3f58'));
  carpet(root, 2.8, 2.1, -11.6, -9, rug('#d2c5ae', '#8a5a4a', '#6b7f8a'));

  // 屋顶（人字形）：木板底、封檐板和积雪
  const eave = FLOOR + WALL_H + 0.1, ridge = FLOOR + 9.8, zc = (HOUSE.z0 + HOUSE.z1) / 2, half = (HOUSE.z1 - HOUSE.z0) / 2 + 0.8;
  const rise = ridge - eave, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half), xc = (HOUSE.x0 + HOUSE.x1) / 2, long = HOUSE.x1 - HOUSE.x0 + 1.4;
  for (const k of [-1, 1]) {
    slab(exterior, s.old, long, 0.12, slope, xc, eave + rise / 2, zc + (k * half) / 2).rotation.x = k * ang;
    slab(exterior, s.old, long, 0.24, 0.08, xc, eave - 0.03, zc + k * (half + 0.02));
    for (const x of [xc - long / 2, xc + long / 2]) slab(exterior, s.old, 0.08, 0.3, slope + 0.1, x, eave + rise / 2 + 0.02, zc + (k * half) / 2, 'z').rotation.x = k * ang;
    icicles(exterior, xc - long / 2 + 0.2, xc + long / 2 - 0.2, eave - 0.1, zc + k * (half + 0.05), 40 + k, (x) => k > 0 && Math.abs(x) < 2.4); // 门廊上方不挂
  }
  roofSnow(exterior, { x0: xc - long / 2 - 0.1, x1: xc + long / 2 + 0.1, zc, half, eave, rise });
  for (const x of [HOUSE.x0, HOUSE.x1]) gable(exterior, s.old, half - 0.8, rise - 0.35, x, eave, zc, Math.PI / 2);

  for (const [x, inside] of [[-13, false], [-5, true], [3.4, true], [10, true]]) windowAt(root, s, x, HOUSE.z1, 0, inside);
  for (const x of [-13, -4, 10.9]) windowAt(root, s, x, HOUSE.z0, Math.PI, true);
  windowAt(root, s, HOUSE.x1, -21.9, Math.PI / 2, true);

  // 门廊：圆木立柱、小人字檐、台阶和栏杆
  const porch = group(root, 0, FLOOR, HOUSE.z1);
  for (const k of [-1, 1]) {
    mesh(porch, geo.cyl(0.11, 0.13, 3, 12), s.logs, k * 1.95, 1.45, 1.55);
    slab(porch, s.old, 2.36, 0.08, 1.95, k * 1.08, 3.24, 0.85, 'z').rotation.z = -k * 0.42;
    slab(porch, s.old, 0.17, 2.56, 0.16, k * 1.09, 1.28, 0.19, 'y');
    for (const y of [0.42, 0.82]) { const rail = mesh(porch, geo.cyl(0.035, 0.035, 1.35, 8), trim(), k * 1.95, y, 0.85); rail.rotation.x = Math.PI / 2; }
  }
  slab(porch, s.old, 2.5, 0.2, 0.18, 0, 2.6, 0.2);
  // 门框：盖住门洞两侧的圆木断面，屋里一面也有
  for (const k of [-1, 1]) { slab(porch, s.old, 0.09, 2.5, 0.46, k * 1.05, 1.25, 0, 'y'); slab(porch, s.old, 0.17, 2.56, 0.1, k * 1.09, 1.28, -0.2, 'y'); }
  slab(porch, s.old, 2.5, 0.2, 0.1, 0, 2.6, -0.2);
  slab(porch, s.old, 2.1, 0.07, 0.46, 0, 2.5, 0);
  gable(porch, s.old, 1.92, 0.82, 0, 2.86, 1.55, 0);
  const cross = mesh(porch, geo.cyl(0.09, 0.09, 4.1, 10), s.logs, 0, 2.86, 1.55);
  cross.rotation.z = Math.PI / 2;
  const cap = group(porch, 0, 0, 0.85);
  cap.rotation.y = Math.PI / 2;
  roofSnow(cap, { x0: -1.05, x1: 0.68, zc: 0, half: 2.24, eave: 2.75, rise: 1.0, depth: 0.24, cols: 12, rows: 22 });
  slab(porch, s.old, 4.2, 0.1, 1.75, 0, -0.02, 0.88);
  // 门廊灯：小铁皮灯笼
  const lantern = group(root, 1.5, FLOOR + 2.32, HOUSE.z1 + 0.36), iron = mat(0x20242a, { roughness: 0.5 });
  mesh(lantern, geo.sphere(0.07), glow(0xffb060, 1.6));
  for (const [y, r] of [[0.13, 0.11], [-0.12, 0.1]]) mesh(lantern, geo.cyl(r * 0.8, r, 0.03, 8), iron, 0, y, 0);
  mesh(lantern, geo.cone(0.12, 0.09, 8), iron, 0, 0.19, 0);
  for (let i = 0; i < 4; i++) box(lantern, 0.012, 0.25, 0.012, iron, Math.cos(i * 1.571 + 0.785) * 0.095, 0, Math.sin(i * 1.571 + 0.785) * 0.095);
  box(lantern, 0.02, 0.02, 0.24, iron, 0, 0.24, -0.1);

  // 楼梯：踏板、斜梁、扶手
  const n = 12, run = STAIRS.x1 - STAIRS.x0, up = ATTIC_Y - FLOOR, long2 = Math.hypot(run, up), tilt = -Math.atan2(up, run);
  for (let i = 0; i < n; i++) {
    const x = STAIRS.x1 - ((i + 0.5) * run) / n, y = FLOOR + ((i + 0.75) * up) / n;
    slab(root, s.floor, run / n + 0.06, 0.07, STAIRS.z1 - STAIRS.z0, x, y - 0.035, (STAIRS.z0 + STAIRS.z1) / 2, 'z');
    if (i % 2 === 0) box(root, 0.05, 0.92, 0.05, trim(), x, y + 0.44, STAIRS.z1);
  }
  for (const z of [STAIRS.z0 + 0.06, STAIRS.z1 - 0.04]) slab(root, s.old, long2, 0.24, 0.07, (STAIRS.x0 + STAIRS.x1) / 2, (FLOOR + ATTIC_Y) / 2 - 0.12, z).rotation.z = tilt;
  const rail = mesh(root, geo.cyl(0.04, 0.04, long2, 10), trim(), (STAIRS.x0 + STAIRS.x1) / 2, (FLOOR + ATTIC_Y) / 2 + 0.95, STAIRS.z1);
  rail.rotation.z = tilt + Math.PI / 2;

  // 阁楼
  const aw = ATTIC.x1 - ATTIC.x0, ad = ATTIC.z1 - ATTIC.z0, ax = (ATTIC.x0 + ATTIC.x1) / 2, az = (ATTIC.z0 + ATTIC.z1) / 2;
  slab(root, s.old, aw, 0.1, ad, ax, ATTIC_Y - 0.05, az);
  for (const z of [ATTIC.z0 - 0.1, ATTIC.z1 + 0.1]) slab(root, s.panel, aw, 1.8, 0.12, ax, ATTIC_Y + 0.9, z);
  slab(root, s.panel, 0.12, 1.8, ad, ATTIC.x0 - 0.1, ATTIC_Y + 0.9, az, 'z');
  slab(root, s.panel, 0.1, 1.8, ATTIC.z1 - STAIRS.z1, ATTIC.x1 + 0.06, ATTIC_Y + 0.9, (ATTIC.z1 + STAIRS.z1) / 2, 'z');
  slab(root, s.old, aw + 0.4, 0.1, ad + 0.4, ax, ATTIC_Y + 1.85, az);
  for (const x of [-14.6, -12, -9.4]) slab(root, s.old, 0.14, 0.14, ad, x, ATTIC_Y + 1.74, az, 'z');
  const r = rng(31), dp = [];
  for (let i = 0; i < 260; i++) dp.push(ATTIC.x0 + r() * aw, ATTIC_Y + r() * 2, ATTIC.z0 + r() * ad);
  const dust = new THREE.BufferGeometry();
  dust.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
  root.add(new THREE.Points(dust, new THREE.PointsMaterial({ map: dotTexture(), color: 0xd8c8a8, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false })));
  return exterior;
}

/** 正门与暗门的门扇，挂在各自的门轴上。暗门外表和圆木墙一样。 */
export function createDoors(root, s) {
  const iron = mat(0x23272d, { roughness: 0.45 }), brass = mat(0xd8b060, { metalness: 0.4, roughness: 0.25 });
  const front = group(root, FRONT_DOOR.x0, FLOOR, FRONT_DOOR.z);
  slab(front, s.old, 2, 2.44, 0.1, 1, 1.22, 0, 'y');
  for (const y of [0.35, 1.22, 2.1]) for (const k of [-1, 1]) box(front, 1.7, 0.11, 0.02, iron, 0.9, y, k * 0.058);
  for (const k of [-1, 1]) { mesh(front, geo.sphere(0.055), brass, 1.78, 1.12, k * 0.12); mesh(front, geo.cyl(0.02, 0.02, 0.1, 8), brass, 1.78, 1.12, k * 0.07).rotation.x = Math.PI / 2; }
  // 门上的冬青花环
  const wreath = group(front, 1, 1.68, 0.1), leaf = mat(0x2c5a3a, { roughness: 0.9 }), r = rng(17);
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, c = mesh(wreath, geo.cone(0.05, 0.16, 5), leaf, Math.cos(a) * (0.23 + r() * 0.05), Math.sin(a) * (0.23 + r() * 0.05), r() * 0.04); c.rotation.set(r() * 0.8, 0, a + r() * 1.6 - 0.8); }
  for (let i = 0; i < 9; i++) mesh(wreath, geo.sphere(0.024, 8, 6), mat(0xc42a2a, { roughness: 0.3 }), Math.cos(i * 0.7) * 0.25, Math.sin(i * 0.7) * 0.25, 0.07);
  const secret = group(root, SECRET_DOOR.x, FLOOR, SECRET_DOOR.z0);
  for (let i = 0; i < 8; i++) log(secret, s.logs, 'z', 0.008, 1.992, 0, i * PITCH, LOG_R - 0.004);
  box(secret, 0.03, 0.12, 0.03, mat(0x4a3a28), 0.19, 1.1, 1.8);
  // 门缝里透出玻璃通道的蓝光，细看才发现
  for (const z of [0.012, 1.988]) box(secret, 0.01, 2.44, 0.016, glow(0x144258, 0.7), 0.17, 1.24, z);
  box(secret, 0.01, 0.016, 1.98, glow(0x144258, 0.7), 0.17, 2.46, 1);
  return { front, secret };
}
