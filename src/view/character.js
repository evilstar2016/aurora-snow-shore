// 原创冬装动漫角色（按成年比例设计）。所有造型为程序化几何。
import * as THREE from 'three';
import { SEATS } from '../core/layout.js';
import { STRIDE } from '../core/game.js';
import { geo, mat, mesh, box, group, canvasTexture } from './kit.js';
import { makeServing } from './food.js';
import { rng, damp } from '../core/math.js';

const SKIN = 0xffdcc8;

const COLORS = {
  top: { sweater: 0x8f83b8, shirt: 0x8fb4dc, turtle: 0x8a2c46 },
  coat: { red: 0xb83344, white: 0xf1f3f8, green: 0x2f6b52 },
  legs: { black: 0x26222a, white: 0xe9e9ee, jeans: 0x40608c },
  shoes: { boots: 0x7a4b2c, white: 0xf4f4f4, red: 0xb02a38 },
  dress: { plaid: 0x9a3a48, long: 0xf4f6fb, navy: 0x2a3a66 },
};

function plaid() {
  const t = canvasTexture(64, 64, (x) => {
    x.fillStyle = '#9a3a48'; x.fillRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(30,20,50,0.45)'; x.fillRect(8, 0, 14, 64); x.fillRect(0, 8, 64, 14);
    x.fillStyle = 'rgba(255,230,200,0.55)'; x.fillRect(40, 0, 3, 64); x.fillRect(0, 40, 64, 3);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 2);
  return new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.9 });
}

/** 脸部贴图 = 底妆 + 玩家绘制层。球面正面位于 u=0.25。 */
function createFace() {
  const W = 1024, H = 512;
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const base = make(), paint = make(), out = make();
  paint.getContext('2d', { willReadFrequently: true });
  const x = base.getContext('2d');
  x.fillStyle = '#ffdcc8'; x.fillRect(0, 0, W, H);
  for (const s of [-1, 1]) {
    const ex = 256 + s * 52, ey = 268;
    const blush = x.createRadialGradient(ex + s * 14, ey + 52, 2, ex + s * 14, ey + 52, 34);
    blush.addColorStop(0, 'rgba(255,110,120,0.42)'); blush.addColorStop(1, 'rgba(255,110,120,0)');
    x.fillStyle = blush; x.fillRect(ex - 40, ey + 10, 80, 90);
    x.fillStyle = '#fff'; x.beginPath(); x.ellipse(ex, ey, 25, 27, 0, 0, 7); x.fill();
    const iris = x.createLinearGradient(0, ey - 22, 0, ey + 24);
    iris.addColorStop(0, '#2a1840'); iris.addColorStop(1, '#8a5fd0');
    x.fillStyle = iris; x.beginPath(); x.ellipse(ex, ey + 2, 17, 23, 0, 0, 7); x.fill();
    x.fillStyle = '#160c24'; x.beginPath(); x.ellipse(ex, ey + 2, 7, 11, 0, 0, 7); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(ex - 6, ey - 8, 6, 0, 7); x.arc(ex + 7, ey + 12, 3, 0, 7); x.fill();
    x.strokeStyle = '#2c1820'; x.lineWidth = 6; x.lineCap = 'round';
    x.beginPath(); x.moveTo(ex - 28, ey - 16); x.quadraticCurveTo(ex, ey - 36, ex + 28, ey - 16); x.stroke();
    x.lineWidth = 4; x.strokeStyle = '#6a3c3c';
    x.beginPath(); x.moveTo(ex - 22, ey - 48); x.quadraticCurveTo(ex, ey - 57, ex + 22, ey - 48); x.stroke();
  }
  x.strokeStyle = '#d9967e'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(256, 302); x.lineTo(252, 314); x.stroke();
  x.strokeStyle = '#b8485a'; x.lineWidth = 6;
  x.beginPath(); x.moveTo(236, 342); x.quadraticCurveTo(256, 356, 276, 342); x.stroke();

  const texture = new THREE.CanvasTexture(out);
  texture.colorSpace = THREE.SRGBColorSpace;
  const compose = () => {
    const o = out.getContext('2d');
    o.drawImage(base, 0, 0);
    o.drawImage(paint, 0, 0);
    texture.needsUpdate = true;
  };
  compose();
  const history = [];
  let last = null;
  return {
    texture,
    history,
    begin() {
      history.push(paint.getContext('2d').getImageData(0, 0, W, H));
      if (history.length > 20) history.shift();
      last = null;
    },
    stroke(uv, color, size, erase) {
      const p = paint.getContext('2d');
      const px = uv.x * W, py = (1 - uv.y) * H;
      p.save();
      p.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
      p.globalAlpha = erase ? 1 : 0.6;
      p.strokeStyle = color; p.fillStyle = color; p.lineWidth = size * 2; p.lineCap = 'round';
      if (last && Math.hypot(last[0] - px, last[1] - py) < 80) { p.beginPath(); p.moveTo(...last); p.lineTo(px, py); p.stroke(); }
      else { p.beginPath(); p.arc(px, py, size, 0, 7); p.fill(); }
      p.restore();
      last = [px, py];
      compose();
    },
    undo() { const d = history.pop(); if (d) { paint.getContext('2d').putImageData(d, 0, 0); compose(); } },
    clear() { this.begin(); paint.getContext('2d').clearRect(0, 0, W, H); compose(); },
    painted() { const d = paint.getContext('2d').getImageData(0, 0, W, H).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; },
  };
}

