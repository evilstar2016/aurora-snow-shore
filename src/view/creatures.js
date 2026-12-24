// 动物模型：海洋生物用实例化网格 + 着色器游动，橘猫用骨骼。来源与许可见 public/models/CREDITS.md。
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { damp } from '../core/math.js';

export async function loadCreatures() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [sea, cat] = await Promise.all(['sea.glb', 'cat.glb'].map((f) => loader.loadAsync(__MODELS__[f])));
  return { sea, cat };
}

// 模型统一面朝 +Z、最长边为 1、中心在原点。p 是相位，s 从头 0 到尾 1。
const WAVE = {
  fish: 'float s=.5-position.z; transformed.x+=sin(p-s*3.6)*(.012+.085*s*s);',
  puffer: 'float s=smoothstep(.1,.5,-position.z); transformed.x+=sin(p)*.12*s; transformed.y+=sin(p*.5)*.02;',
  whale: 'float s=.5-position.z; transformed.y+=sin(p-s*2.6)*(.006+.075*s*s)+sin(p-.8)*.16*smoothstep(.1,.32,abs(position.x))*step(-.1,position.z);',
  jelly: `float k=sin(p),low=smoothstep(.1,-.45,position.y); transformed.xz*=1.+k*.11*(1.-low*.5); transformed.y*=1.-k*.09;
    transformed.x+=sin(p*.7+position.y*5.)*.05*low; transformed.z+=cos(p*.6+position.y*4.)*.05*low;`,
  crab: `float leg=smoothstep(.02,-.3,position.y)*smoothstep(.1,.25,abs(position.x)),q=p+position.z*14.+sign(position.x)*1.6;
    transformed.y+=max(0.,sin(q))*.09*leg; transformed.x+=cos(q)*.07*leg;`,
};

// length：相对 creature.size 的体长（米）；rate：摆动快慢
const SPECIES = {
  shark: { length: 4, wave: 'fish', rate: 4.5, roughness: 0.6 },
  clown: { length: 1.5, wave: 'fish', rate: 8, roughness: 0.45 },
  silver: { length: 1.5, wave: 'fish', rate: 10, roughness: 0.3, metalness: 0.25 },
  blue: { length: 1.3, wave: 'fish', rate: 7, roughness: 0.45 },
  edible: { length: 1.5, wave: 'fish', rate: 6, roughness: 0.4 },
  toxic: { length: 1.1, wave: 'puffer', rate: 6, roughness: 0.5 },
  jelly: { length: 1.5, wave: 'jelly', rate: 2.2, roughness: 0.3, glow: 0.3, tint: 0xb4b4d8, transparent: true, opacity: 0.78 },
  crab: { length: 1.1, wave: 'crab', rate: 8, roughness: 0.6 },
  whale: { length: 27, wave: 'whale', rate: 1.1, roughness: 0.6 },
};

