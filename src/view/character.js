// 主角：Tripo 高模减面、重新烘焙后的绑骨模型（public/models/hero.glb）。
// 骨骼的初始朝向都与世界轴对齐，所以姿势可以直接写成“肢体朝哪个方向”。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SEATS } from '../core/layout.js';
import { STRIDE } from '../core/game.js';
import { TINTS } from '../core/data.js';
import { geo, mat, mesh, group } from './kit.js';
import { makeServing, menu } from './food.js';
import { GAITS } from './gaits.js';
import { clamp, damp, wrapAngle } from '../core/math.js';

export const HERO_SCALE = 1.66;
const S = HERO_SCALE, RAD = Math.PI / 180, SIDES = ['L', 'R'];

export async function loadHero(onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync(__MODELS__['hero.glb'], (e) => onProgress?.(e.total ? e.loaded / e.total : 0));
}

const sample = (table, phase) => {
  const n = table.length, f = (((phase % 1) + 1) % 1) * n, i = Math.floor(f), k = f - i;
  return table[i % n] * (1 - k) + table[(i + 1) % n] * k;
};

/** 脸部贴图 = 模型原贴图 + 玩家化妆层。 */
function createFace(material) {
  const source = material.map.image, W = source.width, H = source.height;
  const canvas = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  const paint = canvas(), out = canvas();
  const p = paint.getContext('2d', { willReadFrequently: true }), o = out.getContext('2d');
  const texture = new THREE.CanvasTexture(out);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  material.map = texture;
  const compose = () => { o.drawImage(source, 0, 0); o.globalAlpha = 0.8; o.drawImage(paint, 0, 0); o.globalAlpha = 1; texture.needsUpdate = true; };
  compose();
  const history = [];
  let last = null;
  return {
    texture, history,
    begin() {
      history.push(p.getImageData(0, 0, W, H));
      if (history.length > 20) history.shift();
      last = null;
    },
    stroke(uv, color, size, erase) {
      const x = uv.x * W, y = uv.y * H, r = size * 1.3;
      p.save();
      p.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
      p.globalAlpha = erase ? 1 : 0.6;
      p.strokeStyle = p.fillStyle = color; p.lineWidth = r * 2; p.lineCap = 'round';
      if (last && Math.hypot(last[0] - x, last[1] - y) < 120) { p.beginPath(); p.moveTo(...last); p.lineTo(x, y); p.stroke(); }
      else { p.beginPath(); p.arc(x, y, r, 0, 7); p.fill(); }
      p.restore();
      last = [x, y];
      compose();
    },
    undo() { const d = history.pop(); if (d) { p.putImageData(d, 0, 0); compose(); } },
    clear() { this.begin(); p.clearRect(0, 0, W, H); compose(); },
    painted() { const d = p.getImageData(0, 0, W, H).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; },
  };
}

