import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { FLOOR, WALL_H, ATTIC_Y, HOUSE, FURNITURE, SWITCHES, TABLES, TVS, SEATS } from '../core/layout.js';
import { LANE } from '../core/games.js';
import { rng, damp } from '../core/math.js';
import { geo, mat, glow, mesh, box, group, dotTexture } from './kit.js';
import { makeServing, menu } from './food.js';
import { SHOWS } from './shows.js';
import { markShadows, merge } from './batch.js';
import { furnish, roomAt, cooker, LAMPS, POT } from './furnish.js';
import { createShell, createDoors, surfaces, photoSurfaces, slab } from './shell.js';

const wood = () => mat(0x7a5236);
const dark = () => mat(0x4a3326);
const linen = () => mat(0xe9e0d0);

function legs(g, w, d, h, m) {
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, 0.1, h, 0.1, m, x * (w / 2 - 0.08), h / 2, z * (d / 2 - 0.08));
}

/** 家具模型到齐之前先用这些简单造型，也是下载失败时的后备。模型的摆法见 furnish.js。 */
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
    cooker(g);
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
  bathtub(g) { tub(g, 2.2, 1.1, mat(0xf6f8fa, { roughness: 0.15 })); },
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

function fireplace(root, basic, stone) {
  const g = group(basic, 5.55, FLOOR, -6.2), fire = group(root, 5.5, FLOOR, -6.2);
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
  const r = rng(12), place = new THREE.Object3D(), color = new THREE.Color();
  const embers = new THREE.InstancedMesh(geo.sphere(0.035, 6, 4), new THREE.MeshBasicMaterial(), 26);
  for (let i = 0; i < embers.count; i++) {
    place.position.set((r() - 0.5) * 0.3, 0.09 + r() * 0.05, (r() - 0.5) * 0.76);
    place.scale.setScalar(0.6 + r() * 0.8);
    place.updateMatrix();
    embers.setMatrixAt(i, place.matrix);
    embers.setColorAt(i, color.setHex(0xff5a12));
  }
  fire.add(embers);
  // 两层火苗，前后错开，才有厚度
  const flame = flameMaterial();
  for (const [x, w, h, seed] of [[0.06, 0.86, 0.86, 0], [-0.1, 0.78, 0.6, 7.3]]) {
    const g = new THREE.PlaneGeometry(w, h);
    g.setAttribute('seed', new THREE.BufferAttribute(new Float32Array(4).fill(seed), 1));
    mesh(fire, g, flame, x, 0.08 + h / 2, 0).rotation.y = -Math.PI / 2;
  }
  return Object.assign((t) => {
    flame.uniforms.time.value = t;
    for (let i = 0; i < embers.count; i++) embers.setColorAt(i, color.setHSL(0.05, 1, 0.3 + 0.25 * Math.max(0, Math.sin(t * 3 + i * 1.7))));
    embers.instanceColor.needsUpdate = true;
  }, { fire });
}

