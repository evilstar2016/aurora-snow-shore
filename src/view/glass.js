import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  FLOOR, SUITE, SUITE_WALLS, SUITE_FURNITURE, TUNNEL, VESTIBULE, BAY, MOONPOOL, LADDER, GLASS_DOOR, TOP_FLAP,
  tunnelY, POI,
} from '../core/layout.js';
import { wallSegments } from '../core/collision.js';
import { terrainHeight } from '../core/terrain.js';
import { rng, damp } from '../core/math.js';
import { geo, mat, glow, mesh, box, group, noiseTexture } from './kit.js';
import { tub } from './house.js';
import { foam } from './furnish.js';
import { merge } from './batch.js';

const SPEED = { door: 7.67, flap: 11.9, gate: 3.71 }; // 门、小门、潜艇舱门开合的快慢（每秒）

export function createGlass(scene) {
  const root = group(scene);
  // 玻璃：室内清透；从海里看切换为磨砂。无黑框，只有亮边。
  const frost = noiseTexture('#cfe9f2', ['#ffffff', '#9fc7d8'], 128, 3);
  const glass = new THREE.MeshStandardMaterial({ color: 0xcdefff, transparent: true, opacity: 0.09, roughness: 0.04, metalness: 0.5, side: THREE.DoubleSide, depthWrite: false });
  const edge = new THREE.LineBasicMaterial({ color: 0xbff2ff, transparent: true, opacity: 0.55 });
  const pane = (parent, w, h, d, x, y, z, m = glass) => {
    const p = box(parent, w, h, d, m, x, y, z);
    p.renderOrder = 3;
    p.add(new THREE.LineSegments(new THREE.EdgesGeometry(p.geometry), edge));
    return p;
  };
  // 家具用的厚玻璃：圆角，侧看时边缘变亮变实
  const furnGlass = new THREE.MeshStandardMaterial({ color: 0xaee4f4, transparent: true, opacity: 0.26, roughness: 0.05, metalness: 0.3, depthWrite: false });
  furnGlass.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);
      outgoingLight += vec3(0.30, 0.62, 0.74) * rim * 0.55; diffuseColor.a = mix(diffuseColor.a, 0.85, rim);
      #include <opaque_fragment>`);
  };
  const block = (parent, w, h, d, x, y, z, m = furnGlass, radius = 0.045) => {
    const b = mesh(parent, new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.01, h / 2.01, d / 2.01)), m, x, y, z);
    b.renderOrder = 3;
    return b;
  };
  const soft = new THREE.MeshStandardMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.62, roughness: 0.7 });

  const shell = group(root);
  for (const w of SUITE_WALLS) {
    for (const [a, b] of wallSegments(w)) {
      const len = b - a, mid = (a + b) / 2;
      if (w.axis === 'x') pane(shell, len, SUITE.h, 0.08, mid, SUITE.y + SUITE.h / 2, w.at);
      else pane(shell, 0.08, SUITE.h, len, w.at, SUITE.y + SUITE.h / 2, mid);
    }
    for (const [a, b] of w.openings) {
      const h = SUITE.h - 2.5;
      if (w.axis === 'x') pane(shell, b - a, h, 0.08, (a + b) / 2, SUITE.y + 2.5 + h / 2, w.at);
      else pane(shell, 0.08, h, b - a, w.at, SUITE.y + 2.5 + h / 2, (a + b) / 2);
    }
  }
  const sw = SUITE.x1 - SUITE.x0, sd = SUITE.z1 - SUITE.z0, scx = (SUITE.x0 + SUITE.x1) / 2, scz = (SUITE.z0 + SUITE.z1) / 2;
  pane(shell, sw, 0.06, sd, scx, SUITE.y + SUITE.h, scz);
  const floorMat = mat(0x7d8a92, { roughness: 0.6 });
  box(root, sw, 0.16, sd, floorMat, scx, SUITE.y - 0.1, scz);
  box(root, 6, 0.02, 5, mat(0x6a7f9a, { roughness: 1 }), -28, SUITE.y + 0.01, 62);
  // 支撑礁柱
  const rock = mat(0x2d3f4c, { flatShading: true });
  for (const [x, z] of [[-35, 55], [-9, 55], [-35, 79], [-9, 79], [-22, 79]]) {
    const base = terrainHeight(x, z), h = SUITE.y - base;
    mesh(root, new THREE.CylinderGeometry(0.7, 1.8, h, 6), rock, x, base + h / 2, z);
  }

  // 通道
  const w = TUNNEL.x1 - TUNNEL.x0, cx = (TUNNEL.x0 + TUNNEL.x1) / 2;
  const tunnelSeg = (z0, z1) => {
    const y0 = tunnelY(z0), y1 = tunnelY(z1), len = Math.hypot(z1 - z0, y1 - y0), a = -Math.atan2(y1 - y0, z1 - z0);
    const seg = group(root, cx, (y0 + y1) / 2, (z0 + z1) / 2);
    seg.rotation.x = a;
    box(seg, w, 0.12, len, mat(0x9fb8c4, { roughness: 0.3 }), 0, -0.07, 0);
    for (const s of [-1, 1]) pane(seg, 0.05, TUNNEL.h, len, s * (w / 2 + 0.05), TUNNEL.h / 2, 0);
    pane(seg, w, 0.05, len, 0, TUNNEL.h, 0);
    for (const s of [-1, 1]) box(seg, 0.06, 0.03, len, glow(0x6fe0ff, 0.5), s * (w / 2 - 0.08), 0.01, 0);
  };
  const profile = TUNNEL.profile;
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1].z, b = profile[i].z, n = Math.ceil((b - a) / 8);
    for (let k = 0; k < n; k++) tunnelSeg(a + ((b - a) * k) / n, a + ((b - a) * (k + 1)) / n);
  }
  box(root, VESTIBULE.x1 - VESTIBULE.x0, 0.12, 2, mat(0x9fb8c4), -20, FLOOR - 0.07, -24);
  pane(root, 4, 3, 0.05, -20, FLOOR + 1.5, VESTIBULE.z1);
  pane(root, 4, 3, 0.05, -20, FLOOR + 1.5, VESTIBULE.z0);
  pane(root, 4, 0.05, 2, -20, FLOOR + 3, -24);
  // 顶端小门（向外翻）
  const flapPivot = group(root, cx, FLOOR + 2.7, TOP_FLAP.z);
  pane(flapPivot, TOP_FLAP.x1 - TOP_FLAP.x0, 2.7, 0.07, 0, -1.35, 0, furnGlass);
  box(flapPivot, 0.4, 0.08, 0.1, glow(0xbff2ff, 0.6), 0, -1.8, 0.06);
  for (const s of [-1, 1]) pane(root, 0.3, 3, 0.05, cx + s * 0.85, FLOOR + 1.5, TOP_FLAP.z);

  // 隐蔽玻璃门与玻璃把手
  const doorPivot = group(root, GLASS_DOOR.x0, SUITE.y, GLASS_DOOR.z);
  pane(doorPivot, 2, 2.5, 0.07, 1, 1.25, 0);
  pane(doorPivot, 0.08, 0.5, 0.09, 1.75, 1.15, -0.1, furnGlass);
  pane(doorPivot, 0.08, 0.5, 0.09, 1.75, 1.15, 0.1, furnGlass);

  const BUILD = {
    glassSofa(g) {
      block(g, 3.4, 0.3, 1.1, 0, 0.17, 0, furnGlass, 0.08);
      block(g, 3.4, 0.62, 0.2, 0, 0.62, 0.44, furnGlass, 0.09);
      for (const k of [-1, 1]) block(g, 0.2, 0.5, 1.06, k * 1.62, 0.42, 0, furnGlass, 0.09);
      for (const x of [-1, 0, 1]) { block(g, 0.97, 0.2, 0.82, x, 0.42, -0.08, soft, 0.09); block(g, 0.95, 0.42, 0.17, x, 0.72, 0.3, soft, 0.08).rotation.x = 0.16; }
    },
    glassTV() {},
    glassTable(g) { block(g, 1.8, 0.07, 1.2, 0, 0.77, 0, furnGlass, 0.03); for (const x of [-0.72, 0.72]) block(g, 0.07, 0.74, 0.8, x, 0.37, 0, furnGlass, 0.03); block(g, 1.4, 0.05, 0.1, 0, 0.3, 0, furnGlass, 0.02); },
    glassChair(g, o) {
      const back = Math.cos(o.face) > 0 ? -1 : 1;
      block(g, 0.55, 0.06, 0.55, 0, 0.45, 0, furnGlass, 0.03);
      block(g, 0.48, 0.05, 0.46, 0, 0.485, 0, soft, 0.024);
      block(g, 0.55, 0.66, 0.05, 0, 0.82, back * 0.26, furnGlass, 0.024).rotation.x = back * 0.1;
      for (const x of [-0.23, 0.23]) block(g, 0.05, 0.43, 0.5, x, 0.215, 0, furnGlass, 0.024);
    },
    glassBed(g) {
      block(g, 3, 0.24, 2.4, 0, 0.14, 0, furnGlass, 0.08);
      block(g, 0.14, 1.05, 2.4, -1.55, 0.56, 0, furnGlass, 0.06);
      // 柔软外观的玻璃床品：床垫、搭下来的被子和两只枕头
      block(g, 2.86, 0.22, 2.24, 0.04, 0.35, 0, soft, 0.1);
      block(g, 1.95, 0.14, 2.42, 0.56, 0.45, 0, soft, 0.07);
      for (const z of [-0.55, 0.55]) mesh(g, geo.sphere(0.3, 20, 14), soft, -1.05, 0.52, z).scale.set(0.9, 0.42, 1.45);
    },
    glassNight(g) {
      block(g, 0.7, 0.06, 0.7, 0, 0.52, 0, furnGlass, 0.03);
      block(g, 0.7, 0.06, 0.7, 0, 0.04, 0, furnGlass, 0.03);
      for (const x of [-0.31, 0.31]) block(g, 0.05, 0.44, 0.66, x, 0.28, 0, furnGlass, 0.024);
      mesh(g, geo.sphere(0.14, 20, 14), glow(0xffd8a0, 1), 0, 0.72, 0);
      mesh(g, geo.cyl(0.07, 0.09, 0.04, 16), furnGlass, 0, 0.57, 0);
    },
    glassShelf(g) {
      for (let s = 0; s < 4; s++) block(g, 0.5, 0.05, 2, 0, 0.15 + s * 0.6, 0, furnGlass, 0.02);
      for (const z of [-1, 1]) block(g, 0.5, 2.1, 0.05, 0, 1.05, z, furnGlass, 0.02);
      const r = rng(15);
      for (let s = 0; s < 3; s++) for (let z = -0.9; z < 0.86;) {
        const w = 0.045 + r() * 0.04, h = 0.28 + r() * 0.18;
        if (r() < 0.86) box(g, 0.28 + r() * 0.06, h, w, mat([0x9b3d54, 0x2f5d7c, 0x8a6a2f, 0x3b2f6b, 0xc8b89a][Math.floor(r() * 5)], { roughness: 0.9 }), 0, 0.18 + h / 2 + s * 0.6, z + w / 2);
        z += w + 0.006;
      }
    },
    roundTable(g) { mesh(g, geo.cyl(0.55, 0.55, 0.05, 40), furnGlass, 0, 0.68, 0); mesh(g, geo.cyl(0.05, 0.07, 0.6, 16), furnGlass, 0, 0.36, 0); mesh(g, geo.cyl(0.24, 0.28, 0.05, 28), furnGlass, 0, 0.03, 0); },
    stool(g) { mesh(g, geo.cyl(0.24, 0.24, 0.08, 28), soft, 0, 0.44, 0); mesh(g, geo.cyl(0.05, 0.06, 0.36, 14), furnGlass, 0, 0.22, 0); mesh(g, geo.cyl(0.18, 0.21, 0.04, 24), furnGlass, 0, 0.02, 0); },
    glassTub(g) { tub(g, 1.3, 2.6, furnGlass, 0x9fe0f0); },
  };
  let bath;
  for (const o of SUITE_FURNITURE) {
    const g = group(root, o.x, o.y, o.z);
    BUILD[o.type](g, o);
    if (o.type === 'glassTub') bath = g;
  }
  // 卧室卫生间的洗手台
  pane(root, 0.6, 0.8, 1, -10.5, SUITE.y + 0.4, 69.2, furnGlass);

  // 地板暗板与梯子
  const hatchPivot = group(root, LADDER.x - 0.55, SUITE.y + 0.02, LADDER.z);
  box(hatchPivot, 1.1, 0.05, 1.1, floorMat, 0.55, 0.01, 0);
  const hole = box(root, 1.04, 0.02, 1.04, mat(0x06121c), LADDER.x, SUITE.y + 0.005, LADDER.z);
  const metal = mat(0xb8c8d4, { metalness: 0.8, roughness: 0.3 });
  const lh = SUITE.y - BAY.y;
  for (const s of [-0.3, 0.3]) box(root, 0.07, lh, 0.07, metal, LADDER.x + s, BAY.y + lh / 2, LADDER.z - 0.45);
  for (let y = 0.35; y < lh; y += 0.35) box(root, 0.6, 0.05, 0.05, metal, LADDER.x, BAY.y + y, LADDER.z - 0.45);

  // 正方形玻璃隔间（潜艇舱）
  const bw = BAY.x1 - BAY.x0, bd = BAY.z1 - BAY.z0, bcx = (BAY.x0 + BAY.x1) / 2, bcz = (BAY.z0 + BAY.z1) / 2;
  const bh = SUITE.y - 0.2 - BAY.y;
  for (const z of [BAY.z0, BAY.z1]) pane(shell, bw, bh, 0.1, bcx, BAY.y + bh / 2, z);
  for (const x of [BAY.x0, BAY.x1]) pane(shell, 0.1, bh, bd, x, BAY.y + bh / 2, bcz);
  const deck = mat(0x56707e, { roughness: 0.5, metalness: 0.3 });
  const slab = (x0, x1, z0, z1) => box(root, x1 - x0, 0.2, z1 - z0, deck, (x0 + x1) / 2, BAY.y - 0.11, (z0 + z1) / 2);
  slab(BAY.x0, MOONPOOL.x0, BAY.z0, BAY.z1);
  slab(MOONPOOL.x1, BAY.x1, BAY.z0, BAY.z1);
  slab(MOONPOOL.x0, MOONPOOL.x1, BAY.z0, MOONPOOL.z0);
  slab(MOONPOOL.x0, MOONPOOL.x1, MOONPOOL.z1, BAY.z1);
  const mw = MOONPOOL.x1 - MOONPOOL.x0, md = MOONPOOL.z1 - MOONPOOL.z0, mx = (MOONPOOL.x0 + MOONPOOL.x1) / 2, mz = (MOONPOOL.z0 + MOONPOOL.z1) / 2;
  const water = mesh(root, new THREE.PlaneGeometry(mw, md), new THREE.MeshStandardMaterial({ color: 0x0c4a66, transparent: true, opacity: 0.45, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false }), mx, BAY.y - 0.15, mz);
  water.rotation.x = -Math.PI / 2;
  const rail = mat(0xf2c84b, { metalness: 0.4 });
  for (const x of [MOONPOOL.x0, MOONPOOL.x1]) box(root, 0.07, 0.07, md, rail, x, BAY.y + 0.95, mz);
  for (const z of [MOONPOOL.z0, MOONPOOL.z1]) box(root, mw, 0.07, 0.07, rail, mx, BAY.y + 0.95, z);
  // 底部舱门（登艇后向下打开）
  const gates = [-1, 1].map((s) => {
    const p = group(root, s < 0 ? MOONPOOL.x0 : MOONPOOL.x1, BAY.y - 2.2, mz);
    box(p, mw / 2, 0.12, md, deck, -s * mw / 4, 0, 0);
    return { p, s };
  });

  // 泊位信标：水中各方向可见的光柱与向下箭头
  const beacon = group(scene, POI.dock.x, BAY.y - 4.6, POI.dock.z);
  const beam = glow(0x4ae8ff, 1.2);
  const arrows = [];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const arrow = mesh(beacon, geo.cone(0.6, 1.4, 4), beam, Math.sin(a) * 8.5, 2, Math.cos(a) * 8.5);
    arrow.rotation.order = 'YXZ';
    arrow.rotation.set(-Math.PI / 2, a, 0);
    arrows.push(arrow);
  }
  mesh(beacon, geo.torus(3.4, 0.12), beam, 0, 2.2, 0).rotation.x = Math.PI / 2;

  // 门和舱门各自合并后挂在自己的转轴上，其余按通道、套间、潜艇舱分区合并
  const moving = group(null);
  for (const p of [flapPivot, doorPivot, hatchPivot, ...gates.map((x) => x.p)]) { merge(p); moving.add(p); }
  for (const o of [hole, bath]) o.removeFromParent(); // 要单独显示或替换
  merge(bath);
  merge(root, ({ y, z }) => (z < SUITE.z0 - 0.2 ? `通道${Math.floor(z / 28)}` : y > SUITE.y - 0.15 ? '套间' : '潜艇舱'));
  root.add(moving, hole, bath);

  const setFrosted = (on) => {
    glass.opacity = on ? 0.68 : 0.09;
    glass.metalness = on ? 0.1 : 0.5;
    glass.roughness = on ? 0.9 : 0.04;
    if (!!glass.map !== on) { glass.map = on ? frost : null; glass.needsUpdate = true; }
  };

  return {
    root, setFrosted,
    /** 套间的浴缸与木屋同款，换成玻璃材质。返回 [新浴缸, 换上去]。 */
    furnish(pick) {
      const next = group(null, bath.position.x, bath.position.y, bath.position.z), body = mesh(next, pick('bathtub').geometry, soft); // 磨砂，看不清水下
      body.scale.set(1.18, 1, 1.18);
      body.rotation.y = Math.PI / 2;
      const bubbles = foam(2.38, 1.08);
      bubbles.position.y = 0.55;
      bubbles.rotation.y = Math.PI / 2;
      next.add(bubbles);
      merge(next);
      return [next, () => { root.remove(bath); bath.traverse((o) => o.geometry?.dispose()); root.add(next); }];
    },
    update(t, dt, game, camera) {
      const c = camera.position;
      const inside = (c.x > SUITE.x0 && c.x < SUITE.x1 && c.z > SUITE.z0 && c.z < SUITE.z1 && c.y > BAY.y && c.y < SUITE.y + SUITE.h)
        || (c.x > TUNNEL.x0 - 0.3 && c.x < VESTIBULE.x1 && c.z > -26 && c.z <= SUITE.z0 + 0.3 && c.y > tunnelY(c.z) - 1 && c.y < tunnelY(c.z) + 4)
        || (c.x > BAY.x0 && c.x < BAY.x1 && c.z > BAY.z0 && c.z < BAY.z1 && c.y > BAY.y - 0.5 && c.y < SUITE.y);
      setFrosted(!inside && c.y < 0);
      doorPivot.rotation.y = damp(doorPivot.rotation.y, game.doors.glass ? 1.6 : 0, SPEED.door, dt);
      flapPivot.rotation.x = damp(flapPivot.rotation.x, game.doors.flap ? 1.5 : 0, SPEED.flap, dt);
      hatchPivot.rotation.z = damp(hatchPivot.rotation.z, game.doors.hatch ? 1.9 : 0, SPEED.door, dt);
      hole.visible = game.doors.hatch;
      const open = game.pose?.kind === 'drive';
      for (const g of gates) g.p.rotation.z = damp(g.p.rotation.z, open ? g.s * 1.45 : 0, SPEED.gate, dt);
      beacon.visible = c.y < 0;
      arrows.forEach((a, i) => { const k = 8.5 - ((t * 2) % 3); const ang = (i * Math.PI) / 2; a.position.set(Math.sin(ang) * k, 2, Math.cos(ang) * k); });
    },
  };
}

