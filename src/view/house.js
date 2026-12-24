import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import {
  FLOOR, WALL_H, ATTIC_Y, HOUSE, ROOMS, HOUSE_WALLS, FURNITURE, STAIRS, ATTIC, FRONT_DOOR, SECRET_DOOR,
  SWITCHES, TABLES, TVS, SEATS,
} from '../core/layout.js';
import { wallSegments } from '../core/collision.js';
import { LANE } from '../core/games.js';
import { rng, damp } from '../core/math.js';
import { geo, mat, glow, mesh, box, group, noiseTexture, dotTexture } from './kit.js';
import { makeServing } from './food.js';
import { SHOWS } from './shows.js';
import { markShadows, merge } from './batch.js';

const textured = (base, vary, repeat, streak, extra = {}) =>
  new THREE.MeshStandardMaterial({ map: noiseTexture(base, vary, 128, repeat, streak), roughness: 0.85, ...extra });

const wood = () => mat(0x7a5236);
const dark = () => mat(0x4a3326);
const linen = () => mat(0xe9e0d0);

function legs(g, w, d, h, m) {
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, 0.1, h, 0.1, m, x * (w / 2 - 0.08), h / 2, z * (d / 2 - 0.08));
}

const BUILD = {
  fireplace() {},
  sofa(g) {
    const fabric = mat(0x4d6b7c, { roughness: 1 });
    box(g, 1.1, 0.45, 3, fabric, 0, 0.23, 0);
    box(g, 0.3, 0.6, 3, fabric, 0.42, 0.72, 0);
    for (const z of [-1.4, 1.4]) box(g, 1.1, 0.3, 0.22, fabric, 0, 0.6, z);
    for (const z of [-0.85, 0, 0.85]) box(g, 0.72, 0.1, 0.8, mat(0x5f8294), -0.12, 0.5, z);
    box(g, 0.14, 0.34, 0.4, mat(0xd9784a), 0.22, 0.72, -0.9);
  },
  coffeeTable(g) { box(g, 0.8, 0.08, 1.4, wood(), 0, 0.41, 0); legs(g, 0.8, 1.4, 0.4, dark()); },
  tvStand(g) { box(g, 0.5, 0.5, 2.5, dark(), 0, 0.25, 0); for (const z of [-0.6, 0.6]) box(g, 0.02, 0.28, 1, wood(), 0.26, 0.26, z); },
  catHouse(g) {
    box(g, 1.1, 0.12, 1.1, mat(0xc9a27a), 0, 0.06, 0);
    mesh(g, geo.torus(0.4, 0.13), mat(0xd98a6a, { roughness: 1 }), 0, 0.18, 0).rotation.x = Math.PI / 2;
    for (const x of [-0.5, 0.5]) box(g, 0.08, 0.9, 0.08, wood(), x, 0.45, -0.5);
    const roof = mesh(g, geo.cone(0.85, 0.35, 4), mat(0x8c5b44), 0, 1.05, -0.2);
    roof.rotation.y = Math.PI / 4;
  },
  diningTable(g) {
    box(g, 2.6, 0.08, 1.4, wood(), 0, 0.78, 0); legs(g, 2.6, 1.4, 0.76, dark());
    mesh(g, geo.cyl(0.06, 0.08, 0.18, 10), mat(0xd7e4ea), 1, 0.91, 0);
  },
  chair(g, o) {
    const back = Math.cos(o.face) > 0 ? -1 : 1;
    box(g, 0.55, 0.08, 0.55, wood(), 0, 0.46, 0); legs(g, 0.55, 0.55, 0.44, dark());
    box(g, 0.55, 0.6, 0.07, wood(), 0, 0.8, back * 0.25);
  },
  drinkCabinet(g) {
    box(g, 0.7, 1.9, 2, dark(), 0, 0.95, 0);
    for (let s = 0; s < 3; s++) {
      box(g, 0.04, 0.03, 1.9, wood(), -0.36, 0.7 + s * 0.42, 0);
      for (let i = 0; i < 6; i++) mesh(g, geo.cyl(0.07, 0.07, 0.26, 10), mat([0x6b3a22, 0xf6efe2, 0xff9a1f, 0xb0264f, 0x9fe8cf][(i + s) % 5], { roughness: 0.2 }), -0.4, 0.85 + s * 0.42, -0.75 + i * 0.3);
    }
  },
  counter(g) {
    box(g, 1, 0.88, 6, mat(0x5f7a6a), 0, 0.44, 0); box(g, 1.1, 0.07, 6.1, mat(0xd8d2c4, { roughness: 0.3 }), 0, 0.92, 0);
    for (let i = 0; i < 4; i++) mesh(g, geo.cyl(0.13, 0.11, 0.2, 12), mat([0xc4503f, 0xe0b04a, 0x6b8fb5, 0x7fa05a][i]), 0.1, 1.06, -1.8 + i * 1.1);
    box(g, 0.5, 0.04, 0.8, wood(), -0.1, 0.98, 2.3);
  },
  stove(g) {
    box(g, 1.6, 0.9, 1, mat(0x30343a, { metalness: 0.5, roughness: 0.4 }), 0, 0.45, 0);
    box(g, 1.2, 0.5, 0.02, mat(0x17191d), 0, 0.42, 0.51);
    for (const x of [-0.4, 0.4]) mesh(g, geo.torus(0.18, 0.025), mat(0x111111), x, 0.92, 0.05).rotation.x = Math.PI / 2;
    mesh(g, geo.cyl(0.23, 0.2, 0.2, 18, true), mat(0xb9c0c8, { metalness: 0.8, roughness: 0.3, side: 2 }), -0.4, 1.04, 0.05);
    mesh(g, geo.cyl(0.2, 0.2, 0.02, 18), mat(0x6a6e75, { metalness: 0.7 }), -0.4, 0.95, 0.05);
    box(g, 0.3, 0.03, 0.04, mat(0x222222), -0.75, 1.1, 0.05);
    box(g, 1.4, 0.5, 0.7, mat(0x9aa0a8, { metalness: 0.7, roughness: 0.3 }), 0, 2.6, -0.1);
  },
  pantry(g) {
    box(g, 0.9, 2.2, 2.6, wood(), -0.05, 1.1, 0);
    const colors = [0x58a83e, 0x9fb6c6, 0x8a5a38, 0xf3efe0, 0xe8d29a, 0xf6e6cc];
    for (let s = 0; s < 6; s++) {
      const y = s < 3 ? 0.6 : 1.4, z = -0.85 + (s % 3) * 0.85;
      box(g, 0.1, 0.05, 0.75, dark(), 0.45, y - 0.2, z);
      for (let i = 0; i < 4; i++) mesh(g, geo.sphere(0.1, 8, 6), mat(colors[s]), 0.5, y - 0.07 + (i > 1 ? 0.13 : 0), z - 0.15 + (i % 2) * 0.3);
    }
  },
  bedBig(g, o) { bed(g, o, 0x8a4b5c, 'x'); },
  bedSmall(g, o) { bed(g, o, 0x4f7a6a, 'z'); },
  nightstand(g) {
    box(g, 0.7, 0.55, 0.7, wood(), 0, 0.28, 0);
    mesh(g, geo.cyl(0.03, 0.08, 0.26, 8), dark(), 0, 0.69, 0);
    mesh(g, geo.cyl(0.12, 0.18, 0.22, 14, true), glow(0xffd59a, 0.55), 0, 0.9, 0);
  },
  wardrobe(g) {
    box(g, 2.6, 2.4, 0.8, dark(), 0, 1.2, 0);
    for (const x of [-0.65, 0.65]) box(g, 1.2, 2.2, 0.03, wood(), x, 1.2, -0.41);
    for (const x of [-0.12, 0.12]) box(g, 0.04, 0.3, 0.04, mat(0xd8b060, { metalness: 0.8 }), x, 1.2, -0.45);
  },
  readingChair(g) {
    box(g, 0.9, 0.4, 0.9, mat(0xb5655a, { roughness: 1 }), 0, 0.2, 0);
    const back = box(g, 0.9, 0.8, 0.22, mat(0xb5655a, { roughness: 1 }), 0.25, 0.7, -0.25);
    back.rotation.y = -Math.PI / 4;
  },
  bookshelf(g) { shelf(g, 1.4, 2, 0.5, dark()); },
  dresser(g) { box(g, 0.7, 1, 1.6, wood(), 0, 0.5, 0); for (const y of [0.25, 0.55, 0.85]) box(g, 0.02, 0.04, 0.5, dark(), -0.36, y, 0); },
  bathtub(g) { tub(g, 2.6, 1.6, mat(0xf6f8fa, { roughness: 0.15 })); },
  toilet(g) {
    const white = mat(0xf7f8f8, { roughness: 0.12 });
    mesh(g, geo.cyl(0.26, 0.2, 0.42, 16), white, 0, 0.21, 0.1);
    mesh(g, geo.torus(0.22, 0.06), white, 0, 0.45, 0.1).rotation.x = Math.PI / 2;
    box(g, 0.6, 0.7, 0.24, white, 0, 0.6, -0.32);
  },
  sink(g) {
    box(g, 0.7, 0.82, 1.2, wood(), 0, 0.41, 0);
    box(g, 0.75, 0.1, 1.25, mat(0xf4f6f8, { roughness: 0.15 }), 0, 0.87, 0);
    mesh(g, geo.cyl(0.24, 0.2, 0.04, 18), mat(0xb8d8e8, { roughness: 0.05 }), 0, 0.93, 0);
    box(g, 0.08, 0.22, 0.06, mat(0xd0d6de, { metalness: 0.9, roughness: 0.2 }), -0.27, 1.02, 0);
  },
  vanity(g) {
    box(g, 0.7, 0.85, 1.4, linen(), 0, 0.43, 0);
    for (let i = 0; i < 5; i++) mesh(g, geo.cyl(0.035, 0.035, 0.12 + (i % 3) * 0.04, 8), mat([0xd9627a, 0xf2b6c0, 0x9b3d54, 0xe8d29a, 0x6b8fb5][i]), -0.1, 0.95, -0.4 + i * 0.18);
  },
  bowlingLane(g) {
    box(g, 6.4, 0.06, 1.4, mat(0xd7a868, { roughness: 0.25 }), 0, 0.03, 0);
    for (const z of [-0.78, 0.78]) box(g, 6.4, 0.14, 0.12, dark(), 0, 0.07, z);
  },
  cardTable(g) {
    mesh(g, geo.cyl(0.85, 0.85, 0.08, 24), mat(0x1f6b45, { roughness: 1 }), 0, 0.78, 0);
    mesh(g, geo.cyl(0.08, 0.3, 0.76, 10), dark(), 0, 0.38, 0);
    for (let i = 0; i < 5; i++) box(g, 0.14, 0.005, 0.2, mat(0xfafafa), -0.35 + i * 0.17, 0.825, 0.15).rotation.y = (i - 2) * 0.15;
  },
  arcade(g) {
    box(g, 1.1, 1.9, 0.9, mat(0x3b2a78), 0, 0.95, 0);
    box(g, 0.85, 0.6, 0.03, glow(0x3ad0ff, 0.7), 0, 1.35, 0.46);
    box(g, 0.9, 0.1, 0.35, mat(0x222233), 0, 0.92, 0.55);
    mesh(g, geo.sphere(0.06), glow(0xff4060, 0.8), -0.2, 1.05, 0.58);
    for (const x of [0.15, 0.33]) mesh(g, geo.cyl(0.05, 0.05, 0.05, 10), glow(0xffd040, 0.8), x, 0.99, 0.6);
  },
  crate(g, o) {
    box(g, o.w, o.h, o.d, mat(0x8a6a45), 0, o.h / 2, 0);
    box(g, o.w + 0.02, 0.06, o.d + 0.02, mat(0x9a9488, { transparent: true, opacity: 0.75 }), 0, o.h + 0.01, 0);
  },
  toyShelf(g) {
    box(g, 2.2, 0.08, 0.6, wood(), 0, 0.62, 0); legs(g, 2.2, 0.6, 0.6, dark());
  },
};