function headGeometry() {
  const g = new THREE.SphereGeometry(0.15, 40, 32);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y < 0) {
      const k = (-y / 0.15) ** 2;
      x *= 1 - 0.3 * k;            // 下颌自然收窄
      z *= 1 - (z < 0 ? 0.35 : 0.08) * k;
      y *= 0.96;
    }
    p.setXYZ(i, x, y * 1.04, z * 0.96);
  }
  g.computeVertexNormals();
  return g;
}

/** 渐变发束：沿曲线的细带，发根深、发梢浅。 */
function strand(points, width, from = 0x2f1a2e, to = 0xd99aa8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const N = 14, pos = [], col = [], idx = [];
  const a = new THREE.Color(from), b = new THREE.Color(to), c = new THREE.Color();
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = curve.getPoint(t), tan = curve.getTangent(t);
    const side = new THREE.Vector3(p.x, 0, p.z).normalize().cross(tan).normalize().multiplyScalar(width * (1 - 0.75 * t * t) / 2);
    c.copy(a).lerp(b, Math.max(0, t - 0.25) / 0.75);
    pos.push(p.x + side.x, p.y + side.y, p.z + side.z, p.x - side.x, p.y - side.y, p.z - side.z);
    col.push(c.r, c.g, c.b, c.r, c.g, c.b);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function hair(head) {
  const hm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55 });
  const cap = mat(0x2f1a2e, { roughness: 0.55, side: THREE.DoubleSide });
  // 发顶与后脑（正面留出脸）
  const back = mesh(head, new THREE.SphereGeometry(0.163, 28, 20, Math.PI * 0.8, Math.PI * 1.4, 0, Math.PI * 0.72), cap, 0, 0.008, -0.008);
  back.rotation.y = 0;
  mesh(head, new THREE.SphereGeometry(0.164, 28, 10, 0, Math.PI * 2, 0, Math.PI * 0.27), cap, 0, 0.01, -0.004);
  // 刘海
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.2;
    mesh(head, strand([[Math.sin(a * 0.4) * 0.05, 0.168, 0.05], [Math.sin(a) * 0.14, 0.12, Math.cos(a) * 0.145], [Math.sin(a * 1.15) * 0.152, 0.052 - Math.abs(i) * 0.009, Math.cos(a * 1.15) * 0.148]], 0.05, 0x2f1a2e, 0x6a3b52), hm);
  }
  // 披肩长发：分组便于摆动
  const r = rng(2);
  const locks = [];
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * 0.55 + (k / 8) * Math.PI * 0.9;
    const lock = group(head, 0, 0.02, 0);
    for (let j = 0; j < 5; j++) {
      const b = a + (j - 2) * 0.07, s = Math.sin(b), c = Math.cos(b);
      const len = 0.52 + r() * 0.1;
      mesh(lock, strand([[s * 0.1, 0.12, c * 0.11], [s * 0.172, 0, c * 0.17], [s * 0.19, -0.18, c * 0.19 - 0.02], [s * (0.17 + r() * 0.05), -0.33, c * 0.2 - 0.04], [s * 0.15, -len, c * 0.19 - 0.03]], 0.05), hm);
    }
    locks.push(lock);
  }
  // 脸侧发
  for (const s of [-1, 1]) {
    const lock = group(head, 0, 0.02, 0);
    mesh(lock, strand([[s * 0.1, 0.12, 0.09], [s * 0.15, 0, 0.09], [s * 0.15, -0.14, 0.09], [s * 0.13, -0.3, 0.1]], 0.04), hm);
    locks.push(lock);
  }
  return locks;
}

