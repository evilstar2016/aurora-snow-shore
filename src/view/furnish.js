// 木屋家具：把 home.glb 里的模型按 layout 摆好，再配上书、瓶罐、泡沫这些小物件。
import * as THREE from 'three';
import { FLOOR, WALL_H, FURNITURE, ROOMS, ATTIC_Y } from '../core/layout.js';
import { rng } from '../core/math.js';
import { geo, mat, glow, mesh, box, group, canvasTexture } from './kit.js';
import { merge } from './batch.js';
import { slab } from './shell.js';

/** 按房间分区，阁楼单独一区。 */
export const roomAt = ({ x, y, z }) => (y > ATTIC_Y - 0.3 ? 'attic' : ROOMS.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)?.id ?? '');

export const LAMPS = [['living', -2, -9], ['master', -13, -9], ['guest', -4.5, -21.5], ['dining', 10.4, -9], ['kitchen', 10, -20], ['bath', 2.5, -21.5], ['play', -13, -20]];
/** 灶上煮锅的位置（相对灶台），蒸汽也从这里冒出。 */
export const POT = { x: -0.61, z: -0.04 };

const BOOKS = [0x9b3d54, 0x2f5d7c, 0x8a6a2f, 0x3b6b4f, 0xc8b89a, 0x5a4a7a];
const metal = () => mat(0xb9c0c8, { metalness: 0.4, roughness: 0.3 });

/** 一排书：有高有矮，偶尔斜靠一本、留一段空位。 */
function books(g, r, x0, x1, y, z, tall, depth) {
  for (let x = x0; x < x1;) {
    if (r() < 0.12) { x += 0.05 + r() * 0.12; continue; }
    const w = 0.03 + r() * 0.035, h = tall * (0.62 + r() * 0.33);
    const b = box(g, w, h, depth * (0.72 + r() * 0.2), mat(BOOKS[Math.floor(r() * BOOKS.length)], { roughness: 0.9 }), x + w / 2, y + h / 2, z);
    if (r() < 0.08) { b.rotation.z = -0.16; x += 0.05; }
    x += w + 0.004;
  }
}

export function cooker(g) {
  mesh(g, geo.cyl(0.19, 0.17, 0.17, 20, true), mat(0xb9c0c8, { metalness: 0.4, roughness: 0.3, side: 2 }), POT.x, 1.03, POT.z);
  mesh(g, geo.cyl(0.175, 0.175, 0.02, 20), mat(0x6a6e75, { metalness: 0.4 }), POT.x, 0.97, POT.z);
  for (const s of [-1, 1]) box(g, 0.09, 0.02, 0.035, mat(0x222222), POT.x + s * 0.22, 1.08, POT.z);
}

/** 泡沫：起伏的一整片加上零星大泡，盖住水面以下。边缘收进浴缸内壁。 */
export function foam(w, d) {
  const r = rng(8), A = 44, R = 9, pos = [0, 0.05, 0], index = [];
  const bump = (x, z) => 0.028 * (Math.sin(x * 9 + 1) * Math.sin(z * 11) + Math.sin(x * 21 + z * 6) * 0.6 + Math.sin(z * 27 - x * 8) * 0.5);
  for (let j = 1; j <= R; j++) for (let i = 0; i < A; i++) {
    const a = (i / A) * 6.283, c = Math.cos(a), s = Math.sin(a), k = j / R;
    // 圆角长方形，和浴缸内壁的形状一致
    const m = 1 / (Math.abs(c) ** 2.6 + Math.abs(s) ** 2.6) ** (1 / 2.6), x = c * m * k * w / 2, z = s * m * k * d / 2;
    pos.push(x, j === R ? -0.03 : 0.045 + bump(x, z) + r() * 0.012, z);
  }
  const at = (j, i) => (j === 0 ? 0 : 1 + (j - 1) * A + (i % A));
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) {
    if (j) index.push(at(j, i), at(j, i + 1), at(j + 1, i));
    index.push(at(j, i + 1), at(j + 1, i + 1), at(j + 1, i));
  }
  const sheet = new THREE.BufferGeometry().setIndex(index);
  sheet.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  sheet.computeVertexNormals();
  const g = group(null), white = mat(0xf7fbff, { roughness: 1 });
  mesh(g, sheet, white);
  for (let i = 0; i < 46; i++) {
    const a = r() * 6.283, k = Math.sqrt(r()) * 0.82, s = 0.45 + r() * 0.9;
    mesh(g, geo.sphere(0.06, 7, 5), white, Math.cos(a) * k * w / 2 * 0.95, 0.05 + r() * 0.03, Math.sin(a) * k * d / 2 * 0.95).scale.set(s, s * 0.8, s);
  }
  return g;
}

