import * as THREE from 'three';
import { CORAL_CENTERS, WHALE_HALF, WHALE_RADIUS } from '../core/ocean.js';
import { terrainHeight, coastZ } from '../core/terrain.js';
import { rng } from '../core/math.js';
import { geo, mat, glow, mesh, group, dotTexture, canvasTexture } from './kit.js';

const stripes = () => {
  const t = canvasTexture(64, 32, (x) => {
    x.fillStyle = '#ff7a1a'; x.fillRect(0, 0, 64, 32);
    for (const u of [10, 30, 50]) { x.fillStyle = '#111'; x.fillRect(u - 1, 0, 9, 32); x.fillStyle = '#fff'; x.fillRect(u + 1, 0, 5, 32); }
  });
  return t;
};

function fishModel(kind, clownMap) {
  const g = group(null);
  const color = { silver: 0xbcd3e6, blue: 0x2f78e0, edible: 0xd89a4a, toxic: 0xb8d838, shark: 0x6c7f92, clown: 0xff7a1a }[kind];
  const body = kind === 'clown'
    ? new THREE.MeshStandardMaterial({ map: clownMap, roughness: 0.5 })
    : mat(color, { roughness: 0.35, metalness: kind === 'silver' ? 0.5 : 0.1, emissive: color, emissiveIntensity: 0.12 });
  const fin = mat(color, { emissive: color, emissiveIntensity: 0.1 });
  const b = mesh(g, geo.sphere(0.5, 16, 12), body);
  b.rotation.y = kind === 'clown' ? Math.PI / 2 : 0;
  const long = { shark: [0.5, 0.55, 1.9], toxic: [0.75, 0.75, 0.9], edible: [0.36, 0.6, 1.2], silver: [0.2, 0.36, 1.1], blue: [0.28, 0.65, 0.95], clown: [1.1, 0.62, 0.42] }[kind];
  b.scale.set(...long);
  const len = kind === 'clown' ? 1.1 : long[2];
  const tail = group(g, 0, 0, -len * 0.48);
  const t = mesh(tail, geo.cone(0.3, 0.45, 4), fin, 0, 0, -0.18);
  t.rotation.x = Math.PI / 2;
  t.scale.set(0.15, 1, kind === 'shark' ? 1.6 : 1.1);
  for (const s of [-1, 1]) mesh(g, geo.sphere(0.04, 8, 6), mat(0x101018), s * (kind === 'clown' ? 0.19 : long[0] * 0.42), 0.07, len * 0.33);
  if (kind === 'shark') {
    const dorsal = mesh(g, geo.cone(0.22, 0.5, 4), fin, 0, 0.42, -0.1);
    dorsal.scale.x = 0.2; dorsal.rotation.x = -0.45;
    for (const s of [-1, 1]) { const p = mesh(g, geo.cone(0.18, 0.55, 4), fin, s * 0.42, -0.1, 0.15); p.rotation.z = -s * 1.9; p.scale.z = 0.18; }
    mesh(g, geo.sphere(0.22), mat(0xdfe6ee), 0, -0.14, 0.45).scale.set(0.9, 0.4, 1.8);
  }
  if (kind === 'toxic') for (let i = 0; i < 26; i++) {
    const a = i * 2.4, y = 1 - (i / 25) * 2, r = Math.sqrt(1 - y * y);
    const s = mesh(g, geo.cone(0.025, 0.14, 4), mat(0x6a4a1a), Math.cos(a) * r * 0.4, y * 0.4, Math.sin(a) * r * 0.45);
    s.lookAt(s.position.clone().multiplyScalar(2));
    s.rotateX(Math.PI / 2);
  }
  g.userData.tail = tail;
  return g;
}

function jelly(i) {
  const g = group(null);
  const color = [0xff8fe0, 0x8fe8ff, 0xb59bff][i % 3];
  const m = mat(color, { transparent: true, opacity: 0.55, emissive: color, emissiveIntensity: 0.6, side: 2, depthWrite: false });
  const bell = mesh(g, new THREE.SphereGeometry(0.45, 18, 10, 0, 6.283, 0, 1.7), m);
  for (let k = 0; k < 7; k++) mesh(g, geo.cyl(0.012, 0.005, 0.9, 5), m, Math.cos(k) * 0.28, -0.48, Math.sin(k) * 0.28);
  g.userData.bell = bell;
  return g;
}

function crab() {
  const g = group(null);
  const m = mat(0xd9482a, { roughness: 0.5 });
  mesh(g, geo.sphere(0.4), m).scale.set(1.1, 0.5, 0.8);
  const legs = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const l = mesh(g, geo.capsule(0.04, 0.35), m, s * 0.52, -0.08, -0.22 + i * 0.2); l.rotation.z = s * 1.15; legs.push(l); }
    mesh(g, geo.sphere(0.14), m, s * 0.45, 0.04, 0.42).scale.set(0.8, 0.6, 1.2);
    mesh(g, geo.sphere(0.06), mat(0x111111), s * 0.13, 0.22, 0.27);
  }
  g.userData.legs = legs;
  return g;
}

