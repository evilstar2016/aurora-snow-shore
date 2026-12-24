// 松林（按远近两档精度）与海草。
import * as THREE from 'three';
import { TREES } from '../core/layout.js';
import { terrainHeight } from '../core/terrain.js';
import { rng } from '../core/math.js';
import { group } from './kit.js';

const NEAR = 27; // 米，以内用细模
const green = new THREE.Color(0x17372c), dark = new THREE.Color(0x0a1c17), snow = new THREE.Color(0xe6eef9), bark = new THREE.Color(0x4a382d);

/** 顶点色三角形收集器。法线由外部给定，叶片正反面受光一致。 */
function builder() {
  const pos = [], col = [], nor = [], index = [], c = new THREE.Color();
  return {
    c, index,
    push(x, y, z, color, nx, ny, nz) { const l = Math.hypot(nx, ny, nz) || 1; pos.push(x, y, z); col.push(color.r, color.g, color.b); nor.push(nx / l, ny / l, nz / l); return pos.length / 3 - 1; },
    build() {
      const g = new THREE.BufferGeometry().setIndex(index);
      for (const [k, a] of [['position', pos], ['color', col], ['normal', nor]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
      return g;
    },
  };
}

/** 一棵松树的骨架：每层若干枝条的方向、长度和下垂，两档精度共用，切换时轮廓不变。 */
function skeleton(seed) {
  const r = rng(seed), arms = [], L = 12;
  for (let l = 0; l < L; l++) {
    const f = l / (L - 1), y = 0.85 + f ** 0.94 * 3.6, reach = (1 - f) ** 0.82 * 1.42 + 0.17, n = 6 + Math.round((1 - f) * 6), spin = r() * 6;
    for (let i = 0; i < n; i++) arms.push({ l, y: y + (r() - 0.5) * 0.12, a: spin + ((i + (r() - 0.5) * 0.5) / n) * 6.283, len: reach * (0.8 + r() * 0.36), droop: 0.3 + r() * 0.16 + (1 - f) * 0.12, snow: 0.45 + r() * 0.5, n });
  }
  return arms;
}

function trunk(b, sides) {
  const ring = (y, rad) => Array.from({ length: sides }, (_, i) => { const a = (i / sides) * 6.283; return b.push(Math.cos(a) * rad, y, Math.sin(a) * rad, bark, Math.cos(a), 0.1, Math.sin(a)); });
  const lo = ring(-0.4, 0.19), hi = ring(3.9, 0.04);
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; b.index.push(lo[i], hi[i], lo[j], lo[j], hi[i], hi[j]); }
}

/** 细模：枝条两侧排着羽状小枝，上面压着一条雪。 */
function pineNear(seed) {
  const b = builder(), { c } = b, r = rng(seed + 100), SEG = 5;
  trunk(b, 7);
  for (const { y, a, len, droop, snow: cover } of skeleton(seed)) {
    const dx = Math.cos(a), dz = Math.sin(a);
    const at = (t) => [dx * len * t, y + 0.22 * len * t * (1 - t) - droop * len * t * t, dz * len * t];
    for (const under of [0, 1]) {
      let prev = null;
      for (let i = 0; i <= SEG; i++) {
        const t = i / SEG, [x, h, z] = at(t), drop = under * 0.07 * (1 - t * 0.6), k = (1 - t) * 0.7 + 0.12;
        const spine = b.push(x, h - drop, z, c.copy(under ? dark : green).lerp(snow, under ? 0 : cover * (0.25 + t * 0.35)), dx * 0.5, under ? 0.2 : 1, dz * 0.5);
        if (prev !== null) for (const s of [-1, 1]) {
          // 小枝朝外、朝前伸，尖端下垂
          const base = (i - 0.35) / SEG, w = len * (0.36 - 0.05 * under) * k * (0.8 + r() * 0.4) * (i === SEG ? 0.55 : 1), fwd = Math.min(0.16, 1.02 - base) * len, [px, ph, pz] = at(base);
          const tip = b.push(px - dz * w * s + dx * fwd, ph - drop - w * 0.42, pz + dx * w * s + dz * fwd, c.copy(under ? dark : green).lerp(snow, under ? 0.04 : r() * 0.28), dx * 0.6 - dz * s * 0.6, 0.5, dz * 0.6 + dx * s * 0.6);
          if (s > 0) b.index.push(prev, spine, tip); else b.index.push(spine, prev, tip);
        }
        prev = spine;
      }
    }
    // 积雪：中间鼓起的一条
    if (cover < 0.55) continue;
    let last = null;
    for (let i = 0; i <= 3; i++) {
      const t = 0.16 + (i / 3) * 0.78, [x, h, z] = at(t), w = len * 0.13 * Math.sin((0.18 + (i / 3) * 0.75) * 3.14) + 0.012, lift = 0.05 * Math.sin((0.15 + (i / 3) * 0.8) * 3.14);
      const row = [[-1, 0.012], [0, 0.02 + lift], [1, 0.012]].map(([s, up]) => b.push(x - dz * w * s, h + up, z + dx * w * s, c.copy(snow).multiplyScalar(s ? 0.86 : 1), -dz * s * 0.7, 1, dx * s * 0.7));
      if (last) for (let j = 0; j < 2; j++) b.index.push(last[j], last[j + 1], row[j], row[j], last[j + 1], row[j + 1]);
      last = row;
    }
  }
  return b.build();
}

/** 粗模：每层一圈锯齿裙。 */
function pineFar(seed) {
  const b = builder(), { c } = b, layers = [];
  trunk(b, 4);
  for (const arm of skeleton(seed)) (layers[arm.l] ??= []).push(arm);
  layers.forEach((arms, l) => {
    if (l % 2 && l < 10) return; // 隔层取一圈，枝条放宽补上
    const y = arms.reduce((s, m) => s + m.y, 0) / arms.length, top = b.push(0, y + 0.42, 0, c.copy(green).lerp(snow, 0.45), 0, 1, 0);
    const ring = arms.flatMap((m, i) => {
      const next = arms[(i + 1) % arms.length], mid = m.a + (((next.a - m.a) % 6.283) + 6.283) % 6.283 / 2, edge = (a, d, h, color) => b.push(Math.cos(a) * d, h, Math.sin(a) * d, color, Math.cos(a), 0.75, Math.sin(a));
      return [edge(m.a, m.len, m.y - m.droop * m.len, c.copy(green).lerp(snow, m.snow * 0.62)), edge(mid, m.len * 0.6, m.y - m.droop * m.len * 0.55, c.copy(green).lerp(dark, 0.35))];
    });
    ring.forEach((v, i) => b.index.push(top, ring[(i + 1) % ring.length], v));
  });
  return b.build();
}

/** 双面叶片：背面不翻转法线，免得一半发黑；随风（或水流）摆动。 */
function leafy(shared, sway) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = shared.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float ph = instanceMatrix[3][0]*0.7 + instanceMatrix[3][2]*0.4; ${sway} }`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  m.customProgramCacheKey = () => sway;
  return m;
}

export function createForest(shared) {
  const root = group(null), r = rng(5), o = new THREE.Object3D(), VARIANTS = 3;
  const m = leafy(shared, `float k = position.y*position.y*0.0035;
    transformed.x += sin(time*0.9+ph)*k + sin(time*2.3+ph+position.y)*k*0.35; transformed.z += cos(time*0.7+ph)*k*0.6;`);
  const kinds = Array.from({ length: VARIANTS }, (_, v) => {
    const list = TREES.filter((_, i) => i % VARIANTS === v).map((t) => {
      o.position.set(t.x, terrainHeight(t.x, t.z), t.z);
      o.rotation.y = r() * 6.283;
      o.scale.set(t.s, t.s * (0.95 + r() * 0.35), t.s);
      o.updateMatrix();
      return { x: t.x, z: t.z, matrix: o.matrix.clone(), color: new THREE.Color().setScalar(0.8 + r() * 0.35) };
    });
    const meshes = [pineNear(31 + v), pineFar(31 + v)].map((g) => {
      const inst = new THREE.InstancedMesh(g, m, list.length);
      inst.setColorAt(0, list[0].color);
      inst.castShadow = inst.receiveShadow = true;
      inst.frustumCulled = false; // 实例会在两档之间调动，整体包围盒没有意义
      root.add(inst);
      return inst;
    });
    return { list, meshes };
  });
  const last = new THREE.Vector2(1e9, 0);
  /** 镜头走出几米才重新分档。 */
  const update = ({ position: p }) => {
    if (Math.hypot(p.x - last.x, p.z - last.y) < 3) return;
    last.set(p.x, p.z);
    for (const { list, meshes } of kinds) {
      const n = [0, 0];
      for (const t of list) { const k = Math.hypot(t.x - p.x, t.z - p.z) < NEAR ? 0 : 1; meshes[k].setMatrixAt(n[k], t.matrix); meshes[k].setColorAt(n[k]++, t.color); }
      meshes.forEach((q, k) => { q.count = n[k]; q.instanceMatrix.needsUpdate = q.instanceColor.needsUpdate = true; });
    }
  };
  update({ position: new THREE.Vector3() });
  return { root, update };
}

/** 一丛海草：几片细长的弯叶，根部深、尖端亮。 */
export function createWeed(shared, places) {
  const b = builder(), { c } = b, r = rng(77), low = new THREE.Color(0x0f3a2c), tip = new THREE.Color(0x6fae4e);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, lean = 0.16 + r() * 0.42, h = 0.9 + r() * 0.9, w = 0.035 + r() * 0.03, dx = Math.cos(a), dz = Math.sin(a), twist = r() * 1.2;
    let prev = null;
    for (let k = 0; k <= 5; k++) {
      const t = k / 5, d = 0.05 + lean * t * t, ang = a + 1.571 + twist * t, half = w * (1 - t * 0.92) * (k ? 1 : 0.7);
      const row = [-1, 1].map((s) => b.push(dx * d + Math.cos(ang) * half * s, h * t - 0.6, dz * d + Math.sin(ang) * half * s, c.copy(low).lerp(tip, t), dx * 0.5, 0.7, dz * 0.5));
      if (prev) b.index.push(prev[0], prev[1], row[0], row[0], prev[1], row[1]);
      prev = row;
    }
  }
  const m = leafy(shared, `float k = max(0.0, position.y + 0.5); k *= k * 0.11;
    transformed.x += sin(time*0.8+ph+position.y*0.9)*k; transformed.z += cos(time*0.6+ph*1.7+position.y*0.7)*k;`);
  const inst = new THREE.InstancedMesh(b.build(), m, places.length), o = new THREE.Object3D(), tone = new THREE.Color();
  places.forEach(([x, y, z], i) => {
    o.position.set(x, y, z);
    o.rotation.y = r() * 6.283;
    o.scale.setScalar(0.6 + r() * 0.9);
    o.updateMatrix();
    inst.setMatrixAt(i, o.matrix);
    inst.setColorAt(i, tone.setHSL(0.27 + r() * 0.12, 0.35, 0.72 + r() * 0.2));
  });
  return inst;
}