/** 展开量化坐标并应用节点变换，得到可直接实例化的几何体。 */
function bake(source) {
  source.updateWorldMatrix(true, false);
  const g = new THREE.BufferGeometry().setIndex(source.geometry.index), v = new THREE.Vector3();
  const normals = new THREE.Matrix3().getNormalMatrix(source.matrixWorld);
  for (const [name, a] of Object.entries(source.geometry.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) continue;
    const size = name === 'color' ? 3 : a.itemSize, out = new Float32Array(a.count * size);
    for (let i = 0; i < a.count; i++) {
      if (name === 'uv') { out[i * 2] = a.getX(i); out[i * 2 + 1] = a.getY(i); continue; }
      v.fromBufferAttribute(a, i);
      if (name === 'position') v.applyMatrix4(source.matrixWorld);
      if (name === 'normal') v.applyMatrix3(normals).normalize();
      v.toArray(out, i * 3);
    }
    g.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  return g;
}

const find = (root, name) => {
  let hit = null;
  root.traverse((o) => { if (o.isMesh && o.material.name === name) hit = o; });
  if (!hit) throw new Error(`缺少动物模型：${name}`);
  return hit;
};

const JELLY = [0xff9fe4, 0x9fe4ff, 0xc0a4ff].map((c) => new THREE.Color(c));

/** 一个物种一个实例网格。每帧 begin → add… → end。 */
export function createSwarm(parent, sea, kind, max) {
  const spec = SPECIES[kind], source = find(sea.scene, kind), geometry = bake(source);
  const { map, normalMap } = source.material;
  for (const t of [map, normalMap]) if (t) t.anisotropy = 4;
  const lit = spec.glow ?? 0.14; // 水下光线弱，保留一点自身亮度
  const material = new THREE.MeshStandardMaterial({
    ...(map && { map, emissiveMap: map }), ...(normalMap && { normalMap }), vertexColors: !!geometry.attributes.color, side: source.material.side,
    roughness: spec.roughness, metalness: spec.metalness ?? 0, transparent: !!spec.transparent, opacity: spec.opacity ?? 1,
    emissive: map ? spec.tint ?? 0xffffff : 0x6a5210, emissiveIntensity: map ? lit : 0.5,
  });
  material.onBeforeCompile = (s) => {
    s.vertexShader = `attribute float swim;\n${s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{float p=swim;${WAVE[spec.wave]}}`)}`;
  };
  material.customProgramCacheKey = () => `swim-${spec.wave}`;
  const phase = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('swim', phase);
  const inst = new THREE.InstancedMesh(geometry, material, max);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.frustumCulled = false;
  inst.name = `swarm-${kind}`;
  if (kind === 'jelly') inst.setColorAt(0, JELLY[0]); // 先建好颜色属性，否则第一只水母出现时要重新编译
  parent.add(inst);
  const phases = new WeakMap(), tints = new WeakMap(), o = new THREE.Object3D();
  o.rotation.order = 'YXZ';
  let n = 0, tinted = 0;
  return {
    begin() { n = 0; },
    add(c, dt, { size = 1, pitch = 0, yaw = 0, hurry = 1, lift = 0 }) {
      const p = (phases.get(c) ?? (c.x * 7.3 + c.z * 3.1)) + dt * spec.rate * hurry;
      phases.set(c, p);
      if (n >= max) return;
      const scale = size * spec.length;
      o.position.set(c.x, c.y + lift * scale, c.z);
      o.rotation.set(-pitch, yaw, 0);
      o.scale.setScalar(scale);
      o.updateMatrix();
      inst.setMatrixAt(n, o.matrix);
      if (kind === 'jelly') inst.setColorAt(n, tints.get(c) ?? tints.set(c, JELLY[tinted++ % 3]).get(c));
      phase.array[n++] = p % (Math.PI * 200);
    },
    end() {
      inst.count = n;
      inst.visible = n > 0;
      inst.instanceMatrix.needsUpdate = phase.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    },
  };
}

// ---------- 橘猫 ----------
const CAT_SCALE = 0.25, FOOT = 0.87; // 模型原点到脚底
const STRIDE = 0.75; // 一个步态循环走过的距离（米）
const CAT_BONES = {
  body: 'Bone_Armature', chest: 'Bone001_Armature', neck: 'Bone008_Armature', head: 'Bone010_Armature', rump: 'Bone002_Armature',
  shoulderL: 'Bone021_Armature', elbowL: 'Bone025_Armature', wristL: 'Bone029_Armature', pawL: 'Bone033_Armature',
  shoulderR: 'Bone023_Armature', elbowR: 'Bone027_Armature', wristR: 'Bone031_Armature', pawR: 'Bone035_Armature',
  hipL: 'Bone022_Armature', kneeL: 'Bone026_Armature', hockL: 'Bone030_Armature', toeL: 'Bone034_Armature',
  hipR: 'Bone024_Armature', kneeR: 'Bone028_Armature', hockR: 'Bone032_Armature', toeR: 'Bone036_Armature',
  tail0: 'Bone003_Armature', tail1: 'Bone004_Armature', tail2: 'Bone006_Armature', tail3: 'Bone005_Armature',
};
// 各姿势相对站立的骨骼转角（弧度，绕模型横轴；正数为低头方向），left/right 相同
const POSES = {
  sit: { body: -0.56, neck: 0.3, head: 0.26, shoulder: 0.56, hip: -0.64, knee: 1.8, hock: -1.55, toe: 0.95 },
  sleep: { neck: 0.55, head: 0.1, shoulder: 1.05, elbow: -2.5, wrist: 0, paw: 0, hip: -1.4, knee: 2.45, hock: -2, toe: 0.95 },
};

export function createCatRig(parent, asset) {
  const root = new THREE.Group(), model = asset.scene, lift = new THREE.Group();
  parent.add(root);
  root.add(lift);
  lift.add(model);
  lift.scale.setScalar(CAT_SCALE);
  const bones = {}, order = [], skins = [];
  model.traverse((o) => {
    if (o.isBone) order.push(o);
    if (o.isSkinnedMesh) { skins.push(o); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; o.material.roughness = 0.95; o.material.metalness = 0; }
  });
  for (const [k, name] of Object.entries(CAT_BONES)) {
    bones[k] = order.find((b) => b.name === name);
    if (!bones[k]) throw new Error(`猫模型缺少骨骼：${name}`);
  }
  // 先回到绑定姿势，记为站立
  model.updateMatrixWorld(true);
  for (const s of new Set(skins.map((m) => m.skeleton))) s.pose();
  model.updateMatrixWorld(true);
  const rest = new Map(order.map((b) => [b, { q: b.quaternion.clone(), p: b.position.clone() }]));
  const toModel = new THREE.Matrix4(), baseQ = new Map(), v = new THREE.Vector3();
  const rootInverse = root.matrixWorld.clone().invert();
  for (const b of order) {
    if (b.parent.isBone) continue;
    toModel.multiplyMatrices(rootInverse, b.parent.matrixWorld);
    baseQ.set(b, new THREE.Quaternion().setFromRotationMatrix(toModel));
  }
  // 眼睑：闭眼时盖住眼球。坐标是眼球在脸部网格里的中心
  let face = null;
  model.traverse((o) => { if (o.isMesh && o.name.startsWith('Mesh003')) face = o; });
  if (!face) throw new Error('猫模型缺少脸部网格');
  const lidMaterial = new THREE.MeshStandardMaterial({ color: 0xf2dcc6, roughness: 1 });
  const lids = [0.07, -0.078].map((x) => {
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.069, 16, 12), lidMaterial);
    lid.position.set(x, 0.184, 1.08);
    lid.visible = false;
    face.add(lid);
    return lid;
  });

  // 直接采样步行曲线，只取骨骼旋转，再与程序姿势混合
  const clip = asset.animations[0], tracks = [];
  for (const track of clip.tracks) {
    const { nodeName, propertyName } = THREE.PropertyBinding.parseTrackName(track.name);
    const bone = propertyName === 'quaternion' && order.find((b) => b.name === nodeName);
    if (bone) tracks.push([bone, track.createInterpolant()]);
  }
  const amount = { walk: 0, sit: 1, sleep: 0, pet: 0, run: 0 };
  const turns = Object.fromEntries(order.map((b) => [b.uuid, new THREE.Vector3()]));
  const world = new Map(), e = new THREE.Euler(), d = new THREE.Quaternion(), q = new THREE.Quaternion();
  const turn = (k, x = 0, y = 0, z = 0) => { const t = turns[bones[k].uuid]; t.x += x; t.y += y; t.z += z; };
  const applyPose = (pose, k) => {
    if (k < 0.001) return;
    for (const [part, a] of Object.entries(pose)) {
      if (bones[part]) turn(part, a * k); else for (const s of ['L', 'R']) turn(part + s, a * k);
    }
  };
  const feet = ['pawL', 'pawR', 'toeL', 'toeR'];
  let stride = 0;
  const lowest = () => {
    let y = Infinity;
    for (const k of feet) y = Math.min(y, lift.worldToLocal(bones[k].getWorldPosition(v)).y);
    return y;
  };
  const footRest = lowest();

  return {
    g: root,
    update(t, dt, cat) {
      root.position.set(cat.x, cat.y, cat.z);
      root.rotation.y = cat.yaw;
      const state = cat.state, moving = cat.speed > 0;
      const want = { walk: +moving, sit: +(!moving && state !== 'sleep'), sleep: +(state === 'sleep'), pet: +(state === 'petted'), run: +(cat.speed > 2) };
      for (const k of Object.keys(amount)) amount[k] = damp(amount[k], want[k], k === 'sleep' ? 3 : 8, dt);
      stride += cat.speed * dt;
      for (const b of order) { const r = rest.get(b); b.quaternion.copy(r.q); b.position.copy(r.p); turns[b.uuid].set(0, 0, 0); }
      const time = ((stride / STRIDE) % 1) * clip.duration;
      for (const [b, curve] of tracks) b.quaternion.slerp(q.fromArray(curve.evaluate(time)), amount.walk);

      const { sit, sleep, pet, run } = amount, awake = 1 - sleep;
      applyPose(POSES.sit, sit * awake);
      applyPose(POSES.sleep, sleep);
      const breathe = Math.sin(t * (sleep > 0.5 ? 1.6 : 2.6)) * 0.012;
      turn('chest', breathe);
      turn('head', Math.sin(t * 0.7) * 0.05 * awake - pet * 0.22, Math.sin(t * 0.43) * 0.35 * sit * awake * (1 - pet) + sleep * 0.5, Math.sin(t * 3) * 0.2 * pet);
      turn('body', Math.sin((stride / STRIDE) * Math.PI * 4) * 0.07 * run);
      // 尾巴：走路时翘起，坐下绕到身侧，睡觉时卷起
      for (let i = 0; i < 4; i++) {
        const sway = Math.sin(t * 2.2 - i * 0.7) * (0.12 + 0.1 * pet) * awake;
        turn(`tail${i}`, i ? 0 : -0.3 - 0.35 * sit * awake - 0.75 * sleep, sway + sit * awake * 0.38 + sleep * 0.55, 0);
      }
      // 自根向叶传递，转角都以模型坐标为轴
      for (const b of order) {
        const up = world.get(b.parent) ?? baseQ.get(b), r = turns[b.uuid];
        const w = world.get(b) ?? world.set(b, new THREE.Quaternion()).get(b);
        w.copy(up).multiply(b.quaternion);
        if (r.x || r.y || r.z) {
          w.premultiply(d.setFromEuler(e.set(r.x, r.y, r.z, 'YXZ')));
          b.quaternion.copy(q.copy(up).invert()).multiply(w);
        }
      }
      // 让最低的脚落在地面
      lift.position.y = 0;
      root.updateMatrixWorld(true);
      lift.position.y = (FOOT - (lowest() - footRest)) * CAT_SCALE + 0.03 * sleep;
      for (const lid of lids) lid.visible = sleep > 0.6 || pet > 0.5;
    },
  };
}
