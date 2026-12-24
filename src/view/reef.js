// 海底：珊瑚与海草。珊瑚先用简单造型，模型到了再按种类、分区实例化。
import * as THREE from 'three';
import { CORAL_CENTERS } from '../core/ocean.js';
import { terrainHeight, coastZ } from '../core/terrain.js';
import { rng } from '../core/math.js';
import { geo, mat, mesh, group } from './kit.js';
import { createWeed } from './plants.js';
import { merge } from './batch.js';

const COLORS = [0xff6f7d, 0xffb347, 0xc77dff, 0x4fd8c0, 0xff9ad5];
const KINDS = ['coralBranch', 'coralFan', 'coralTube'];
/** 玻璃套间与潜艇舱一带不长东西。 */
const built = (x, z) => x > -40 && x < -6 && z > 40 && z < 82;
/** 分块：视野外的整块不画。 */
const cell = ({ x, z }) => `${Math.floor(x / 55)},${Math.floor(z / 55)}`;

function corals() {
  const r = rng(41), list = [];
  const place = (x, z) => {
    if (z < coastZ(x) + 6 || built(x, z)) return;
    list.push({ x, y: terrainHeight(x, z), z, kind: Math.floor(r() * 3), color: COLORS[Math.floor(r() * COLORS.length)], scale: 0.6 + r() * 1.2, yaw: r() * 6.283 });
  };
  for (const [cx, cz] of CORAL_CENTERS) for (let i = 0; i < 26; i++) place(cx + (r() - 0.5) * 12, cz + (r() - 0.5) * 12);
  for (let i = 0; i < 120; i++) place(-80 + r() * 160, 40 + r() * 100);
  return list;
}

function simple(list) {
  const root = group(null), r = rng(42);
  for (const { x, y, z, kind, color, scale } of list) {
    const m = mat(color, { emissive: color, emissiveIntensity: 0.25 }), c = group(root, x, y, z);
    c.scale.setScalar(scale);
    if (kind === 0) for (let i = 0; i < 5; i++) { const b = mesh(c, geo.capsule(0.09, 0.7), m, (r() - 0.5) * 0.6, 0.4, (r() - 0.5) * 0.6); b.rotation.set((r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.9); }
    else if (kind === 1) mesh(c, geo.sphere(0.45, 10, 8), m, 0, 0.2, 0).scale.y = 0.7;
    else for (let i = 0; i < 4; i++) mesh(c, geo.cyl(0.14, 0.06, 0.5 + i * 0.18, 8, true), m, (i - 1.5) * 0.22, 0.3 + i * 0.08, r() * 0.3);
  }
  merge(root, cell);
  return root;
}

export function createReef(scene, shared) {
  const root = group(scene), list = corals(), basic = simple(list);
  root.add(basic);
  const r = rng(43), weeds = [];
  while (weeds.length < 300) {
    const x = -85 + r() * 170, z = coastZ(x) + 6 + r() * 100;
    if (!built(x, z)) weeds.push([x, terrainHeight(x, z) + 0.55, z]);
  }
  root.add(createWeed(shared, weeds));

  return {
    root,
    /** 返回 [新珊瑚, 换上去]。 */
    dress(pick) {
      const next = group(null), blocks = new Map(), o = new THREE.Object3D(), tint = new THREE.Color(), white = new THREE.Color(1, 1, 1);
      for (const c of list) { const k = `${c.kind}|${cell(c)}`; if (!blocks.has(k)) blocks.set(k, []); blocks.get(k).push(c); }
      const material = pick('coralTube').material.clone();
      // 水下很暗，珊瑚自带一点亮度
      material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.3;'); };
      for (const items of blocks.values()) {
        const { kind } = items[0], inst = new THREE.InstancedMesh(pick(KINDS[kind]).geometry, material, items.length);
        items.forEach((c, i) => {
          o.position.set(c.x, c.y - 0.06, c.z);
          o.rotation.y = c.yaw;
          o.scale.setScalar(c.scale * 1.15);
          o.updateMatrix();
          inst.setMatrixAt(i, o.matrix);
          // 管状珊瑚自己有颜色，只稍微偏一点
          inst.setColorAt(i, tint.setHex(c.color).lerp(white, kind === 2 ? 0.7 : 0.08));
        });
        next.add(inst);
      }
      return [next, () => { root.remove(basic); basic.traverse((m) => m.geometry?.dispose()); root.add(next); }];
    },
  };
}