function hand(parent, side) {
  const g = group(parent, 0, -0.27, 0);
  const skin = mat(SKIN, { roughness: 0.65 });
  box(g, 0.062, 0.07, 0.028, skin, 0, -0.035, 0);
  const nailGeo = new THREE.BoxGeometry(0.012, 0.022, 0.005);
  const colors = [], pale = new THREE.Color(0xffd3de), deep = new THREE.Color(0xe04c80);
  const p = nailGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const c = pale.clone().lerp(deep, p.getY(i) < 0 ? 1 : 0); colors.push(c.r, c.g, c.b); }
  nailGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const nail = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, emissive: 0x5a2434 });
  const finger = (x, y, len, tilt) => {
    const f = group(g, x, y, 0);
    f.rotation.z = tilt;
    mesh(f, geo.capsule(0.0075, len), skin, 0, -len / 2 - 0.004, 0);
    mesh(f, nailGeo, nail, 0, -len - 0.002, 0.0085);
  };
  [-0.024, -0.008, 0.008, 0.024].forEach((x, i) => finger(x, -0.07, [0.036, 0.046, 0.048, 0.04][side > 0 ? i : 3 - i], 0));
  finger(-side * 0.033, -0.022, 0.032, -side * 0.65);
  return g;
}

export function createCharacter(scene) {
  const root = group(scene);
  const body = group(root);          // 整体俯仰
  const hips = group(body, 0, 0.9, 0);
  const own = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const mats = { top: own(0xffffff), sleeve: own(0xffffff), legs: own(0x222222), shoes: own(0x704020), coat: own(0xbb3344), skin: own(SKIN) };

  // 躯干（底层始终有内衬）
  const chest = group(hips, 0, 0, 0);
  const lathe = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 20);
  const torsoGeo = lathe([[0.001, -0.02], [0.13, 0], [0.108, 0.13], [0.13, 0.28], [0.135, 0.37], [0.09, 0.43], [0.046, 0.46]]);
  const torso = mesh(chest, torsoGeo, mats.top);
  torso.scale.z = 0.72;
  const turtle = mesh(chest, geo.cyl(0.05, 0.055, 0.07, 14, true), mats.top, 0, 0.47, 0);
  mesh(chest, geo.cyl(0.042, 0.046, 0.1, 12), mats.skin, 0, 0.49, 0);
  const coat = group(chest);
  const coatBody = mesh(coat, lathe([[0.175, -0.16], [0.135, 0.1], [0.152, 0.28], [0.158, 0.37], [0.11, 0.44], [0.07, 0.465]]), mats.coat);
  coatBody.scale.z = 0.76;
  mats.coat.side = THREE.DoubleSide;
  for (let i = 0; i < 3; i++) mesh(coat, geo.sphere(0.012), mat(0xf0e0b0), 0.02, 0.05 + i * 0.1, 0.108 + i * 0.004);

  // 围巾
  const scarfMat = mat(0xf2d7a0, { roughness: 1 });
  const scarf = group(chest, 0, 0.465, 0);
  mesh(scarf, geo.torus(0.077, 0.032), scarfMat).rotation.x = Math.PI / 2;
  const tails = [-1, 1].map((s) => {
    const t = group(scarf, s * 0.045, -0.02, s < 0 ? 0.1 : 0.085);
    box(t, 0.065, 0.26, 0.016, scarfMat, 0, -0.13, 0);
    for (let i = 0; i < 4; i++) box(t, 0.009, 0.04, 0.012, scarfMat, -0.024 + i * 0.016, -0.28, 0);
    return t;
  });

  // 头
  const head = group(chest, 0, 0.64, 0);
  const face = createFace();
  const headMesh = mesh(head, headGeometry(), new THREE.MeshStandardMaterial({ map: face.texture, roughness: 0.65 }));
  const locks = hair(head);

  // 手臂
  const arms = [-1, 1].map((s) => {
    const shoulder = group(chest, s * 0.162, 0.37, 0);
    mesh(shoulder, geo.sphere(0.048), mats.sleeve);
    mesh(shoulder, geo.capsule(0.042, 0.19), mats.sleeve, 0, -0.13, 0);
    const elbow = group(shoulder, 0, -0.26, 0);
    mesh(elbow, geo.sphere(0.039), mats.sleeve);
    mesh(elbow, geo.capsule(0.035, 0.2), mats.sleeve, 0, -0.125, 0);
    const h = hand(elbow, s);
    return { shoulder, elbow, hand: h, s };
  });

  // 腿
  const pelvis = mesh(hips, geo.sphere(0.128), mats.legs, 0, -0.015, 0);
  pelvis.scale.set(1, 0.75, 0.74);
  const legs = [-1, 1].map((s) => {
    const thigh = group(hips, s * 0.07, -0.03, 0);
    mesh(thigh, geo.cyl(0.067, 0.048, 0.42, 14), mats.legs, 0, -0.21, 0);
    const knee = group(thigh, 0, -0.42, 0);
    mesh(knee, geo.sphere(0.048), mats.legs);
    mesh(knee, geo.cyl(0.047, 0.032, 0.4, 14), mats.legs, 0, -0.2, 0);
    const foot = group(knee, 0, -0.4, 0);
    const shoe = mesh(foot, geo.capsule(0.052, 0.09), mats.shoes, 0, -0.018, 0.035);
    shoe.rotation.x = Math.PI / 2;
    const boot = mesh(foot, geo.cyl(0.05, 0.052, 0.13, 14), mats.shoes, 0, 0.045, 0);
    const fin = mesh(foot, geo.cyl(0.14, 0.05, 0.38, 3), mat(0x1fa8b8), 0, -0.04, 0.27);
    fin.rotation.x = Math.PI / 2;
    fin.scale.z = 0.14;
    return { thigh, knee, foot, boot, fin, s };
  });

  // 裙装
  const skirts = {};
  const skirt = (id, len, flare, material) => {
    const s = mesh(hips, new THREE.CylinderGeometry(0.115, flare, len, 28, 1, true), material, 0, 0.07 - len / 2, 0);
    s.scale.z = 0.82;
    skirts[id] = s;
  };
  skirt('plaid', 0.38, 0.23, plaid());
  skirt('long', 0.72, 0.28, new THREE.MeshStandardMaterial({ color: COLORS.dress.long, side: THREE.DoubleSide }));
  skirt('navy', 0.46, 0.25, new THREE.MeshStandardMaterial({ color: COLORS.dress.navy, side: THREE.DoubleSide, flatShading: true }));

  // 浴巾：从胸口到膝部的严密包裹
  const towel = group(hips);
  const towelMat = new THREE.MeshStandardMaterial({ color: 0xfdf1f3, roughness: 1, side: THREE.DoubleSide });
  const wrap = mesh(towel, lathe([[0.19, -0.42], [0.16, -0.05], [0.13, 0.13], [0.15, 0.28], [0.146, 0.36], [0.12, 0.375]]), towelMat);
  wrap.scale.z = 0.8;
  mesh(towel, geo.torus(0.138, 0.016), towelMat, 0, 0.365, 0).rotation.x = Math.PI / 2;
  towel.children[1].scale.y = 0.8;

  // 翅膀
  const wings = [-1, 1].map((s) => {
    const w = group(chest, s * 0.05, 0.3, -0.12);
    const wm = new THREE.MeshStandardMaterial({ color: 0xdff2ff, emissive: 0x6fb8ff, emissiveIntensity: 0.45, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const f = mesh(w, geo.sphere(0.1, 10, 8), wm, s * (0.18 + i * 0.13), 0.2 - i * 0.055, -i * 0.012);
      f.scale.set(0.8, 2.7 - i * 0.22, 0.08);
      f.rotation.z = s * (0.7 + i * 0.14);
    }
    return { w, s };
  });

  // 潜水装备
  const dive = group(chest);
  for (const s of [-1, 1]) mesh(dive, geo.capsule(0.055, 0.26), mat(0xf2c030, { metalness: 0.5, roughness: 0.3 }), s * 0.06, 0.22, -0.17);
  box(dive, 0.28, 0.03, 0.02, mat(0x222a32), 0, 0.3, 0.11);
  const goggles = group(head, 0, 0.012, 0.15);
  for (const s of [-1, 1]) {
    mesh(goggles, geo.torus(0.038, 0.009), mat(0x1fa8b8), s * 0.047, 0, 0);
    mesh(goggles, geo.sphere(0.034), mat(0xbfefff, { transparent: true, opacity: 0.3, roughness: 0.02 }), s * 0.047, 0, 0).scale.z = 0.2;
  }
  mesh(goggles, geo.capsule(0.012, 0.12), mat(0x1fa8b8), 0.14, 0.03, -0.04);

  // 手持物与鱼竿
  const held = group(chest, 0, 0.1, 0.34);
  let heldKey = '';
  const rod = group(chest, 0.14, 0.12, 0.25);
  const stick = mesh(rod, geo.cyl(0.008, 0.014, 1.7, 6), mat(0x6a4a2a), 0, 0.4, 0.7);
  stick.rotation.x = 1.05;
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.82, 1.44), new THREE.Vector3(0, -1.1, 2.6)]), new THREE.LineBasicMaterial({ color: 0xdddddd }));
  rod.add(line);
  const bobber = mesh(rod, geo.sphere(0.05), mat(0xe03040, { emissive: 0x801020 }), 0, -1.1, 2.6);

  let pitch = 0, blend = 0;

  function dress(outfit, bathing) {
    towel.visible = bathing;
    mats.top.color.set(bathing ? SKIN : COLORS.top[outfit.top]);
    const coatOn = !bathing && outfit.coat !== 'none';
    coat.visible = coatOn;
    if (coatOn) mats.coat.color.set(COLORS.coat[outfit.coat]);
    mats.sleeve.color.set(bathing ? SKIN : coatOn ? COLORS.coat[outfit.coat] : COLORS.top[outfit.top]);
    mats.legs.color.set(bathing ? SKIN : COLORS.legs[outfit.legs]);
    mats.shoes.color.set(bathing ? SKIN : COLORS.shoes[outfit.shoes]);
    for (const [id, s] of Object.entries(skirts)) s.visible = !bathing && outfit.dress === id;
    turtle.visible = !bathing && outfit.top === 'turtle';
    scarf.visible = !bathing;
    for (const l of legs) l.boot.visible = !bathing && outfit.shoes !== 'red';
  }

  return {
    root, face, headMesh, head,
    parts: { towel, coat, wings, dive, goggles },
    update(t, dt, game) {
      const p = game.player, pose = game.pose;
      const kind = pose?.kind;
      const bathing = kind === 'bath';
      dress(game.outfit, bathing);
      root.visible = kind !== 'drive' && game.space !== 'fantasy';
      root.position.set(p.x, p.y, p.z);
      root.rotation.y = p.yaw;
      body.rotation.set(0, 0, 0);
      body.position.set(0, 0, 0);
      hips.position.y = 0.9;
      chest.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      for (const a of arms) { a.shoulder.rotation.set(0, 0, a.s * 0.1); a.elbow.rotation.set(-0.08, 0, 0); a.hand.rotation.set(0, 0, 0); }
      for (const l of legs) { l.thigh.rotation.set(0, 0, 0); l.knee.rotation.set(0, 0, 0); l.foot.rotation.set(0, 0, 0); }

      const swimming = p.mode === 'swim' && !pose;
      const flying = p.mode === 'fly' && !pose;
      blend = damp(blend, Math.min(1, p.speed / 2.7), 8, dt);
      let wantPitch = 0;

      if (swimming) {
        const fast = Math.min(1, p.speed / 2);
        wantPitch = 1.35 * fast + 0.12;
        const s = t * (2.2 + fast * 3);
        for (const a of arms) {
          const k = s + (a.s > 0 ? Math.PI : 0);
          a.shoulder.rotation.set(fast > 0.3 ? -Math.PI * 0.5 - Math.sin(k) * 1.4 : -0.5 + Math.sin(s) * 0.3, 0, a.s * (0.35 + (1 - fast) * 0.7 + Math.cos(k) * 0.25));
          a.elbow.rotation.x = -0.35 - Math.max(0, Math.cos(k)) * 0.5;
        }
        for (const l of legs) { l.thigh.rotation.x = Math.sin(s * 1.7 + (l.s > 0 ? Math.PI : 0)) * 0.42; l.knee.rotation.x = 0.25; l.foot.rotation.x = 0.7; }
        head.rotation.x = -wantPitch * 0.62;
      } else if (flying) {
        const fast = Math.min(1, p.speed / 6);
        wantPitch = 0.12 + fast * 0.65;
        for (const a of arms) a.shoulder.rotation.set(0.25 + fast * 0.4, 0, a.s * (0.75 - fast * 0.4 + Math.sin(t * 2) * 0.05));
        for (const l of legs) { l.thigh.rotation.x = 0.12 + l.s * 0.08; l.knee.rotation.x = 0.35 + Math.sin(t * 1.5 + l.s) * 0.08; l.foot.rotation.x = 0.5; }
        head.rotation.x = -wantPitch * 0.7;
      } else if (!pose || kind === 'pet') {
        const run = p.speed > 3.4 ? 1 : 0;
        const phase = (p.stride / STRIDE) * Math.PI;
        const amp = blend * (run ? 0.85 : 0.48);
        for (const l of legs) {
          const k = phase + (l.s > 0 ? Math.PI : 0);
          l.thigh.rotation.x = -Math.cos(k) * amp;
          l.knee.rotation.x = Math.max(0, Math.sin(k)) * amp * (run ? 1.7 : 1.1);
        }
        for (const a of arms) {
          a.shoulder.rotation.x = Math.cos(phase + (a.s > 0 ? Math.PI : 0)) * amp * 0.75;
          a.elbow.rotation.x = -0.12 - run * blend * 1.1;
        }
        hips.position.y = 0.9 + Math.abs(Math.sin(phase)) * 0.025 * blend - (run ? 0.02 : 0);
        wantPitch = run * blend * 0.17;
        if (p.crouch) { hips.position.y = 0.55; for (const l of legs) { l.thigh.rotation.x -= 1.25; l.knee.rotation.x += 2.1; l.foot.rotation.x -= 0.85; } wantPitch = 0.28; }
        if (!p.grounded && p.mode === 'walk') for (const l of legs) { l.thigh.rotation.x = -0.55; l.knee.rotation.x = 1; }
        if (kind === 'pet') {
          hips.position.y = 0.55;
          for (const l of legs) { l.thigh.rotation.x = -1.25; l.knee.rotation.x = 2.1; l.foot.rotation.x = -0.85; }
          arms[1].shoulder.rotation.set(-0.85 + Math.sin(t * 7) * 0.18, 0, 0.05);
          arms[1].elbow.rotation.x = -0.35 + Math.sin(t * 7) * 0.2;
        }
      } else if (kind === 'sit' || kind === 'bath') {
        const seatH = kind === 'bath' ? 0.18 : 0.52;
        hips.position.y = seatH;
        for (const l of legs) { l.thigh.rotation.x = -1.5; l.knee.rotation.x = kind === 'bath' ? 0.15 : 1.5; }
        for (const a of arms) { a.shoulder.rotation.x = -0.35; a.elbow.rotation.x = -0.75; }
        if (pose.eating > 0) { arms[1].shoulder.rotation.x = -0.9 - Math.abs(Math.sin(t * 4)) * 0.4; arms[1].elbow.rotation.x = -1.6; }
        if (game.carry?.kind === 'book') for (const a of arms) { a.shoulder.rotation.set(-0.6, 0, -a.s * 0.18); a.elbow.rotation.x = -1.15; }
      } else if (kind === 'lie') {
        body.rotation.x = -Math.PI / 2;
        body.position.set(0, SEATS[pose.seat] ? 0.7 : 0, 0.85);
      } else if (kind === 'climb') {
        for (const a of arms) { a.shoulder.rotation.x = -2.5 + Math.sin(t * 8 + a.s) * 0.4; a.elbow.rotation.x = -0.4; }
        for (const l of legs) { l.thigh.rotation.x = -0.5 + Math.sin(t * 8 - l.s) * 0.45; l.knee.rotation.x = 0.9; }
      } else if (kind === 'fish' || kind === 'wash' || kind === 'bowl') {
        for (const a of arms) { a.shoulder.rotation.set(-0.7, 0, -a.s * 0.12); a.elbow.rotation.x = -0.65 + (kind === 'wash' ? Math.sin(t * 9 + a.s) * 0.2 : 0); }
        if (kind === 'wash') wantPitch = 0.25;
      }
      pitch = damp(pitch, wantPitch, 5, dt);
      if (kind !== 'lie') {
        // 绕髋部俯仰
        const hy = hips.position.y;
        body.rotation.x = pitch;
        body.position.y = hy - hy * Math.cos(pitch);
        body.position.z = -hy * Math.sin(pitch);
      }

      const key = game.carry ? `${game.carry.kind}:${game.carry.id}` : '';
      if (key !== heldKey) {
        heldKey = key;
        held.clear();
        if (game.carry) held.add(makeServing(game.carry));
      }
      held.visible = !!game.carry && !swimming && !flying && !bathing;
      if (held.visible && kind !== 'sit') for (const a of arms) { a.shoulder.rotation.set(-0.45, 0, -a.s * 0.08); a.elbow.rotation.x = -1.05; }
      rod.visible = kind === 'fish';
      if (rod.visible) bobber.position.y = -1.1 + (pose.state === 'bite' ? Math.sin(t * 28) * 0.12 : Math.sin(t * 2) * 0.03);

      // 头发与围巾轻摆
      const wind = (swimming ? 0.5 : flying ? 0.45 : 0) + blend * 0.22;
      locks.forEach((l, i) => {
        l.rotation.x = Math.sin(t * 1.8 + i * 0.8) * 0.035 + (i < 9 ? wind * 0.55 : wind * 0.2) - (kind === 'lie' ? 0 : pitch * (swimming ? 0.15 : 0.35));
        l.rotation.z = Math.sin(t * 1.3 + i) * 0.03;
      });
      tails.forEach((s, i) => {
        s.rotation.x = -wind * 0.9 + Math.sin(t * 2.3 + i * 2) * 0.1 - pitch * 0.6;
        s.rotation.z = Math.sin(t * 1.7 + i) * 0.08;
      });
      const wingOpen = flying ? 1 : 0;
      for (const { w, s } of wings) {
        const cur = w.userData.open ?? 0;
        w.userData.open = damp(cur, wingOpen, 5, dt);
        w.visible = w.userData.open > 0.03;
        w.scale.setScalar(Math.max(0.01, w.userData.open));
        w.rotation.y = s * (0.25 + Math.sin(t * 4.2) * 0.35);
      }
      dive.visible = goggles.visible = swimming;
      for (const l of legs) l.fin.visible = swimming;
    },
    /** 第一人称时隐藏头部；镜子渲染前临时恢复。 */
    setFirstPerson(on) { head.visible = !on; scarf.scale.setScalar(on ? 0.001 : 1); },
  };
}