function bed(g, o, color, axis) {
  const w = o.w, d = o.d;
  box(g, w, 0.32, d, dark(), 0, 0.18, 0);
  box(g, w - 0.1, 0.22, d - 0.1, linen(), 0, 0.43, 0);
  if (axis === 'x') {
    box(g, 0.16, 1.1, d, dark(), -w / 2, 0.55, 0);
    box(g, w * 0.62, 0.1, d - 0.04, mat(color, { roughness: 1 }), w * 0.18, 0.56, 0);
    for (const z of [-0.55, 0.55]) box(g, 0.55, 0.16, 0.8, mat(0xfbf8f0), -w / 2 + 0.45, 0.62, z);
  } else {
    box(g, w, 1, 0.14, dark(), 0, 0.5, -d / 2);
    box(g, w - 0.04, 0.1, d * 0.62, mat(color, { roughness: 1 }), 0, 0.56, d * 0.18);
    box(g, 0.9, 0.15, 0.5, mat(0xfbf8f0), 0, 0.61, -d / 2 + 0.4);
  }
}

function shelf(g, w, h, d, m) {
  box(g, w, h, d * 0.2, m, 0, h / 2, d * 0.4);
  for (let s = 0; s <= 3; s++) box(g, w, 0.05, d, m, 0, 0.1 + s * (h - 0.2) / 3, 0);
  const r = rng(Math.round(w * 100));
  for (let s = 0; s < 3; s++)
    for (let x = -w / 2 + 0.1; x < w / 2 - 0.1; x += 0.09)
      box(g, 0.065, 0.28 + r() * 0.15, d * 0.6, mat([0x9b3d54, 0x2f5d7c, 0x8a6a2f, 0x3b6b4f, 0xc8b89a][Math.floor(r() * 5)]), x, 0.29 + s * (h - 0.2) / 3, -0.05);
}