/** 火苗：噪声向上滚动，越往上越窄、越红。 */
const flameMaterial = () => new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: 'attribute float seed; varying vec2 at; varying float s; void main() { at = uv; s = seed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform float time; varying vec2 at; varying float s;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    void main() {
      float x = at.x * 2.0 - 1.0, y = at.y;
      float lick = noise(vec2(at.x * 5.0 + s, y * 2.2 - time * 2.6)) * 0.65 + noise(vec2(at.x * 11.0 - s, y * 5.0 - time * 4.2)) * 0.35;
      float tall = (1.0 - x * x) * (0.72 + 0.4 * noise(vec2(at.x * 4.0 + s, time * 1.3)));
      float heat = smoothstep(0.0, 0.55, tall - y + (lick - 0.5) * 0.7 * (0.3 + y)) * smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.85, abs(x));
      vec3 color = mix(vec3(0.9, 0.1, 0.01), mix(vec3(1.0, 0.36, 0.04), vec3(1.0, 0.8, 0.35), smoothstep(0.55, 1.0, heat)), smoothstep(0.1, 0.6, heat));
      gl_FragColor = vec4(color * heat * 1.5, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

function chimneySmoke(root, exterior, stone) {
  const x = 5.4, z = -6.2, top = FLOOR + 9.2;
  slab(exterior, stone, 1, top - (FLOOR + WALL_H), 1, x, (top + FLOOR + WALL_H) / 2, z, 'z');
  slab(exterior, stone, 1.22, 0.16, 1.22, x, top + 0.02, z, 'z');
  mesh(exterior, geo.sphere(0.72, 20, 8), mat(0xe4edf8, { roughness: 1 }), x, top + 0.06, z).scale.set(0.9, 0.2, 0.9);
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

const DOOR = 9.75; // 开关门的快慢（每秒），约 0.24 秒走完九成

export function createHouse(scene) {
  const root = group(scene);
  const still = group(root); // 不会动的零件，最后合并
  const basic = group(root); // 简单造型的家具，模型到了就撤掉
  const plain = surfaces();
  const exterior = createShell(still, plain);
  root.add(exterior); // 相机进屋时要单独隐藏

  for (const o of FURNITURE) {
    const g = group(basic, o.x, o.y, o.z);
    g.name = o.type;
    BUILD[o.type](g, o);
  }
  const updateFire = fireplace(root, basic, plain.stone);
  const updateSmoke = chimneySmoke(root, exterior, plain.stone);
  box(basic, 0.8, 0.5, 0.5, mat(0x5a4a6a), -9.2, ATTIC_Y + 0.25, -8.5);

  // 门（绕门轴旋转）
  const { front: frontPivot, secret: secretPivot } = createDoors(root, plain);

  // 开关
  const switches = SWITCHES.map((s) => {
    box(still, 0.16, 0.24, 0.05, mat(0xf2f2ee), s.x, s.y, s.z);
    return { id: s.id, led: mesh(root, geo.sphere(0.025), new THREE.MeshBasicMaterial({ color: 0x66ff88 }), s.x, s.y + 0.06, s.z + 0.04) };
  });
  // 吊灯灯罩
  const lampMats = {};
  const shades = LAMPS.map(([id, x, z]) => {
    lampMats[id] = new THREE.MeshStandardMaterial({ color: 0xffe0b0, emissive: 0xffc880, emissiveIntensity: 1 });
    box(basic, 0.02, 0.4, 0.02, dark(), x, FLOOR + WALL_H - 0.18, z);
    return mesh(root, geo.cyl(0.16, 0.3, 0.22, 16, true), lampMats[id], x, FLOOR + WALL_H - 0.45, z);
  });

  // 镜子（实时反射）
  const mirror = new Reflector(new THREE.PlaneGeometry(1.5, 1.7), { textureWidth: 900, textureHeight: 1020, multisample: 4, color: 0x9aa4a8 });
  mirror.position.set(5.83, FLOOR + 1.55, -19.4);
  mirror.rotation.y = -Math.PI / 2;
  root.add(mirror);
  box(still, 0.05, 1.82, 1.62, mat(0xd8b060, { metalness: 0.7, roughness: 0.3 }), 5.856, FLOOR + 1.55, -19.4);

  // 滚球
  const ball = mesh(root, geo.sphere(0.13), mat(0x2b3fa0, { roughness: 0.15, metalness: 0.3 }), 0, FLOOR + 0.19, 0);
  const pin = group(null);
  mesh(pin, geo.capsule(0.055, 0.17), mat(0xf6f4ee, { roughness: 0.25 }), 0, 0.14, 0);
  mesh(pin, geo.cyl(0.058, 0.058, 0.03, 10), mat(0xd03040), 0, 0.2, 0);
  const [pinShape] = merge(pin).children;
  const pins = new THREE.InstancedMesh(pinShape.geometry, pinShape.material, 10), place = new THREE.Object3D();
  pins.frustumCulled = false;
  root.add(pins);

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
    const sig = `${menu.version}:${items.map((i) => i.id).join(',')}`;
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
  for (const g of [still, basic]) merge(g, roomAt);
  for (const g of [exterior, frontPivot, secretPivot]) merge(g);

  return {
    root, mirror,
    /** 用模型替换简单造型的家具，墙地和栈台换成照片贴图。返回 [新家具, 换上去]：先在场景外编译好，再一次换掉，不卡画面。 */
    async furnish(pick, pause) {
      const photo = photoSurfaces(pick), next = await furnish(pick, photo, pause);
      const pin = new THREE.InstancedMesh(next.pin.geometry, next.pin.material, 1);
      const samples = group(null); // 只为提前编译和传贴图
      samples.add(pin);
      for (const m of Object.values(photo)) mesh(samples, geo.box(0.1, 0.1, 0.1), m).castShadow = true;
      next.root.add(samples);
      return [next.root, async () => {
        next.root.remove(samples);
        // 一间一间地显示，几何体分帧送进显存；期间与旧家具重叠，不会看到空屋
        const rooms = [...next.root.children], cull = (g, on) => g.traverse((o) => { o.frustumCulled = on; });
        for (const g of rooms) g.visible = false;
        root.add(next.root);
        for (const g of rooms) { g.visible = true; cull(g, false); await pause(); cull(g, true); }
        const swap = new Map(Object.entries(plain).map(([k, m]) => [m, photo[k]]));
        scene.traverse((o) => { if (swap.has(o.material)) o.material = swap.get(o.material); });
        for (const m of swap.keys()) { m.map.dispose(); m.dispose(); }
        root.remove(basic);
        basic.traverse((o) => o.geometry?.dispose());
        Object.assign(pins, next.pin);
        updateFire.fire.position.set(5.46, FLOOR + 0.16, -6.2);
        for (const s of shades) { s.geometry = next.globe; s.position.y = next.globeY; }
      }];
    },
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
        place.position.set(p.x, FLOOR + 0.06, p.z);
        place.rotation.z = p.down ? Math.PI / 2 : 0;
        place.updateMatrix();
        pins.setMatrixAt(i, place.matrix);
      });
      pins.instanceMatrix.needsUpdate = true;
      for (const [id, obj] of Object.entries(toys)) obj.visible = !(game.carry?.kind === 'toy' && game.carry.id === id);
      syncServings('cabin', game.tables.cabin, TABLES.cabin);
      syncServings('glass', game.tables.glass, TABLES.glass);
      syncServings('ready', game.ready ? [game.ready] : game.cooking ? [{ kind: 'food', id: game.cooking.id }] : [], { x: 10.2, y: FLOOR + 0.95, z: -25.2 });
      steam.forEach((s, i) => {
        s.visible = !!(game.cooking || game.ready);
        const k = (t * 0.5 + i / steam.length) % 1;
        const x = game.cooking ? 9.5 + POT.x : 10.2;
        s.position.set(x + Math.sin(t * 2 + i) * 0.08, FLOOR + 1.15 + k * 0.8, game.cooking ? -25.4 + POT.z : -25.2);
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