function whaleModel() {
  const g = group(null);
  const back = mat(0x365a86, { roughness: 0.55, emissive: 0x0a1c36, emissiveIntensity: 0.8 });
  const belly = mat(0xaec2da, { roughness: 0.6, emissive: 0x203048, emissiveIntensity: 0.6 });
  const L = WHALE_HALF * 2, R = WHALE_RADIUS;
  const profile = [[0.02, -0.5], [0.12, -0.43], [0.32, -0.32], [0.68, -0.14], [0.95, 0.05], [1, 0.22], [0.9, 0.36], [0.62, 0.46], [0.02, 0.5]]
    .map(([r, z]) => new THREE.Vector2(r * R, z * L));
  const body = mesh(g, new THREE.LatheGeometry(profile, 28), back);
  body.rotation.x = Math.PI / 2;
  mesh(g, geo.sphere(1, 24, 16), belly, 0, -R * 0.45, 2.5).scale.set(R * 0.82, R * 0.58, L * 0.34);
  const tail = group(g, 0, 0, -L * 0.48);
  for (const s of [-1, 1]) { const f = mesh(tail, geo.sphere(1), back, s * 2.4, 0, -1.2); f.scale.set(2.8, 0.22, 1.2); f.rotation.y = -s * 0.45; }
  for (const s of [-1, 1]) {
    const f = mesh(g, geo.sphere(1), back, s * (R + 0.8), -1.6, 3.5);
    f.scale.set(2.4, 0.25, 0.9);
    f.rotation.set(0, s * 0.4, -s * 0.45);
    mesh(g, geo.sphere(0.22), mat(0x06070a, { roughness: 0.1 }), s * 2.75, -0.5, L * 0.36);
    mesh(g, geo.sphere(0.07), glow(0xffffff, 1), s * 2.96, -0.42, L * 0.37);
  }
  g.userData.tail = tail;
  return g;
}