export function tub(g, w, d, m, water = 0xa8dcec) {
  box(g, w, 0.12, d, m, 0, 0.06, 0);
  for (const z of [-1, 1]) box(g, w, 0.62, 0.12, m, 0, 0.38, z * (d / 2 - 0.06));
  for (const x of [-1, 1]) box(g, 0.12, 0.62, d, m, x * (w / 2 - 0.06), 0.38, 0);
  box(g, w - 0.24, 0.04, d - 0.24, mat(water, { transparent: true, opacity: 0.55, roughness: 0.05 }), 0, 0.52, 0);
  // 浓密泡沫：遮住水面以下
  const r = rng(8), foam = mat(0xffffff, { roughness: 1 });
  for (let i = 0; i < 260; i++) mesh(g, geo.sphere(0.07, 8, 6), foam, (r() - 0.5) * (w - 0.35), 0.54 + r() * 0.04, (r() - 0.5) * (d - 0.35)).scale.set(0.6 + r() * 0.8, 0.45 + r() * 0.4, 0.6 + r() * 0.8);
}

function fireplace(root, still) {
  const g = group(still, 5.55, FLOOR, -6.2), fire = group(root, 5.55, FLOOR, -6.2);
  const stone = textured('#6d6a68', ['#8a8683', '#4f4c4b', '#9a928a'], 2);
  for (const z of [-0.95, 0.95]) box(g, 0.8, 1.2, 0.45, stone, 0, 0.6, z);
  box(g, 0.95, 0.22, 2.55, stone, -0.05, 1.31, 0);
  box(g, 0.1, 1.2, 1.5, mat(0x1a1210), 0.34, 0.6, 0);
  box(g, 0.5, WALL_H - 1.4, 1.5, stone, 0.15, 1.4 + (WALL_H - 1.4) / 2, 0);
  box(g, 0.9, 0.08, 1.5, mat(0x2a2422), -0.05, 0.04, 0);
  const log = mat(0x3d2517);
  for (const [z, y, a] of [[-0.18, 0.16, 0.4], [0.18, 0.16, -0.4], [0, 0.28, 0.05]]) {
    const l = mesh(g, geo.cyl(0.09, 0.09, 0.85, 8), log, 0, y, z);
    l.rotation.set(Math.PI / 2, 0, a);
  }
  const embers = [];
  const r = rng(12);
  for (let i = 0; i < 22; i++) embers.push(mesh(fire, geo.sphere(0.035, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff5a12 }), (r() - 0.5) * 0.45, 0.1, (r() - 0.5) * 0.9));
  const flames = [];
  for (let i = 0; i < 9; i++) {
    const f = mesh(fire, geo.cone(0.13, 0.55, 7), new THREE.MeshBasicMaterial({ color: [0xff4a0a, 0xff8c14, 0xffd24a][i % 3], transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }), (r() - 0.5) * 0.25, 0.45, -0.34 + (i % 5) * 0.17);
    f.scale.setScalar(i % 3 === 2 ? 0.6 : 1);
    flames.push(f);
  }
  return (t) => {
    flames.forEach((f, i) => {
      const k = 0.7 + 0.3 * Math.sin(t * 11 + i * 2.3) + 0.2 * Math.sin(t * 23 + i * 5);
      const s = i % 3 === 2 ? 0.6 : 1;
      f.scale.set(s, s * k, s);
      f.position.y = 0.2 + 0.28 * s * k;
      f.rotation.z = Math.sin(t * 7 + i) * 0.13;
    });
    embers.forEach((e, i) => e.material.color.setHSL(0.05, 1, 0.3 + 0.25 * Math.max(0, Math.sin(t * 3 + i * 1.7))));
  };
}