/** 街机屏幕上的待机画面。 */
const arcadeScreen = () => canvasTexture(96, 80, (x) => {
  x.fillStyle = '#071024'; x.fillRect(0, 0, 96, 80);
  const r = rng(12);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(200,225,255,${0.3 + r() * 0.6})`; x.fillRect(Math.floor(r() * 96), Math.floor(r() * 80), 1, 1); }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
    x.fillStyle = ['#5af0c8', '#ff8fd0', '#ffd24a'][row];
    const X = 10 + i * 13, Y = 14 + row * 11;
    x.fillRect(X + 1, Y, 6, 5); x.fillRect(X, Y + 2, 8, 2); x.fillRect(X + 1, Y + 6, 1, 1); x.fillRect(X + 6, Y + 6, 1, 1);
  }
  x.fillStyle = '#7ef0ff'; x.fillRect(44, 66, 9, 3); x.fillRect(47, 63, 3, 3);
  x.fillStyle = '#fff'; x.fillRect(48, 52, 1, 5);
});

// 每种家具怎么摆：put(模型名, x, y, z, 朝向, 缩放)，坐标相对 layout 里的位置
const PLACE = {
  fireplace(put, g, { stone }) {
    put('fireplace', -0.1);
    slab(g, stone, 0.55, WALL_H - 2.42, 1.7, 0.12, (WALL_H + 2.42) / 2, 0, 'z');
  },
  sofa(put) { put('sofa'); },
  coffeeTable(put, g) {
    put('coffeeTable');
    box(g, 0.2, 0.03, 0.27, mat(0x2f5d7c), 0.08, 0.445, -0.3).rotation.y = 0.3;
    box(g, 0.18, 0.025, 0.25, mat(0xc8b89a), 0.07, 0.472, -0.31).rotation.y = -0.15;
  },
  tvStand(put) { put('tvStand'); },
  catHouse(put, g) {
    put('catHouse');
    mesh(g, geo.torus(0.34, 0.1), mat(0xb5655a, { roughness: 1 }), 0, 0.17, 0).rotation.x = Math.PI / 2;
    mesh(g, geo.cyl(0.34, 0.34, 0.05, 20), mat(0xe2c9ae, { roughness: 1 }), 0, 0.12, 0);
  },
  diningTable(put, g) {
    put('diningTable');
    mesh(g, geo.cyl(0.055, 0.075, 0.2, 14), mat(0xd7e4ea, { roughness: 0.25 }), 1, 0.92, 0);
    for (const [x, z, a] of [[0.03, 0.02, 0.3], [-0.04, 0, -0.35], [0, -0.03, 0.05]]) {
      const s = mesh(g, geo.cyl(0.005, 0.005, 0.34, 5), mat(0x3f6b3f), 1 + x * 1.5, 1.14, z * 1.5);
      s.rotation.z = a;
      mesh(g, geo.sphere(0.035, 8, 6), mat([0xe8a0a8, 0xf3efe0, 0xd8667a][Math.round(a * 3) + 1] ?? 0xf3efe0), 1 + x * 1.5 - Math.sin(a) * 0.17, 1.31, z * 1.5);
    }
  },
  chair(put, g, s, o) { put('chair', 0, 0, 0, o.face); },
  drinkCabinet(put, g) {
    put('drinkCabinet', 0.13);
    const r = rng(21), colors = [0x5a2d1a, 0x2f5a3a, 0xc77f2a, 0x8a2440, 0x9fd8c8, 0xf0e8d8];
    for (const y of [0.81, 1.1, 1.45]) for (const c of [-0.5, 0.5]) for (let i = 0; i < 4; i++) {
      const m = mat(colors[Math.floor(r() * colors.length)], { roughness: 0.18 }), z = c - 0.28 + i * 0.185, h = 0.13 + r() * 0.04, x = 0.05 + r() * 0.06;
      mesh(g, geo.cyl(0.042, 0.042, 1, 9), m, x, y + h / 2, z).scale.y = h;
      mesh(g, geo.cyl(0.014, 0.04, 0.09, 8), m, x, y + h + 0.043, z);
    }
  },
  counter(put, g) {
    put('counter', 0.05);
    [0xc4503f, 0xe0b04a, 0x6b8fb5].forEach((c, i) => {
      mesh(g, geo.cyl(0.085, 0.075, 0.17, 14), mat(c, { roughness: 0.35 }), 0.24, 1.015, 0.35 + i * 0.24);
      mesh(g, geo.cyl(0.088, 0.088, 0.025, 14), mat(0x8a6240), 0.24, 1.11, 0.35 + i * 0.24);
    });
    box(g, 0.32, 0.03, 0.5, mat(0x9c6b43), -0.05, 0.945, 1.75).rotation.y = 0.12;
    mesh(g, geo.sphere(0.06, 10, 8), mat(0xd9562c, { roughness: 0.4 }), -0.05, 1.01, 1.68);
    mesh(g, geo.sphere(0.055, 10, 8), mat(0x7fa05a, { roughness: 0.5 }), 0.03, 1.005, 1.84);
  },
  stove(put, g) {
    put('stove', -0.4, 0, -0.09);
    put('hood', -0.4, WALL_H - 1.02, -0.15);
    for (const x of [0.21, 0.61]) put('sideShelf', x, 0, -0.05);
    cooker(g);
  },
  pantry(put, g, { old }) { pantry(g, old); },
  bedBig(put, g) { put('bedBig'); box(g, 2.5, 0.17, 2.2, mat(0x2a1a12), 0.1, 0.085, 0); },
  bedSmall(put) { put('bedSmall'); },
  nightstand(put, g, s, o) {
    put('nightstand', 0, 0, 0, o.x < -10 ? Math.PI / 2 : 0);
    mesh(g, geo.cyl(0.1, 0.11, 0.025, 18), metal(), 0, 0.575, 0);
    mesh(g, geo.cyl(0.03, 0.055, 0.2, 14), mat(0x6f8f9a, { roughness: 0.3 }), 0, 0.68, 0);
    mesh(g, geo.cyl(0.105, 0.17, 0.2, 24, true), mat(0xffd59a, { emissive: 0xffd59a, emissiveIntensity: 0.55, side: 2 }), 0, 0.87, 0);
  },
  wardrobe(put) { for (const x of [-0.65, 0.65]) put('wardrobe', x, 0, 0.09); },
  readingChair(put, g, s, o) { put('readingChair', 0, 0, 0, o.face); },
  bookshelf(put, g) {
    put('bookshelf', 0, 0, 0.13);
    const r = rng(140);
    for (const [y, h] of [[0.13, 0.25], [0.4, 0.26], [0.69, 0.24], [0.96, 0.31], [1.31, 0.33]]) books(g, r, -0.58, 0.56, y, 0.1, h, 0.36);
  },
  dresser(put, g) {
    put('dresser', 0.13);
    box(g, 0.02, 0.26, 0.2, mat(0x9c6b43), 0.2, 1.13, -0.4).rotation.set(0, 0.5, 0.15);
  },
  bathtub(put, g) { put('bathtub'); const f = foam(2.02, 0.92); f.position.y = 0.55; g.add(f); },
  toilet(put) { put('toilet', 0, 0, -0.3); },
  sink(put) { for (const z of [-0.305, 0.305]) put('sink', -0.08, 0, z); },
  vanity(put, g) {
    put('vanity', 0.08);
    for (let i = 0; i < 5; i++) {
      const h = 0.09 + (i % 3) * 0.035, m = mat([0xd9627a, 0xf2b6c0, 0x9b3d54, 0xe8d29a, 0x6b8fb5][i], { roughness: 0.2 });
      mesh(g, geo.cyl(0.03, 0.034, 1, 12), m, 0.05 + (i % 2) * 0.09, 0.87 + h / 2, -0.42 + i * 0.17).scale.y = h;
      mesh(g, geo.cyl(0.014, 0.018, 0.035, 10), mat(0xd8b060, { metalness: 0.4, roughness: 0.3 }), 0.05 + (i % 2) * 0.09, 0.885 + h, -0.42 + i * 0.17);
    }
  },
  cardTable(put, g) {
    put('cardTable');
    mesh(g, geo.cyl(0.7, 0.7, 0.012, 40), mat(0x1f6b45, { roughness: 1 }), 0, 0.805, 0);
    for (let i = 0; i < 5; i++) box(g, 0.13, 0.004, 0.19, mat(0xfafafa), -0.33 + i * 0.16, 0.814 + i * 0.0006, 0.15 - Math.abs(i - 2) * 0.03).rotation.y = (2 - i) * 0.14;
    box(g, 0.13, 0.05, 0.19, mat(0x9b3d54), 0.05, 0.836, -0.25).rotation.y = 0.2;
  },
  arcade(put, g) {
    put('arcade', 0, 0, -0.09);
    const s = mesh(g, new THREE.PlaneGeometry(0.5, 0.41), new THREE.MeshBasicMaterial({ map: arcadeScreen(), toneMapped: false }), 0, 1.172, -0.058);
    s.rotation.x = -0.15;
  },
  crate(put, g, s, o) {
    const k = o.w / 1.2;
    for (const [x, y, z, a] of [[0, 0, -0.3, 0.02], [0, 0, 0.3, -0.03], ...(o.h > 0.8 ? [[0.02, 1, -0.28, -0.05], [-0.03, 1, 0.3, 0.06]] : [[0.02, 1, 0.02, 0.2]])]) put('crate', x * k, y * 0.462 * k, z * k, a, k);
  },
  toyShelf(put) { put('toyShelf'); },
  bowlingLane(put, g, { panel }) {
    slab(g, panel, 6.4, 0.06, 1.4, 0, 0.03, 0);
    for (let i = 0; i < 7; i++) box(g, 6.38, 0.002, 0.004, mat(0x9c7440), 0, 0.0605, -0.6 + i * 0.2);
    for (let i = 0; i < 5; i++) { // 瞄准箭头，压平贴在球道上
      const a = mesh(g, geo.cone(0.05, 0.18, 3), mat(0x7a3a24), 0.9 - Math.abs(i - 2) * -0.12, 0.061, -0.4 + i * 0.2);
      a.scale.x = 0.04; a.rotation.z = Math.PI / 2;
    }
    for (const z of [-0.78, 0.78]) box(g, 6.4, 0.14, 0.12, mat(0x4a3326), 0, 0.07, z);
  },
};

/** 食品柜：厚实的木架，食材按格子分放。 */
function pantry(g, old) {
  const dark = mat(0x4a3326);
  slab(g, old, 0.06, 2.2, 2.6, -0.47, 1.1, 0, 'y');
  for (const z of [-1.27, -0.43, 0.43, 1.27]) slab(g, old, 0.86, 2.2, 0.06, -0.04, 1.1, z, 'y');
  for (const y of [0.05, 0.4, 1.2, 1.75, 2.17]) slab(g, old, 0.9, 0.05, 2.62, -0.03, y, 0, 'z');
  const colors = [0x58a83e, 0x9fb6c6, 0x8a5a38, 0xf3efe0, 0xe8d29a, 0xf6e6cc], r = rng(9);
  for (let s = 0; s < 6; s++) {
    const y = s < 3 ? 0.43 : 1.23, z = -0.85 + (s % 3) * 0.85;
    // 每格一个浅木箱，装着食材
    for (const k of [-1, 1]) { box(g, 0.5, 0.14, 0.02, dark, 0.08, y + 0.07, z + k * 0.32); box(g, 0.02, 0.14, 0.64, dark, 0.08 + k * 0.25, y + 0.07, z); }
    for (let i = 0; i < 12; i++) mesh(g, geo.sphere(0.075, 10, 8), mat(colors[s], { roughness: 0.6 }), -0.09 + (i % 3) * 0.17, y + (i > 8 ? 0.19 : 0.1) + r() * 0.02, z - 0.22 + Math.floor(i / 3) * 0.145).scale.set(0.9 + r() * 0.25, 0.85 + r() * 0.2, 0.9 + r() * 0.25);
  }
  for (let i = 0; i < 7; i++) mesh(g, geo.cyl(0.07, 0.07, 0.2, 12), mat([0xc9862a, 0x9b3d2e, 0xe8d29a][i % 3], { roughness: 0.25 }), 0.12, 1.88, -1.08 + i * 0.36);
}

/**
 * 摆好整屋家具，返回还没放进场景的分组。每摆完一间就让出主线程。
 * 吊灯的灯罩、球瓶要单独控制，几何体另外交出去。
 */
export async function furnish(pick, surfaces, pause) {
  const root = group(null), rooms = new Map();
  const room = (at) => { const k = roomAt(at); if (!rooms.has(k)) rooms.set(k, group(root)); return rooms.get(k); };
  for (const o of FURNITURE) {
    const g = group(room(o), o.x, o.y, o.z);
    const put = (name, x = 0, y = 0, z = 0, yaw = 0, scale = 1) => {
      const { geometry, material } = pick(name), m = mesh(g, geometry, material, x, y, z);
      m.rotation.y = yaw;
      m.scale.setScalar(scale);
    };
    PLACE[o.type](put, g, surfaces, o);
    await pause();
  }
  for (const [, x, z] of LAMPS) { const { geometry, material } = pick('lamp'); mesh(room({ x, y: FLOOR + 3, z }), geometry, material, x, FLOOR + WALL_H - 0.42, z); }
  { const { geometry, material } = pick('crate'), m = mesh(room({ x: -9.2, y: ATTIC_Y, z: -8.5 }), geometry, material, -9.2, ATTIC_Y, -8.6); m.scale.setScalar(0.8); m.rotation.y = 0.12; }
  for (const g of rooms.values()) {
    merge(g);
    g.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); // 都在屋里，不必参与投影
    await pause();
  }
  return { root, pin: pick('pin'), globe: geo.sphere(0.15, 20, 14), globeY: FLOOR + WALL_H - 0.51 };
}