function reef(scene) {
  const r = rng(41);
  const colors = [0xff6f7d, 0xffb347, 0xc77dff, 0x4fd8c0, 0xff9ad5];
  const g = group(scene);
  const place = (x, z) => {
    if (z < coastZ(x) + 6 || (x > -40 && x < -6 && z > 40 && z < 82)) return;
    const y = terrainHeight(x, z);
    const type = Math.floor(r() * 3), color = colors[Math.floor(r() * colors.length)];
    const m = mat(color, { emissive: color, emissiveIntensity: 0.25 });
    const c = group(g, x, y, z);
    c.scale.setScalar(0.6 + r() * 1.2);
    if (type === 0) for (let i = 0; i < 5; i++) { const b = mesh(c, geo.capsule(0.09, 0.7), m, (r() - 0.5) * 0.6, 0.4, (r() - 0.5) * 0.6); b.rotation.set((r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.9); }
    else if (type === 1) mesh(c, geo.sphere(0.45, 10, 8), m, 0, 0.2, 0).scale.y = 0.7;
    else for (let i = 0; i < 4; i++) mesh(c, geo.cyl(0.14, 0.06, 0.5 + i * 0.18, 8, true), m, (i - 1.5) * 0.22, 0.3 + i * 0.08, r() * 0.3);
  };
  for (const [cx, cz] of CORAL_CENTERS) for (let i = 0; i < 26; i++) place(cx + (r() - 0.5) * 12, cz + (r() - 0.5) * 12);
  for (let i = 0; i < 120; i++) place(-80 + r() * 160, 40 + r() * 100);
  // 海草
  const weed = new THREE.InstancedMesh(geo.cone(0.09, 1.6, 4), mat(0x2f7a4f), 300);
  const o = new THREE.Object3D();
  for (let i = 0; i < 300; i++) {
    const x = -85 + r() * 170, z = coastZ(x) + 6 + r() * 100;
    const hide = x > -40 && x < -6 && z > 40 && z < 82;
    o.position.set(x, hide ? -80 : terrainHeight(x, z) + 0.6, z);
    o.rotation.set((r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4);
    o.scale.setScalar(0.5 + r());
    o.updateMatrix();
    weed.setMatrixAt(i, o.matrix);
  }
  g.add(weed);
  return g;
}

export function createOceanView(scene, ocean) {
  const root = group(scene);
  const reefGroup = reef(root);
  const clownMap = stripes();
  const views = new Map(ocean.creatures.map((c, i) => {
    const v = c.kind === 'jelly' ? jelly(i) : c.kind === 'crab' ? crab() : fishModel(c.kind, clownMap);
    v.rotation.order = 'YXZ';
    v.scale.setScalar(c.size * (c.kind === 'shark' ? 1.8 : 1));
    root.add(v);
    return [c, v];
  }));
  const whale = whaleModel();
  whale.rotation.order = 'YXZ';
  root.add(whale);

  // 喷水
  const N = 260;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const splash = new THREE.Points(g, new THREE.PointsMaterial({ map: dotTexture(), color: 0xe8f6ff, size: 0.45, transparent: true, depthWrite: false }));
  splash.frustumCulled = false;
  splash.visible = false;
  scene.add(splash);
  let life = 0;
  const r = rng(3);

  // 水中浮尘
  const motes = new Float32Array(500 * 3);
  for (let i = 0; i < motes.length; i += 3) { motes[i] = (r() - 0.5) * 30; motes[i + 1] = (r() - 0.5) * 20; motes[i + 2] = (r() - 0.5) * 30; }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.BufferAttribute(motes, 3));
  const dust = new THREE.Points(mg, new THREE.PointsMaterial({ map: dotTexture(), color: 0x9fd8e8, size: 0.06, transparent: true, opacity: 0.6, depthWrite: false }));
  scene.add(dust);

  return {
    root,
    burst(x, y, z, strength = 1) {
      splash.visible = true;
      life = 2.6;
      for (let i = 0; i < N; i++) {
        const a = r() * 6.283, s = r() * 2.2 * strength;
        pos.set([x + Math.cos(a) * 0.3, y + r() * 0.3, z + Math.sin(a) * 0.3], i * 3);
        vel.set([Math.cos(a) * s * 0.7, (2 + r() * 9) * strength, Math.sin(a) * s * 0.7], i * 3);
      }
    },
    update(t, dt, camera) {
      const underwaterView = camera.position.y < 1.5;
      reefGroup.visible = underwaterView;
      const alive = new Set(ocean.creatures);
      for (const [c, v] of views) if (!alive.has(c)) v.visible = false;
      ocean.creatures.forEach((c, i) => {
        const v = views.get(c);
        if (!v) return;
        const far = Math.hypot(c.x - camera.position.x, c.z - camera.position.z);
        v.visible = far < 65 && (underwaterView || far < 30);
        if (!v.visible) return;
        v.position.set(c.x, c.y, c.z);
        if (c.kind === 'jelly') {
          const k = Math.sin(t * 2.2 + i);
          v.userData.bell.scale.set(1 + k * 0.12, 1 - k * 0.18, 1 + k * 0.12);
        } else if (c.kind === 'crab') {
          v.rotation.y = c.yaw + Math.PI / 2;
          v.userData.legs.forEach((l, k) => (l.rotation.x = Math.sin(t * 8 + k) * 0.3));
        } else {
          v.rotation.set(-c.pitch, c.yaw, 0);
          v.userData.tail.rotation.y = Math.sin(t * (c.chasing ? 13 : 7) + i) * 0.45;
        }
      });
      const w = ocean.whale;
      whale.position.set(w.x, w.y, w.z);
      whale.rotation.set(-w.pitch, w.yaw, 0);
      whale.userData.tail.rotation.x = Math.sin(t * 1.1) * 0.28;
      whale.visible = Math.hypot(w.x - camera.position.x, w.z - camera.position.z) < 130;

      if (life > 0) {
        life -= dt;
        for (let i = 0; i < N; i++) {
          vel[i * 3 + 1] -= 9 * dt;
          for (let k = 0; k < 3; k++) pos[i * 3 + k] += vel[i * 3 + k] * dt;
        }
        g.attributes.position.needsUpdate = true;
        splash.visible = life > 0;
      }
      dust.visible = camera.position.y < -0.3;
      if (dust.visible) {
        dust.position.set(Math.round(camera.position.x / 10) * 10 + Math.sin(t * 0.2), Math.round(camera.position.y / 8) * 8 + Math.sin(t * 0.13), Math.round(camera.position.z / 10) * 10);
      }
    },
  };
}

export function createCatView(scene) {
  const g = group(scene);
  const r = rng(19);
  const orange = new THREE.Color(0xf09a3a), stripe = new THREE.Color(0xc8661c), cream = new THREE.Color(0xfbe4c0);
  const skin = mat(0xe88f34, { roughness: 1 });
  const tuftGeo = new THREE.ConeGeometry(0.014, 0.062, 4);
  tuftGeo.translate(0, 0.022, 0);
  const tuftMat = new THREE.MeshStandardMaterial({ roughness: 1 });
  // 在椭球表面铺短绒，做出蓬松毛发
  const furBall = (parent, rx, ry, rz, count, y = 0, z = 0) => {
    const grp = group(parent, 0, y, z);
    mesh(grp, geo.sphere(1, 18, 14), skin).scale.set(rx, ry, rz);
    const inst = new THREE.InstancedMesh(tuftGeo, tuftMat, count);
    const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const v = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996, s = Math.sqrt(1 - v * v);
      const d = [Math.cos(a) * s, v, Math.sin(a) * s];
      o.position.set(d[0] * rx * 0.96, d[1] * ry * 0.96, d[2] * rz * 0.96);
      n.set(d[0] / rx, d[1] / ry, d[2] / rz).normalize();
      n.z -= 0.8; n.y -= 0.2; n.normalize();
      o.quaternion.setFromUnitVectors(up, n);
      o.scale.setScalar(0.7 + r() * 0.7);
      o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
      c.copy(d[1] < -0.35 ? cream : Math.sin(d[2] * 13) > 0.55 && d[1] > 0 ? stripe : orange).offsetHSL(0, 0, (r() - 0.5) * 0.06);
      inst.setColorAt(i, c);
    }
    grp.add(inst);
    return grp;
  };
  const body = group(g, 0, 0.23, 0);
  furBall(body, 0.13, 0.13, 0.22, 620);
  const head = group(body, 0, 0.12, 0.22);
  furBall(head, 0.11, 0.1, 0.095, 320);
  for (const s of [-1, 1]) {
    mesh(head, geo.cone(0.045, 0.09, 4), skin, s * 0.062, 0.11, 0).rotation.z = -s * 0.25;
    mesh(head, geo.cone(0.023, 0.05, 4), mat(0xf4a8a8), s * 0.062, 0.105, 0.02).rotation.z = -s * 0.25;
    mesh(head, geo.sphere(0.019), mat(0x2a6a30, { roughness: 0.1, emissive: 0x143a18 }), s * 0.043, 0.015, 0.103);
    for (const dy of [-0.01, 0.008]) mesh(head, geo.cyl(0.0012, 0.0012, 0.12, 4), mat(0xffffff), s * 0.095, -0.03 + dy, 0.095).rotation.z = Math.PI / 2 + s * dy * 8;
  }
  const eyes = head.children.filter((c) => c.geometry === geo.sphere(0.019));
  mesh(head, geo.sphere(0.036), mat(0xfbe4c0), 0, -0.032, 0.09).scale.set(1.3, 0.8, 0.8);
  mesh(head, geo.sphere(0.012), mat(0xd96a7a), 0, -0.012, 0.122);
  const legs = [];
  for (const x of [-0.075, 0.075]) for (const z of [-0.12, 0.13]) {
    const l = group(body, x, -0.06, z);
    mesh(l, geo.capsule(0.032, 0.11), skin, 0, -0.08, 0);
    mesh(l, geo.sphere(0.037), mat(0xfbe4c0), 0, -0.15, 0.012);
    legs.push(l);
  }
  const tail = [];
  let parent = group(body, 0, 0.04, -0.2);
  for (let i = 0; i < 7; i++) {
    const seg = group(parent, 0, 0, i ? -0.06 : 0);
    furBall(seg, 0.034 - i * 0.002, 0.034 - i * 0.002, 0.05, 50, 0, -0.03);
    tail.push(seg);
    parent = seg;
  }
  let phase = 0;
  return {
    g,
    update(t, dt, cat) {
      g.position.set(cat.x, cat.y, cat.z);
      g.rotation.y = cat.yaw;
      phase += cat.speed * dt * 9;
      const sit = cat.state === 'sit' || cat.state === 'petted';
      const sleep = cat.state === 'sleep';
      body.position.y = sleep ? 0.2 : sit ? 0.2 : 0.23 + Math.abs(Math.sin(phase)) * (cat.speed > 2 ? 0.05 : 0.012);
      body.rotation.x = sit ? -0.42 : 0;
      head.rotation.x = sit ? 0.4 : sleep ? 0.55 : 0;
      head.position.y = sleep ? 0.02 : 0.12;
      head.rotation.z = cat.state === 'petted' ? Math.sin(t * 3) * 0.18 : 0;
      for (const e of eyes) e.scale.y = sleep || cat.state === 'petted' ? 0.15 : 1;
      legs.forEach((l, i) => {
        const front = i % 2 === 1;
        l.visible = !sleep;
        l.rotation.x = sit ? (front ? 0.42 : -0.9) : cat.speed ? Math.sin(phase + (i === 0 || i === 3 ? 0 : Math.PI)) * (cat.speed > 2 ? 0.9 : 0.5) : 0;
      });
      tail.forEach((s, i) => {
        s.rotation.x = sleep ? 0 : i ? 0.16 : sit ? 0.1 : 0.5;
        s.rotation.y = sleep ? 0.45 : Math.sin(t * 2.4 - i * 0.55) * 0.18;
      });
      const breathe = sleep ? 1 + Math.sin(t * 2) * 0.035 : 1;
      body.scale.set(1, breathe, 1);
    },
  };
}