function chimneySmoke(root) {
  const x = 5.4, z = -6.2, top = FLOOR + 9.2;
  box(root, 0.9, top - (FLOOR + WALL_H), 0.9, mat(0x6d6460), x, (top + FLOOR + WALL_H) / 2, z);
  const puffs = [];
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xb8c0d0, transparent: true, depthWrite: false }));
    root.add(s);
    puffs.push(s);
  }
  return (t) => puffs.forEach((p, i) => {
    const k = ((t * 0.09 + i / puffs.length) % 1);
    p.position.set(x + k * 3.5 + Math.sin(t + i) * 0.2, top + k * 5, z + Math.sin(i * 3) * k);
    p.scale.setScalar(0.5 + k * 2.2);
    p.material.opacity = 0.5 * (1 - k);
  });
}

function shell(root) {
  const logs = textured('#6e4a30', ['#8a6040', '#4a2f1e'], 1, true);
  const plaster = textured('#d9c7a8', ['#c9b494', '#e8dabc'], 2);
  const exterior = group(root);
  for (const w of HOUSE_WALLS) {
    for (const [a, b] of wallSegments(w)) {
      const len = b - a, mid = (a + b) / 2;
      const m = w.outer ? logs : plaster;
      if (w.axis === 'x') box(root, len + 0.24, WALL_H, 0.22, m, mid, FLOOR + WALL_H / 2, w.at);
      else box(root, 0.22, WALL_H, len + 0.24, m, w.at, FLOOR + WALL_H / 2, mid);
    }
    for (const [a, b] of w.openings) {
      const h = WALL_H - 2.5, y = FLOOR + 2.5 + h / 2;
      if (w.axis === 'x') box(root, b - a, h, 0.22, w.outer ? logs : plaster, (a + b) / 2, y, w.at);
      else box(root, 0.22, h, b - a, w.outer ? logs : plaster, w.at, y, (a + b) / 2);
    }
  }
  // 地板
  const plank = textured('#8a6240', ['#a67a52', '#5f3f28'], 5, true);
  const tile = textured('#b9c6cc', ['#a2b2ba', '#d5dee2'], 6);
  for (const r of ROOMS)
    box(root, r.x1 - r.x0, 0.1, r.z1 - r.z0, r.id === 'bath' || r.id === 'kitchen' ? tile : plank, (r.x0 + r.x1) / 2, FLOOR - 0.045, (r.z0 + r.z1) / 2);
  // 天花板（楼梯口留洞）
  const ceil = textured('#9c7a58', ['#b08c66', '#7a5a3e'], 6, true);
  const slab = (x0, x1, z0, z1) => box(root, x1 - x0, 0.14, z1 - z0, ceil, (x0 + x1) / 2, FLOOR + WALL_H + 0.09, (z0 + z1) / 2);
  slab(HOUSE.x0, HOUSE.x1, HOUSE.z0, STAIRS.z0);
  slab(HOUSE.x0, HOUSE.x1, STAIRS.z1, HOUSE.z1);
  slab(HOUSE.x0, STAIRS.x0, STAIRS.z0, STAIRS.z1);
  slab(STAIRS.x1, HOUSE.x1, STAIRS.z0, STAIRS.z1);
  // 地毯
  box(root, 3.4, 0.02, 3.8, mat(0xa4483c, { roughness: 1 }), -4.4, FLOOR + 0.015, -10.2);
  box(root, 2.6, 0.02, 2, mat(0xd9cdb8, { roughness: 1 }), -11.6, FLOOR + 0.015, -9);

  // 屋顶（人字形）与积雪
  const eave = FLOOR + WALL_H + 0.1, ridge = FLOOR + 9.8, zc = (HOUSE.z0 + HOUSE.z1) / 2, half = (HOUSE.z1 - HOUSE.z0) / 2 + 0.8;
  const rise = ridge - eave, slope = Math.hypot(half, rise), ang = Math.atan2(rise, half);
  const snowMat = mat(0xe4edf8, { roughness: 1 });
  for (const s of [-1, 1]) {
    const r = box(exterior, HOUSE.x1 - HOUSE.x0 + 1.4, 0.22, slope, snowMat, (HOUSE.x0 + HOUSE.x1) / 2, eave + rise / 2, zc + s * half / 2);
    r.rotation.x = s * ang;
  }
  const tri = new THREE.Shape();
  tri.moveTo(-half + 0.8, 0); tri.lineTo(half - 0.8, 0); tri.lineTo(0, rise - 0.35);
  for (const x of [HOUSE.x0, HOUSE.x1]) {
    const m = mesh(exterior, new THREE.ShapeGeometry(tri), new THREE.MeshStandardMaterial({ color: 0x6e4a30, side: THREE.DoubleSide }), x, eave, zc);
    m.rotation.y = Math.PI / 2;
  }
  // 暖色窗户（外墙外侧）
  const frame = mat(0x3a2618), pane = glow(0xffc270, 0.9);
  const win = (x, z, ry) => {
    const w = group(root, x, FLOOR + 1.8, z);
    w.rotation.y = ry;
    box(w, 1.7, 1.25, 0.05, frame, 0, 0, 0);
    box(w, 1.5, 1.05, 0.07, pane, 0, 0, 0);
    box(w, 0.07, 1.05, 0.09, frame, 0, 0, 0);
    box(w, 1.5, 0.07, 0.09, frame, 0, 0, 0);
  };
  for (const x of [-13, -5, 3.4, 10]) win(x, HOUSE.z1 + 0.13, 0);
  for (const x of [-13, -4, 10]) win(x, HOUSE.z0 - 0.13, Math.PI);
  win(HOUSE.x1 + 0.13, -20, Math.PI / 2);
  // 门廊：入口上方的小人字檐、立柱、台阶与门框灯带
  const porch = group(root, 0, FLOOR, HOUSE.z1);
  for (const s of [-1, 1]) {
    box(porch, 0.18, 2.9, 0.18, dark(), s * 1.9, 1.45, 1.4);
    const slab = box(porch, 2.5, 0.14, 1.9, snowMat, s * 1.08, 3.3, 0.75);
    slab.rotation.z = -s * 0.42;
    box(porch, 0.16, 2.6, 0.12, mat(0xc9a06a), s * 1.1, 1.3, 0.14);
  }
  box(porch, 2.36, 0.16, 0.12, mat(0xc9a06a), 0, 2.62, 0.14);
  box(porch, 4.2, 0.1, 1.7, mat(0x6a4a32), 0, -0.02, 0.85);
  // 屋脊与檐口线
  box(exterior, HOUSE.x1 - HOUSE.x0 + 1.6, 0.25, 0.35, mat(0x4a3326), (HOUSE.x0 + HOUSE.x1) / 2, ridge + 0.1, zc);
  for (const s of [-1, 1]) box(exterior, HOUSE.x1 - HOUSE.x0 + 1.5, 0.2, 0.18, mat(0x4a3326), (HOUSE.x0 + HOUSE.x1) / 2, eave - 0.02, zc + s * half);
  // 门廊灯
  mesh(root, geo.sphere(0.14), glow(0xffb060, 1.6), 1.5, FLOOR + 2.5, HOUSE.z1 + 0.25);

  // 楼梯
  const n = 12, step = mat(0x8a6240);
  for (let i = 0; i < n; i++) {
    const x = STAIRS.x1 - (i + 0.5) * (STAIRS.x1 - STAIRS.x0) / n;
    const y = FLOOR + (i + 0.75) * (ATTIC_Y - FLOOR) / n;
    box(root, (STAIRS.x1 - STAIRS.x0) / n + 0.04, 0.12, STAIRS.z1 - STAIRS.z0, step, x, y - 0.06, (STAIRS.z0 + STAIRS.z1) / 2);
    if (i % 2 === 0) box(root, 0.07, 0.9, 0.07, dark(), x, y + 0.45, STAIRS.z1);
  }
  const rail = box(root, Math.hypot(STAIRS.x1 - STAIRS.x0, ATTIC_Y - FLOOR), 0.08, 0.1, dark(), (STAIRS.x0 + STAIRS.x1) / 2, (FLOOR + ATTIC_Y) / 2 + 0.95, STAIRS.z1);
  rail.rotation.z = -Math.atan2(ATTIC_Y - FLOOR, STAIRS.x1 - STAIRS.x0);

  // 阁楼
  const dusty = textured('#7d6a54', ['#a89c88', '#5c4a38'], 4, true);
  const aw = ATTIC.x1 - ATTIC.x0, ad = ATTIC.z1 - ATTIC.z0, ax = (ATTIC.x0 + ATTIC.x1) / 2, az = (ATTIC.z0 + ATTIC.z1) / 2;
  box(root, aw, 0.1, ad, dusty, ax, ATTIC_Y - 0.05, az);
  box(root, aw, 1.8, 0.12, dusty, ax, ATTIC_Y + 0.9, ATTIC.z0 - 0.1);
  box(root, aw, 1.8, 0.12, dusty, ax, ATTIC_Y + 0.9, ATTIC.z1 + 0.1);
  box(root, 0.12, 1.8, ad, dusty, ATTIC.x0 - 0.1, ATTIC_Y + 0.9, az);
  box(root, 0.1, 1.8, ATTIC.z1 - STAIRS.z1, dusty, ATTIC.x1 + 0.06, ATTIC_Y + 0.9, (ATTIC.z1 + STAIRS.z1) / 2);
  box(root, aw + 0.4, 0.1, ad + 0.4, dusty, ax, ATTIC_Y + 1.85, az);
  const r = rng(31);
  const dust = new THREE.BufferGeometry();
  const dp = [];
  for (let i = 0; i < 260; i++) dp.push(ATTIC.x0 + r() * aw, ATTIC_Y + r() * 2, ATTIC.z0 + r() * ad);
  dust.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
  root.add(new THREE.Points(dust, new THREE.PointsMaterial({ map: dotTexture(), color: 0xd8c8a8, size: 0.035, transparent: true, opacity: 0.55, depthWrite: false })));
  box(root, 0.8, 0.5, 0.5, mat(0x5a4a6a), -9.2, ATTIC_Y + 0.25, -8.5);
  return exterior;
}