export function createSubmarine(scene) {
  const g = group(scene);
  const yellow = mat(0xf2b522, { roughness: 0.35, metalness: 0.35 });
  const dome = new THREE.MeshStandardMaterial({ color: 0xbfefff, transparent: true, opacity: 0.28, roughness: 0.02, metalness: 0.6, depthWrite: false });
  const exterior = group(g), basic = group(exterior);
  const hull = mesh(basic, geo.capsule(0.95, 1.4), yellow, 0, 0, -0.35);
  hull.rotation.x = Math.PI / 2;
  mesh(basic, geo.sphere(0.82, 24, 18), dome, 0, 0.18, 0.95);
  mesh(basic, geo.cyl(0.38, 0.45, 0.45, 14), yellow, 0, 1.05, -0.4);
  mesh(basic, geo.torus(0.28, 0.05), mat(0x99a4ad, { metalness: 0.8 }), 0, 1.3, -0.4).rotation.x = Math.PI / 2;
  let props = [group(basic, 0, 0, -2.2)];
  for (let i = 0; i < 4; i++) { const b = box(props[0], 0.12, 0.65, 0.04, mat(0x66727c, { metalness: 0.8 }), 0, 0, 0); b.rotation.z = (i * Math.PI) / 4; }
  for (const s of [-1, 1]) {
    box(basic, 0.7, 0.07, 0.5, yellow, s * 1.15, -0.1, -1.1);
    box(basic, 0.14, 0.14, 2.2, mat(0x7a858f, { metalness: 0.7 }), s * 0.7, -0.95, -0.2);
    mesh(basic, geo.sphere(0.13), glow(0xfff6d0, 1), s * 0.62, -0.35, 1.45);
  }
  // 驾驶舱内饰：只在驾驶座视角显示
  const cockpit = group(g, 0, 0.45, 0.55);
  const panel = mat(0x252d36, { roughness: 0.5 });
  box(cockpit, 1.4, 0.2, 0.2, panel, 0, -0.34, 0.66).rotation.x = -0.35;
  const dial = document.createElement('canvas');
  dial.width = 512; dial.height = 96;
  const dialTex = new THREE.CanvasTexture(dial);
  dialTex.colorSpace = THREE.SRGBColorSpace;
  const screen = mesh(cockpit, new THREE.PlaneGeometry(0.72, 0.135), new THREE.MeshBasicMaterial({ map: dialTex, toneMapped: false }), 0, -0.23, 0.55);
  screen.rotation.set(0.3, Math.PI, 0, 'YXZ');
  for (const s of [-1, 1]) {
    box(cockpit, 0.05, 1.3, 0.05, yellow, s * 0.68, 0, 0.6).rotation.z = s * 0.18;
    mesh(cockpit, geo.torus(0.04, 0.008), glow(0x6fe0ff, 0.8), s * 0.46, -0.24, 0.56);
  }
  box(cockpit, 1.4, 0.07, 0.07, yellow, 0, 0.55, 0.6);
  cockpit.visible = false;

  const spot = new THREE.SpotLight(0xdff6ff, 0, 40, 0.5, 0.5, 1.2);
  spot.position.set(0, -0.2, 1.5);
  spot.target.position.set(0, -1.2, 10);
  g.add(spot, spot.target);
  const coneMat = new THREE.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beam = mesh(exterior, new THREE.ConeGeometry(3, 12, 20, 1, true), coneMat, 0, -0.9, 7.4);
  beam.rotation.x = -Math.PI / 2 + 0.11;
  let spin = 0, drawn = 0;
  return {
    g,
    /** 换成潜艇模型：舱罩改为透明，补上座椅、仪表和会转的桨叶。返回 [新外壳, 换上去]。 */
    dress(pick) {
      const next = group(null, 0, -1.12, 0), hull = pick('subHull'), K = 1.12, dark = mat(0x1b2128, { roughness: 0.7 }), steel = mat(0x8a949c, { roughness: 0.35, metalness: 0.4 });
      next.scale.setScalar(K);
      const still = group(next);
      mesh(still, hull.geometry, hull.material);
      // 舱内：深色内壁、座椅、仪表台
      mesh(still, geo.sphere(0.66, 20, 14), mat(0x20272f, { roughness: 0.8, side: THREE.BackSide }), 0, 1.06, 0.3).scale.z = 0.8;
      mesh(still, new RoundedBoxGeometry(0.46, 0.14, 0.42, 3, 0.05), mat(0x7a3a2a, { roughness: 0.75 }), 0, 0.72, 0.28);
      mesh(still, new RoundedBoxGeometry(0.44, 0.62, 0.12, 3, 0.05), mat(0x7a3a2a, { roughness: 0.75 }), 0, 1.04, 0.06).rotation.x = -0.14;
      box(still, 0.8, 0.13, 0.16, dark, 0, 0.72, 0.78).rotation.x = -0.4;
      for (const [x, c] of [[-0.26, 0x6fe0ff], [-0.09, 0x8dff9a], [0.09, 0xffc46a], [0.26, 0x6fe0ff]]) mesh(still, geo.cyl(0.05, 0.05, 0.02, 12), glow(c, 0.9), x, 0.795, 0.75).rotation.x = -0.4;
      // 灯：盖在模型自带的灯座上
      for (const s of [-1, 1]) for (const [x, y] of [[0.797, 1.066], [0.634, 0.577], [0.516, 0.47]]) mesh(still, geo.sphere(0.052, 12, 8), glow(0xfff6d0, 1.4), s * x, y, 0.545);
      merge(still);
      const shield = mesh(next, pick('subDome').geometry, dome, 0.002, 0.343, 0.578);
      shield.renderOrder = 2;
      const spinning = [[0, 1.08, -1.3, 0.24], [0.867, 0.774, -0.86, 0.2], [-0.867, 0.774, -0.86, 0.2]].map(([x, y, z, len]) => {
        const p = group(next, x, y, z);
        mesh(p, geo.sphere(0.045, 10, 8), steel);
        for (let i = 0; i < 3; i++) { const arm = group(p); arm.rotation.z = (i * 6.283) / 3; box(arm, 0.075, len, 0.014, steel, 0, len / 2, 0).rotation.y = 0.55; }
        merge(p);
        return p;
      });
      return [next, () => { exterior.remove(basic); exterior.add(next); props = spinning; }];
    },
    update(t, dt, game) {
      const s = game.sub, driving = game.pose?.kind === 'drive';
      g.position.set(s.x, s.y + (driving ? 0 : Math.sin(t) * 0.05), s.z);
      g.rotation.y = s.yaw;
      spin += (driving ? 2 + Math.abs(s.speed) * 3 : 0) * dt;
      for (const p of props) p.rotation.z = spin;
      const inCockpit = driving && s.view === 'cockpit';
      cockpit.visible = inCockpit;
      exterior.visible = !inCockpit;
      spot.intensity = s.light ? 70 : 0;
      beam.visible = s.light;
      if (inCockpit && t - drawn > 0.15) {
        drawn = t;
        const x = dial.getContext('2d');
        x.fillStyle = '#04141c'; x.fillRect(0, 0, 512, 96);
        x.fillStyle = '#7ef0ff'; x.font = 'bold 28px monospace';
        x.fillText(`深度 ${(-s.y).toFixed(1)} m`, 16, 38);
        x.fillText(`速度 ${Math.abs(s.speed).toFixed(1)}`, 16, 78);
        x.fillText(`航向 ${Math.round(((Math.atan2(Math.sin(s.yaw), -Math.cos(s.yaw)) * 180) / Math.PI + 360) % 360)}°`, 270, 38);
        x.fillStyle = s.light ? '#fff27a' : '#4a6a78';
        x.fillText(`探照灯 ${s.light ? '开' : '关'}`, 270, 78);
        dialTex.needsUpdate = true;
      }
    },
  };
}
