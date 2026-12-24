import * as THREE from 'three';
import {
  FLOOR, SUITE, SUITE_WALLS, SUITE_FURNITURE, TUNNEL, VESTIBULE, BAY, MOONPOOL, LADDER, GLASS_DOOR, TOP_FLAP,
  tunnelY, POI,
} from '../core/layout.js';
import { wallSegments } from '../core/collision.js';
import { terrainHeight } from '../core/terrain.js';
import { rng, damp } from '../core/math.js';
import { geo, mat, glow, mesh, box, group, noiseTexture } from './kit.js';
import { tub } from './house.js';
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
  const furnGlass = new THREE.MeshStandardMaterial({ color: 0xaee4f4, transparent: true, opacity: 0.38, roughness: 0.05, metalness: 0.3, depthWrite: false });
  const soft = new THREE.MeshStandardMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.55, roughness: 0.55 });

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
      pane(g, 3.4, 0.4, 1.1, 0, 0.2, 0, furnGlass); pane(g, 3.4, 0.55, 0.25, 0, 0.68, 0.42, furnGlass);
      for (const x of [-1.1, 0, 1.1]) mesh(g, geo.capsule(0.16, 0.7), soft, x, 0.46, -0.1).rotation.z = Math.PI / 2;
    },
    glassTV() {},
    glassTable(g) { pane(g, 1.8, 0.07, 1.2, 0, 0.77, 0, furnGlass); for (const x of [-0.75, 0.75]) pane(g, 0.08, 0.74, 0.8, x, 0.37, 0, furnGlass); },
    glassChair(g, o) {
      const back = Math.cos(o.face) > 0 ? -1 : 1;
      pane(g, 0.55, 0.07, 0.55, 0, 0.46, 0, furnGlass);
      pane(g, 0.55, 0.65, 0.06, 0, 0.82, back * 0.26, furnGlass);
      for (const x of [-0.22, 0.22]) for (const z of [-0.22, 0.22]) pane(g, 0.06, 0.44, 0.06, x, 0.22, z, furnGlass);
    },
    glassBed(g) {
      pane(g, 3, 0.36, 2.4, 0, 0.2, 0, furnGlass);
      pane(g, 0.14, 1.1, 2.4, -1.55, 0.55, 0, furnGlass);
      const r = rng(6);
      // 柔软外观的玻璃床品：圆润的半透枕与被
      for (let i = 0; i < 5; i++) mesh(g, geo.capsule(0.17, 1.9), soft, -0.35 + i * 0.4, 0.43 + r() * 0.04, 0).rotation.x = Math.PI / 2;
      for (const z of [-0.55, 0.55]) mesh(g, geo.sphere(0.3), soft, -1.05, 0.55, z).scale.set(0.9, 0.5, 1.3);
    },
    glassNight(g) {
      pane(g, 0.7, 0.55, 0.7, 0, 0.28, 0, furnGlass);
      mesh(g, geo.sphere(0.14), glow(0xffd8a0, 1), 0, 0.72, 0);
    },
    glassShelf(g) {
      for (let s = 0; s < 4; s++) pane(g, 0.5, 0.05, 2, 0, 0.15 + s * 0.6, 0, furnGlass);
      for (const z of [-1, 1]) pane(g, 0.5, 2, 0.05, 0, 1, z, furnGlass);
      const r = rng(15);
      for (let s = 0; s < 3; s++) for (let z = -0.85; z < 0.85; z += 0.1)
        box(g, 0.3, 0.28 + r() * 0.16, 0.07, mat([0x9b3d54, 0x2f5d7c, 0x8a6a2f, 0x3b2f6b][Math.floor(r() * 4)]), 0, 0.34 + s * 0.6, z);
    },
    roundTable(g) { mesh(g, geo.cyl(0.55, 0.55, 0.06, 24), furnGlass, 0, 0.68, 0); mesh(g, geo.cyl(0.05, 0.25, 0.66, 12), furnGlass, 0, 0.33, 0); },
    stool(g) { mesh(g, geo.cyl(0.24, 0.24, 0.08, 18), soft, 0, 0.43, 0); mesh(g, geo.cyl(0.12, 0.2, 0.4, 12), furnGlass, 0, 0.2, 0); },
    glassTub(g) { tub(g, 2.2, 3, furnGlass, 0x9fe0f0); },
  };
  for (const o of SUITE_FURNITURE) {
    const g = group(root, o.x, o.y, o.z);
    BUILD[o.type](g, o);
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
  hole.removeFromParent();
  merge(root, ({ y, z }) => (z < SUITE.z0 - 0.2 ? `通道${Math.floor(z / 28)}` : y > SUITE.y - 0.15 ? '套间' : '潜艇舱'));
  root.add(moving, hole);

  const setFrosted = (on) => {
    glass.opacity = on ? 0.68 : 0.09;
    glass.metalness = on ? 0.1 : 0.5;
    glass.roughness = on ? 0.9 : 0.04;
    if (!!glass.map !== on) { glass.map = on ? frost : null; glass.needsUpdate = true; }
  };

  return {
    root, setFrosted,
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
  const exterior = group(g);
  const hull = mesh(exterior, geo.capsule(0.95, 1.4), yellow, 0, 0, -0.35);
  hull.rotation.x = Math.PI / 2;
  mesh(exterior, geo.sphere(0.82, 24, 18), dome, 0, 0.18, 0.95);
  mesh(exterior, geo.cyl(0.38, 0.45, 0.45, 14), yellow, 0, 1.05, -0.4);
  mesh(exterior, geo.torus(0.28, 0.05), mat(0x99a4ad, { metalness: 0.8 }), 0, 1.3, -0.4).rotation.x = Math.PI / 2;
  const prop = group(exterior, 0, 0, -2.2);
  for (let i = 0; i < 4; i++) { const b = box(prop, 0.12, 0.65, 0.04, mat(0x66727c, { metalness: 0.8 }), 0, 0, 0); b.rotation.z = (i * Math.PI) / 4; }
  for (const s of [-1, 1]) {
    box(exterior, 0.7, 0.07, 0.5, yellow, s * 1.15, -0.1, -1.1);
    box(exterior, 0.14, 0.14, 2.2, mat(0x7a858f, { metalness: 0.7 }), s * 0.7, -0.95, -0.2);
    mesh(exterior, geo.sphere(0.13), glow(0xfff6d0, 1), s * 0.62, -0.35, 1.45);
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
    update(t, dt, game) {
      const s = game.sub, driving = game.pose?.kind === 'drive';
      g.position.set(s.x, s.y + (driving ? 0 : Math.sin(t) * 0.05), s.z);
      g.rotation.y = s.yaw;
      spin += (driving ? 2 + Math.abs(s.speed) * 3 : 0) * dt;
      prop.rotation.z = spin;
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