const DOOR = 9.75; // 开关门的快慢（每秒），约 0.24 秒走完九成

/** 按房间分区合并，阁楼单独一区。 */
const roomAt = ({ x, y, z }) => (y > ATTIC_Y - 0.3 ? 'attic' : ROOMS.find((r) => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1)?.id ?? '');

export function createHouse(scene) {
  const root = group(scene);
  const still = group(root); // 不会动的零件，最后合并
  const exterior = shell(still);
  root.add(exterior); // 相机进屋时要单独隐藏

  for (const o of FURNITURE) {
    const g = group(still, o.x, o.y, o.z);
    g.name = o.type;
    BUILD[o.type](g, o);
  }
  const updateFire = fireplace(root, still);
  const updateSmoke = chimneySmoke(root);

  // 门（绕门轴旋转）
  const frontPivot = group(root, FRONT_DOOR.x0, FLOOR, FRONT_DOOR.z);
  box(frontPivot, 2, 2.5, 0.12, textured('#7b4a2c', ['#99633c', '#55301c'], 1, true), 1, 1.25, 0);
  mesh(frontPivot, geo.sphere(0.07), mat(0xd8b060, { metalness: 0.9, roughness: 0.2 }), 1.75, 1.15, 0.1);
  const secretPivot = group(root, SECRET_DOOR.x, FLOOR, SECRET_DOOR.z0);
  box(secretPivot, 0.14, 2.5, 2, textured('#d3c1a2', ['#c0ac8c', '#e2d4b6'], 1), 0, 1.25, 1);
  box(secretPivot, 0.04, 0.14, 0.04, mat(0x8a7a60), 0.1, 1.1, 1.8);

  // 开关
  const switches = SWITCHES.map((s) => {
    box(still, 0.16, 0.24, 0.05, mat(0xf2f2ee), s.x, s.y, s.z);
    return { id: s.id, led: mesh(root, geo.sphere(0.025), new THREE.MeshBasicMaterial({ color: 0x66ff88 }), s.x, s.y + 0.06, s.z + 0.04) };
  });
  // 吊灯灯罩
  const lampMats = {};
  for (const [id, x, z] of [['living', -2, -9], ['master', -13, -9], ['guest', -4.5, -21.5], ['dining', 10.4, -9], ['kitchen', 10, -20], ['bath', 2.5, -21.5], ['play', -13, -20]]) {
    lampMats[id] = new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: 0xffc880, emissiveIntensity: 1 });
    box(still, 0.02, 0.4, 0.02, dark(), x, FLOOR + WALL_H - 0.18, z);
    mesh(root, geo.cyl(0.16, 0.3, 0.22, 16, true), lampMats[id], x, FLOOR + WALL_H - 0.45, z);
  }

  // 镜子（实时反射）
  const mirror = new Reflector(new THREE.PlaneGeometry(1.5, 1.7), { textureWidth: 900, textureHeight: 1020, multisample: 4, color: 0x9aa4a8 });
  mirror.position.set(5.86, FLOOR + 1.55, -19.4);
  mirror.rotation.y = -Math.PI / 2;
  root.add(mirror);
  box(still, 0.05, 1.82, 1.62, mat(0xd8b060, { metalness: 0.7, roughness: 0.3 }), 5.91, FLOOR + 1.55, -19.4);

  // 滚球
  const ball = mesh(root, geo.sphere(0.13), mat(0x2b3fa0, { roughness: 0.15, metalness: 0.3 }), 0, FLOOR + 0.19, 0);
  const pins = [];
  for (let i = 0; i < 10; i++) {
    const p = group(root);
    mesh(p, geo.capsule(0.055, 0.17), mat(0xf6f4ee, { roughness: 0.25 }), 0, 0.14, 0);
    mesh(p, geo.cyl(0.058, 0.058, 0.03, 10), mat(0xd03040), 0, 0.2, 0);
    pins.push(p);
  }

  // 阁楼猫玩具
  const toys = {};
  for (const [id, x] of [['feather', -12.7], ['treat', -12], ['ball', -11.3], ['kibble', -13.6]]) {
    const t = makeServing({ kind: 'toy', id });
    t.position.set(x, id === 'kibble' ? ATTIC_Y : ATTIC_Y + 0.66, id === 'kibble' ? -8.9 : -8.45);
    root.add(t);
    toys[id] = t;
  }

  // 餐桌与灶台上的食物
  const servingGroups = { cabin: group(root), glass: group(scene), ready: group(root) };
  const servingKeys = {};
  const syncServings = (key, items, pos) => {
    const sig = items.map((i) => i.id).join(',');
    if (servingKeys[key] === sig) return;
    servingKeys[key] = sig;
    servingGroups[key].clear();
    items.forEach((item, i) => {
      const s = makeServing(item);
      s.position.set(pos.x + (i % 3) * 0.45 - (items.length > 1 ? 0.45 : 0), pos.y, pos.z + Math.floor(i / 3) * 0.4);
      servingGroups[key].add(s);
    });
  };
  const steam = [];
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffffff, transparent: true, depthWrite: false }));
    root.add(s);
    steam.push(s);
  }

  // 电视
  const tvs = Object.entries(TVS).map(([key, t]) => {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 144;
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const g = group(scene, t.x, t.y, t.z);
    g.rotation.y = t.yaw;
    box(g, t.w + 0.12, t.h + 0.12, 0.06, mat(0x14161a, { roughness: 0.3 }), 0, 0, -0.04);
    const screen = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    mesh(g, new THREE.PlaneGeometry(t.w, t.h), screen, 0, 0, 0.004);
    return { key, ctx, texture, screen, drawn: -1, video: null };
  });

  const drawTv = (tv, state) => {
    const show = SHOWS[tv.key][state.episode];
    if (show.video) {
      if (!tv.video || tv.video.dataset.src !== show.video) {
        tv.video?.pause();
        tv.video = Object.assign(document.createElement('video'), { src: show.video, loop: true, muted: true, playsInline: true });
        tv.video.dataset.src = show.video;
        tv.screen.map = new THREE.VideoTexture(tv.video);
        tv.screen.needsUpdate = true;
      }
      if (state.playing) tv.video.play().catch(() => {}); else tv.video.pause();
      return;
    }
    const stamp = Math.floor(state.time * 15) + state.episode * 1e7 + (state.playing ? 0 : 0.5);
    if (stamp === tv.drawn) return;
    tv.drawn = stamp;
    const x = tv.ctx;
    x.save();
    show.draw(x, state.time);
    x.restore();
    x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0, 126, 256, 18);
    x.fillStyle = '#fff'; x.font = '11px sans-serif';
    x.fillText(`${state.playing ? '▶' : '❚❚'} 第${state.episode + 1}集 ${show.title}  音量${Math.round(state.volume * 100)}%`, 6, 139);
    tv.texture.needsUpdate = true;
  };

  // 脱下的外衣
  const pile = group(scene);
  [0x9a2f3a, 0xe9dcc4, 0x6b4a6a].forEach((c, i) => box(pile, 0.5 - i * 0.06, 0.09, 0.4 - i * 0.04, mat(c, { roughness: 1 }), i * 0.02, 0.05 + i * 0.09, 0));
  pile.visible = false;

  markShadows(root);
  merge(still, roomAt);
  for (const g of [exterior, frontPivot, secretPivot]) merge(g);
  pins.forEach((p) => merge(p));

  return {
    root, mirror,
    update(t, dt, game, camera) {
      updateFire(t);
      updateSmoke(t);
      // 相机在屋内时隐藏屋顶
      const c = camera.position;
      exterior.visible = !(c.x > HOUSE.x0 && c.x < HOUSE.x1 && c.z > HOUSE.z0 && c.z < HOUSE.z1 && c.y < FLOOR + 8);
      frontPivot.rotation.y = damp(frontPivot.rotation.y, game.doors.front ? 1.7 : 0, DOOR, dt);
      secretPivot.rotation.y = damp(secretPivot.rotation.y, game.doors.secret ? -1.6 : 0, DOOR, dt);
      for (const s of switches) s.led.material.color.set(game.lights[s.id] ? 0x66ff88 : 0xff5544);
      for (const [id, m] of Object.entries(lampMats)) m.emissiveIntensity = game.lights[id] ? 1 : 0.03;
      mirror.visible = Math.hypot(game.player.x - 5, game.player.z + 20) < 7;
      ball.visible = !!game.bowling.ball;
      if (game.bowling.ball) ball.position.set(game.bowling.ball.x, FLOOR + 0.19, game.bowling.ball.z);
      else if (game.pose?.kind === 'bowl') { ball.visible = true; ball.position.set(LANE.startX, FLOOR + 0.19, LANE.z + game.bowling.aim * 0.5); }
      game.bowling.pins.forEach((p, i) => {
        pins[i].position.set(p.x, FLOOR + 0.06, p.z);
        pins[i].rotation.z = p.down ? Math.PI / 2 : 0;
      });
      for (const [id, obj] of Object.entries(toys)) obj.visible = !(game.carry?.kind === 'toy' && game.carry.id === id);
      syncServings('cabin', game.tables.cabin, TABLES.cabin);
      syncServings('glass', game.tables.glass, TABLES.glass);
      syncServings('ready', game.ready ? [game.ready] : game.cooking ? [{ kind: 'food', id: game.cooking.id }] : [], { x: 10.2, y: FLOOR + 0.95, z: -25.2 });
      steam.forEach((s, i) => {
        s.visible = !!(game.cooking || game.ready);
        const k = (t * 0.5 + i / steam.length) % 1;
        const x = game.cooking ? 9.1 : 10.2;
        s.position.set(x + Math.sin(t * 2 + i) * 0.08, FLOOR + 1.15 + k * 0.8, -25.3);
        s.scale.setScalar(0.12 + k * 0.35);
        s.material.opacity = 0.45 * (1 - k);
      });
      for (const tv of tvs) drawTv(tv, game.tv[tv.key]);
      const bathing = game.pose?.kind === 'bath';
      pile.visible = bathing;
      if (bathing) {
        const s = SEATS[game.pose.seat];
        pile.position.set(s.exit.x + 0.7, s.y, s.exit.z);
      }
    },
  };
}