/** 角色专用着色：轮廓光（夜里也能看清）、按部位换色、眨眼。 */
function heroShading(m, shared) {
  const tint = { value: new THREE.Color() }, on = { value: 0 };
  m.userData.tint = (hex) => { on.value = hex === null ? 0 : 1; if (hex !== null) tint.value.set(hex); };
  const recolor = {
    Coat: 'diffuseColor.rgb = mix(diffuseColor.rgb, uTint * clamp(lum / 0.042, 0.0, 2.6), uTintOn * (1.0 - smoothstep(0.84, 0.95, sat)));',
    Kimono: 'diffuseColor.rgb = mix(diffuseColor.rgb, uTint * clamp(lum / 0.36, 0.0, 2.2), uTintOn * smoothstep(0.32, 0.55, sat));',
    Hair: 'diffuseColor.rgb = mix(diffuseColor.rgb, uTint * clamp(lum / 0.24, 0.0, 2.2), uTintOn * smoothstep(0.7, 0.9, sat));',
  }[m.name] ?? '';
  const blink = m.name !== 'Face' ? '' : `
    for (int i = 0; i < 2; i++) {
      vec2 c = i == 0 ? vec2(0.322, 0.428) : vec2(0.661, 0.42);
      vec2 q = (vMapUv - c) / vec2(0.088, 0.082);
      float inside = 1.0 - smoothstep(0.85, 1.0, length(q));
      float lid = mix(-1.15, 0.62 - q.x * q.x * 0.3, uBlink);
      vec3 skin = texture2D(map, vec2(0.492, 0.40)).rgb * 0.95;
      vec3 closed = mix(skin, vec3(0.03, 0.014, 0.012), smoothstep(0.17, 0.05, abs(q.y - lid)) * step(0.02, uBlink));
      diffuseColor.rgb = mix(diffuseColor.rgb, closed, inside * smoothstep(0.12, 0.0, q.y - lid) * step(0.02, uBlink));
    }`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTint: tint, uTintOn: on }, shared);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uTint, uRim; uniform float uTintOn, uBlink, uFill;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), sat = (hi - lo) / max(hi, 1e-4); ${recolor} } ${blink}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float edge = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 3.0);
          totalEmissiveRadiance += diffuseColor.rgb * uFill + uRim * edge * (0.25 + diffuseColor.rgb); }`);
  };
  m.customProgramCacheKey = () => `hero-${m.name}`;
  m.side = THREE.DoubleSide;
  m.shadowSide = THREE.DoubleSide;
  for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 8;
}

// 摆动链：stiff 越大越硬；hang 为受重力垂向地面的程度；air 为迎风后摆的程度。
const CHAINS = [
  ...['HairL', 'HairC', 'HairR'].map((n) => ({ n, len: 3, parent: 'Head', stiff: 70, hang: 0.75, air: 1 })),
  ...['LockL', 'LockR'].map((n) => ({ n, len: 2, parent: 'Chest', stiff: 90, hang: 0.55, air: 0.35 })),
  ...['FL', 'SL', 'BL', 'BR', 'SR', 'FR'].map((k) => ({ n: `Coat${k}`, len: 2, parent: 'Hips', stiff: 80, hang: 0.45, air: 0.55, zone: k[0], side: k[1] })),
  ...SIDES.map((s) => ({ n: `Sleeve${s}`, len: 1, parent: `ForeArm${s}`, stiff: 75, hang: 0.62, air: 0.3 })),
];
const MAIN = ['Hips', 'Spine', 'Chest', 'Neck', 'Head', ...SIDES.flatMap((s) => [`UpperArm${s}`, `ForeArm${s}`, `Hand${s}`, `Thigh${s}`, `Shin${s}`, `Foot${s}`])];
const PARENT = { Spine: 'Hips', Chest: 'Spine', Neck: 'Chest', Head: 'Neck' };
for (const s of SIDES) Object.assign(PARENT, { [`UpperArm${s}`]: 'Chest', [`ForeArm${s}`]: `UpperArm${s}`, [`Hand${s}`]: `ForeArm${s}`, [`Thigh${s}`]: 'Hips', [`Shin${s}`]: `Thigh${s}`, [`Foot${s}`]: `Shin${s}` });

export function createCharacter(scene, gltf) {
  const root = group(scene), body = group(root);
  const model = gltf.scene;
  model.scale.setScalar(S);
  body.add(model);
  const bones = {}, mats = {};
  let headMesh = null;
  const shared = { uRim: { value: new THREE.Color() }, uBlink: { value: 0 }, uFill: { value: 0.05 } };
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (!o.isSkinnedMesh) return;
    o.frustumCulled = false;
    o.castShadow = o.receiveShadow = true;
    mats[o.material.name] = o;
    heroShading(o.material, shared);
    if (o.material.name === 'Face') headMesh = o;
  });
  const skeleton = headMesh.skeleton;
  const face = createFace(headMesh.material);
  const rest = Object.fromEntries(Object.entries(bones).map(([n, b]) => [n, b.position.clone()]));
  const HIP = 0.53 * S;
  /** 以米为单位把道具挂到骨骼上。 */
  const attach = (bone, x = 0, y = 0, z = 0) => { const g = group(bones[bone], x / S, y / S, z / S); g.scale.setScalar(1 / S); return g; };

  // 泡澡：羽织换成浴袍配色，头顶放一条叠好的毛巾
  const towel = attach('Head', 0, 0.225, -0.01);
  const cloth = mat(0xf6efe6, { roughness: 1 });
  for (let i = 0; i < 3; i++) mesh(towel, geo.capsule(0.02, 0.15), cloth, 0, i * 0.03, 0).scale.set(1, 1, 4.2 - i * 0.3);
  for (const m of towel.children) m.rotation.z = Math.PI / 2;
  mesh(towel, geo.box(0.02, 0.1, 0.17), mat(0x7fb8c8, { roughness: 1 }), 0.05, 0.03, 0);

  // 冰晶翅膀
  const wingMat = new THREE.MeshPhysicalMaterial({ color: 0xcfeaff, emissive: 0x58b4ff, emissiveIntensity: 0.5, transparent: true, opacity: 0.72, roughness: 0.15, side: THREE.DoubleSide, depthWrite: false });
  const wings = [-1, 1].map((s) => {
    const w = attach('Chest', s * 0.05, 0.05, -0.16);
    for (let i = 0; i < 8; i++) {
      const f = mesh(w, geo.sphere(0.1, 12, 10), wingMat, s * (0.16 + i * 0.12), 0.24 - i * 0.05, -i * 0.012);
      f.scale.set(0.62, 3.1 - i * 0.24, 0.05);
      f.rotation.z = s * (0.6 + i * 0.13);
    }
    return { w, s, open: 0 };
  });

  // 手持物与鱼竿
  const held = group(body, 0, 1.0, 0.4);
  let heldKey = '';
  const rod = group(body, 0, 1.0, 0.34);
  mesh(rod, geo.cyl(0.008, 0.014, 1.7, 6), mat(0x6a4a2a), 0, 0.4, 0.7).rotation.x = 1.05;
  rod.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.82, 1.44), new THREE.Vector3(0, -1.1, 2.6)]), new THREE.LineBasicMaterial({ color: 0xdddddd })));
  const bobber = mesh(rod, geo.sphere(0.05), mat(0xe03040, { emissive: 0x801020 }), 0, -1.1, 2.6);

  // 室内没有投影光，用柔和的脚底阴影把人“压”在地上
  const blob = mesh(root, new THREE.CircleGeometry(0.42, 28).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { k: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 u; uniform float k; void main(){ gl_FragColor = vec4(0.02,0.015,0.03, k*pow(max(0.0,1.0-length(u)),1.4)); }',
  }), 0, 0.03, 0);
  blob.renderOrder = 1;

  // ---------- 姿势 ----------
  const target = Object.fromEntries(MAIN.map((n) => [n, new THREE.Quaternion()]));
  const world = Object.fromEntries(MAIN.map((n) => [n, new THREE.Quaternion()]));
  const e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3(), identity = new THREE.Quaternion(), bodyQ = new THREE.Quaternion();
  const turn = (n, x = 0, y = 0, z = 0) => target[n].setFromEuler(e.set(x, y, z));
  const parentWorld = (n) => (PARENT[n] ? world[PARENT[n]] : identity);
  const settle = (n) => world[n].copy(parentWorld(n)).multiply(target[n]);
  /** 让肢体指向“前后摆 swing、外展 side”（度），与上级骨骼当前角度无关。 */
  const aim = (n, swing, side = 0) => {
    const s = n.endsWith('L') ? 1 : -1;
    q.setFromEuler(e.set(-swing * RAD, 0, side * s * RAD));
    target[n].copy(parentWorld(n)).invert().multiply(q);
    settle(n);
  };
  const legs = (s, thigh, shin, side = 0, foot = 0) => { aim(`Thigh${s}`, thigh, side); aim(`Shin${s}`, shin, side); aim(`Foot${s}`, foot, 0); };
  const arms = (s, upper, fore, side = 9, sideFore = side * 0.6) => { aim(`UpperArm${s}`, upper, side); aim(`ForeArm${s}`, fore, sideFore); turn(`Hand${s}`); };
  const spine = (lean = 0, twist = 0, sway = 0) => {
    turn('Hips', 0, twist * 0.5, sway); settle('Hips');
    turn('Spine', lean * 0.5, -twist * 0.7, -sway); settle('Spine');
    turn('Chest', lean * 0.5, -twist * 0.8, -sway * 0.5); settle('Chest');
  };
  const look = (x, y, z = 0) => { turn('Neck', x * 0.35, y * 0.35, z * 0.4); turn('Head', x * 0.65, y * 0.65, z * 0.6); settle('Neck'); settle('Head'); };

  const gait = (g, phase, k, opt = {}) => {
    const { arm = 1, side = 0 } = opt;
    SIDES.forEach((s, i) => {
      const ph = phase + i * 0.5;
      const th = sample(g.th[0], ph) * k, ca = sample(g.ca[0], ph) * k;
      legs(s, th, ca, 1.5, clamp(ca * 0.45 + th * 0.25, -48, 14));
      arms(s, sample(g.ua[0], ph) * arm * k, sample(g.fa[0], ph) * arm * k + (1 - k) * 8, sample(g.ua[1], ph) * 0.62 + side, sample(g.fa[1], ph) * 0.55);
    });
  };

  const springs = CHAINS.map((c) => ({ ...c, bones: Array.from({ length: c.len }, (_, i) => bones[c.len > 1 ? `${c.n}${i}` : c.n]), s: Array.from({ length: c.len }, () => ({ x: 0, z: 0, vx: 0, vz: 0 })) }));
  let pitch = 0, blend = 0, run = 0, hipY = HIP, stateKey = '', since = 1, lastYaw = 0, spin = 0, swimPhase = 0, blinkAt = 2, air = 0, landed = 9, wasGrounded = true;
  let first = false, dressed = '';

  function dress(outfit, bathing) {
    const key = `${outfit.coat}|${outfit.kimono}|${outfit.hair}|${bathing}`;
    if (key === dressed) return;
    dressed = key;
    for (const [slot, name] of [['coat', 'Coat'], ['kimono', 'Kimono'], ['hair', 'Hair']]) mats[name].material.userData.tint(TINTS[slot][outfit[slot]] ?? null);
    if (bathing) mats.Coat.material.userData.tint(0xd8cfc4);
    towel.visible = bathing;
  }

  function update(t, dt, game) {
    const p = game.player, pose = game.pose, kind = pose?.kind;
    const bathing = kind === 'bath';
    dress(game.outfit, bathing);
    root.visible = kind !== 'drive' && game.space !== 'fantasy';
    root.position.set(p.x, p.y, p.z);
    root.rotation.y = p.yaw;

    const swimming = p.mode === 'swim' && !pose, flying = p.mode === 'fly' && !pose;
    const airborne = p.mode === 'walk' && !p.grounded && !pose;
    if (!wasGrounded && p.grounded) landed = 0;
    wasGrounded = p.grounded;
    landed += dt;
    air = airborne ? air + dt : 0;
    blend = damp(blend, Math.min(1, p.speed / 2.2), 9, dt);
    run = damp(run, clamp((p.speed - 2.9) / 1.6, 0, 1), 7, dt);
    if (dt > 0) spin = damp(spin, clamp(wrapAngle(p.yaw - lastYaw) / dt, -6, 6), 8, dt);
    lastYaw = p.yaw;
    const breath = Math.sin(t * 1.7);
    let wantPitch = 0, wantHip = HIP, wind = 0.05 + 0.05 * Math.sin(t * 0.9) * Math.sin(t * 0.37), coatSit = 0, flowing = 0;

    if (swimming) {
      const fast = Math.min(1, p.speed / 2.4);
      swimPhase += dt * (0.32 + fast * 0.42);
      wantPitch = 0.12 + fast * 1.22;
      const g = GAITS.swim, lean = g.lean;
      spine(0.05);
      if (fast > 0.25) SIDES.forEach((s, i) => {
        // 手臂走蛙泳曲线（录制时前倾 lean 度，加回去就是躯干坐标系里的角度）；双腿并拢打水，和服下摆保持合拢
        const kick = Math.sin(swimPhase * 18.8 + i * Math.PI);
        legs(s, 5 + kick * 11, -7 + Math.sin(swimPhase * 18.8 + i * Math.PI - 0.9) * 13, 1, -62);
        aim(`UpperArm${s}`, sample(g.ua[0], swimPhase) + lean, sample(g.ua[1], swimPhase) * 0.85);
        aim(`ForeArm${s}`, sample(g.fa[0], swimPhase) + lean, sample(g.fa[1], swimPhase) * 0.85);
        turn(`Hand${s}`);
      });
      else SIDES.forEach((s, i) => {
        const k = Math.sin(t * 2.4 + i * Math.PI);
        legs(s, 14 + k * 16, -14 + k * 12, 4, -34);
        arms(s, 24 + Math.sin(t * 2) * 12, 52 + Math.sin(t * 2) * 10, 52, 40 + Math.cos(t * 2) * 22);
      });
      look(-wantPitch * 0.6, 0);
      wind = 0.2; flowing = 1;
    } else if (flying) {
      const fast = Math.min(1, p.speed / 6);
      wantPitch = 0.08 + fast * 0.85;
      spine(0.04 * breath, 0, clamp(-spin * 0.05, -0.2, 0.2));
      SIDES.forEach((s, i) => {
        legs(s, i ? 4 : 22 - fast * 16, (i ? -22 : -34) - fast * 6, 3, -42);
        arms(s, -14 - fast * 26, 4 - fast * 22, 40 - fast * 14 + Math.sin(t * 2) * 3);
      });
      look(-wantPitch * 0.62, clamp(spin * 0.12, -0.4, 0.4));
      wind = 0.15 + fast * 0.35; flowing = fast;
    } else if (kind === 'pet' || (p.crouch && !pose)) {
      wantHip = 0.5; wantPitch = 0.16;
      spine(0.18);
      const w = kind === 'pet' ? 0 : blend, ph = (p.stride / STRIDE) * Math.PI;
      SIDES.forEach((s, i) => legs(s, 84 + Math.sin(ph + i * Math.PI) * 18 * w, -50 + Math.sin(ph + i * Math.PI) * 16 * w, 7, 0));
      arms('L', 30, 72, 10, -6);
      if (kind === 'pet') arms('R', 52 + Math.sin(t * 7) * 9, 66 + Math.sin(t * 7) * 12, 6, -4); else arms('R', 30, 72, 10, -6);
      look(kind === 'pet' ? 0.32 : -0.1, 0);
      coatSit = 0.35;
    } else if (kind === 'sit' || bathing) {
      wantHip = bathing ? 0.27 : 0.57;
      spine(bathing ? -0.1 : 0.03 + breath * 0.008);
      for (const s of SIDES) {
        if (bathing) legs(s, 78, 86, 3, 60); else legs(s, 78, 2, 3, 0);
        if (bathing) arms(s, 24, 62, 26, 6); else arms(s, 24, 66, 12, -10);
      }
      look(0.05, clamp(wrapAngle(game.cam.yaw - p.yaw), -0.8, 0.8) * 0.5);
      if (pose.eating > 0) { const k = Math.abs(Math.sin(t * 3)); arms('R', 34 + k * 26, 96 + k * 40, 12, -26); look(0.22 - k * 0.14, 0); }
      if (game.carry?.kind === 'book') { for (const s of SIDES) arms(s, 30, 92, 8, -12); look(0.34, 0); }
      coatSit = 1;
    } else if (kind === 'lie') {
      spine();
      for (const s of SIDES) { legs(s, 2, 0, 3, 40); arms(s, 6, 30, 12, -22); }
      look(0.02, clamp(wrapAngle(game.cam.yaw - p.yaw), -1, 1) * 0.35);
    } else if (kind === 'climb') {
      spine(0.06);
      SIDES.forEach((s, i) => { const k = Math.sin(t * 6 + i * Math.PI); legs(s, 42 + k * 30, -28 + k * 12, 4, 0); arms(s, 122 - k * 24, 158 - k * 14, 8, 2); });
      look(-0.35, 0);
    } else if (kind === 'fish' || kind === 'wash' || kind === 'bowl') {
      const bite = kind === 'fish' && pose.state === 'bite', shake = bite ? Math.sin(t * 26) * 4 : 0;
      wantPitch = kind === 'wash' ? 0.2 : bite ? -0.08 : 0.03;
      spine(0.04);
      legs('L', 9, -2, 5); legs('R', -7, -13, 5);
      SIDES.forEach((s, i) => arms(s, 30 + shake, (kind === 'wash' ? 68 + Math.sin(t * 9 + i * 3) * 12 : 84) + shake, 6, -13));
      look(0.14, 0);
    } else if (airborne) {
      const up = clamp(p.vy / 4.4, -1, 1);
      wantPitch = 0.08;
      spine(0.06);
      legs('L', 46 - (1 - up) * 10, -46 + (1 - up) * 14, 2, -26); legs('R', 14 - (1 - up) * 6, -62 + (1 - up) * 24, 2, -40);
      for (const s of SIDES) arms(s, 20 + up * 22, 58, 34 + (1 - up) * 10, 26);
      look(up < 0 ? 0.18 : -0.1, 0);
    } else {
      // 站立 → 走 → 跑，由速度连续混合。脚跟着地对齐脚印事件
      const phase = p.stride / (2 * STRIDE) - 0.5 + 5 / 24;
      const turnHead = game.panel?.type === 'makeup' ? 0 : clamp(wrapAngle(game.cam.yaw - p.yaw), -1.1, 1.1);
      const swing = Math.sin(phase * Math.PI * 2);
      if (blend > 0.04) {
        spine(0.02 + run * 0.1, swing * (0.07 + run * 0.12) * blend, Math.cos(phase * Math.PI * 2) * 0.025 * blend);
        gait(GAITS.walk, phase, blend);
        if (run > 0.02) {
          const walkPose = MAIN.map((n) => target[n].clone());
          gait(GAITS.run, phase + 0.02, 0.92, { arm: 0.8 });
          MAIN.forEach((n, i) => { target[n].copy(walkPose[i].slerp(target[n], run)); });
          for (const n of MAIN) settle(n);
        }
        const bob = sample(GAITS.walk.hip, phase) * (1 - run) + sample(GAITS.run.hip, phase) * run;
        wantHip = HIP + (bob * 1.1 - run * 0.012) * blend * S;
      } else {
        const shift = Math.sin(t * 0.45);
        spine(0.015 + breath * 0.012, shift * 0.05, shift * 0.018);
        SIDES.forEach((s, i) => { legs(s, (i ? -1 : 1) * 3, (i ? -1 : 1) * 1 - 2, 2); arms(s, 2 + breath * 1.2, 12 + breath * 2 + (i ? 3 : 0), 9); });
      }
      const squash = landed < 0.3 ? Math.sin((landed / 0.3) * Math.PI) : 0;
      if (squash) { wantHip -= squash * 0.1; for (const s of SIDES) legs(s, 26 * squash, -22 * squash, 2); }
      wantPitch = run * 0.16;
      look(0.02 - run * 0.1 + breath * 0.01, (game.cam.view === 'auto' || game.cam.view === 'front' ? turnHead * 0.5 * (1 - blend * 0.7) : 0) + clamp(spin * 0.06, -0.3, 0.3), Math.sin(t * 0.6) * 0.02);
    }

    const carrying = !!game.carry && !swimming && !flying && !bathing;
    held.visible = carrying;
    if (carrying && kind !== 'sit') for (const s of SIDES) arms(s, 22, 86, 7, -11);

    // 扔雪球：右臂后引再甩出
    const tossed = game.time - (game.throwAt ?? -9);
    if (tossed < 0.4 && !pose) { const f = clamp(tossed / 0.22, 0, 1); arms('R', 150 - f * 110, 190 - f * 130, 12, 4); }

    // 状态切换时缓慢过渡，稳定后紧跟曲线
    const key = `${p.mode}|${kind}|${airborne}|${p.crouch}|${carrying}`;
    if (key !== stateKey) { stateKey = key; since = 0; }
    since += dt;
    const rate = since < 0.35 ? 11 : 40, k = 1 - Math.exp(-rate * dt);
    for (const n of MAIN) bones[n].quaternion.slerp(target[n], k);
    pitch = damp(pitch, wantPitch, 5, dt);
    hipY = damp(hipY, wantHip, since < 0.35 ? 11 : 30, dt);
    bones.Hips.position.copy(rest.Hips);
    bones.Hips.position.y += (hipY - HIP) / S;
    if (kind === 'lie') {
      body.rotation.x = -Math.PI / 2;
      body.position.set(0, SEATS[pose.seat] ? 0.74 : 0, 0.4);
    } else {
      body.rotation.x = pitch;
      body.position.set(0, hipY - hipY * Math.cos(pitch), -hipY * Math.sin(pitch));
    }

    // ---------- 头发、衣摆、袖子 ----------
    bodyQ.setFromEuler(e.set(body.rotation.x, 0, 0));
    for (const n of MAIN) world[n].copy(PARENT[n] ? world[PARENT[n]] : bodyQ).multiply(bones[n].quaternion);
    const speed = swimming || flying ? p.speed * 0.5 : p.speed;
    const drag = clamp(speed * 0.055, 0, 0.42) + wind;
    const forward = Object.fromEntries(SIDES.map((s) => { v.set(0, -1, 0).applyQuaternion(bones[`Thigh${s}`].quaternion); return [s, Math.atan2(v.z, -v.y)]; }));
    // 头发搭在背上：最多垂到与背部平行
    v.set(0, -1, 0).applyQuaternion(world.Chest).applyQuaternion(q.copy(world.Head).invert());
    const backLimit = Math.atan2(-v.z, -v.y) - 0.08;
    const steps = Math.max(1, Math.ceil(dt / 0.012)), h = Math.min(dt, 0.1) / steps;
    springs.forEach((c, ci) => {
      const up = world[c.parent];
      v.set(0, -1, 0).applyQuaternion(q.copy(up).invert());
      const hang = c.hang * (1 - flowing * 0.8) * (kind === 'lie' ? 0 : 1);
      let x = clamp(Math.atan2(-v.z, -v.y), -1.5, 1.5) * hang + drag * c.air, z = Math.asin(clamp(v.x, -1, 1)) * hang + spin * 0.035 * c.air;
      if (!swimming && airborne) x -= clamp(p.vy * 0.03, -0.2, 0.2) * c.air;
      if (c.zone) {
        // 腿往前顶起前襟，往后踢起后摆；坐下时向四周铺开
        const f = forward[c.side];
        if (c.zone === 'F') x = Math.min(x * 0.4, -Math.max(0, f) * 0.78);
        else if (c.zone === 'S') x = x * 0.7 - f * 0.4;
        else x = Math.max(x, Math.max(0, -f) * 0.8);
        if (coatSit) { x = damp(x, { F: -1.12, S: -0.75, B: 0.72 }[c.zone] * coatSit, 1e3, 1); z += (c.side === 'L' ? 1 : -1) * (c.zone === 'S' ? 0.25 : 0.05) * coatSit; }
      } else if (c.parent === 'Head') x = Math.max(x, backLimit);
      c.s.forEach((s, i) => {
        const wave = Math.sin(t * (1.5 + i * 0.3) + ci * 0.9 - i * 0.8) * (0.02 + drag * 0.09 + flowing * 0.05);
        const share = (i === 0 ? 0.62 : 0.3);
        const tx = x * share + wave, tz = z * share + wave * 0.45;
        const stiff = c.stiff * (1 - i * 0.22), dampK = 2 * Math.sqrt(stiff) * 0.42;
        for (let n = 0; n < steps; n++) {
          s.vx += ((tx - s.x) * stiff - s.vx * dampK) * h; s.x += s.vx * h;
          s.vz += ((tz - s.z) * stiff - s.vz * dampK) * h; s.z += s.vz * h;
        }
        s.x = clamp(s.x, -1.4, 1.4); s.z = clamp(s.z, -0.8, 0.8);
        c.bones[i].rotation.set(s.x, 0, s.z);
      });
    });

    // 眨眼：随机间隔，偶尔连眨；躺下时闭眼
    blinkAt -= dt;
    if (blinkAt < -0.17) blinkAt = Math.random() < 0.18 ? 0.12 : 2 + Math.random() * 3.6;
    const lids = blinkAt < 0 ? Math.sin(clamp(-blinkAt / 0.17, 0, 1) * Math.PI) : 0;
    shared.uBlink.value = kind === 'lie' && pose.t > 2 ? damp(shared.uBlink.value, 1, 3, dt) : game.panel?.type === 'makeup' ? 0 : lids;

    const itemKey = game.carry ? `${menu.version}:${game.carry.kind}:${game.carry.id}` : '';
    if (itemKey !== heldKey) {
      heldKey = itemKey;
      held.clear();
      if (game.carry) held.add(makeServing(game.carry));
    }
    held.position.set(0, kind === 'sit' ? 0.92 : 1.0, 0.4);
    rod.visible = kind === 'fish';
    if (rod.visible) bobber.position.y = -1.1 + (pose.state === 'bite' ? Math.sin(t * 28) * 0.12 : Math.sin(t * 2) * 0.03);
    for (const w of wings) {
      w.open = damp(w.open, flying ? 1 : 0, 5, dt);
      w.w.visible = w.open > 0.03;
      w.w.scale.setScalar(Math.max(0.01, w.open) / S);
      w.w.rotation.y = w.s * (0.25 + Math.sin(t * (3 + Math.max(0, p.vy))) * 0.35);
    }
    blob.visible = p.mode === 'walk' && kind !== 'lie' && !bathing;
    blob.material.uniforms.k.value = 0.62 * clamp(1 - air * 1.6, 0.15, 1);
  }

  const headBones = ['Neck', 'LockL0', 'LockR0'];
  function setFirstPerson(on) {
    first = on;
    for (const n of headBones) bones[n].scale.setScalar(on ? 0.001 : 1);
  }

  return {
    root, face, headMesh, bones, skeleton,
    parts: { towel, wings },
    get firstPerson() { return first; },
    update, setFirstPerson,
    /** 镜子要照出完整的人：临时恢复头部，画完再藏起来并刷新骨骼。 */
    withHead(draw) {
      if (!first) return draw();
      setFirstPerson(false);
      root.updateMatrixWorld(true);
      draw();
      setFirstPerson(true);
      root.updateMatrixWorld(true);
      skeleton.update();
      return undefined;
    },
    /** 化妆：射线与脸部求交，返回贴图坐标。 */
    pickFace(raycaster) {
      headMesh.computeBoundingSphere();
      return raycaster.intersectObject(headMesh, false)[0]?.uv;
    },
    /** 环境给角色的轮廓光与补光。 */
    setLighting(color, strength, fill) { shared.uRim.value.set(color).multiplyScalar(strength); shared.uFill.value = fill; },
  };
}
