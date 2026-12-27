import * as THREE from 'three';
import { rng } from '../core/math.js';
import { group, dotTexture } from './kit.js';
import { createSwarm } from './creatures.js';
import { createReef } from './reef.js';

export function createOceanView(scene, ocean) {
  const root = group(scene), water = { time: { value: 0 } };
  const reef = createReef(root, water);
  const counts = {};
  for (const c of ocean.creatures) counts[c.kind] = (counts[c.kind] ?? 0) + 1;
  counts.whale = 1;
  // 动物模型载入之前是空的，海里只有礁石和海草
  let swarms = {};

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
    root, dress: reef.dress,
    kinds: Object.keys(counts),
    createSwarm: (parent, sea, kind) => [kind, createSwarm(parent, sea, kind, counts[kind])],
    populate(entries) { swarms = Object.fromEntries(entries); },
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
      water.time.value = t;
      reef.root.visible = underwaterView;
      for (const w of Object.values(swarms)) w.begin();
      for (const c of ocean.creatures) {
        const far = Math.hypot(c.x - camera.position.x, c.z - camera.position.z);
        if (far > 65 || (!underwaterView && far > 30)) continue;
        const crab = c.kind === 'crab', jelly = c.kind === 'jelly';
        swarms[c.kind]?.add(c, dt, {
          size: c.size, hurry: c.chasing ? 1.9 : 1, pitch: crab || jelly ? 0 : c.pitch,
          // 螃蟹横着走；它的坐标在离地 0.2 米处，换算成脚踩海床
          yaw: c.yaw + (crab ? Math.PI / 2 : 0), lift: crab ? 0.467 - 0.2 / (c.size * 1.1) : 0,
        });
      }
      const w = ocean.whale;
      if (Math.hypot(w.x - camera.position.x, w.z - camera.position.z) < 130) swarms.whale?.add(w, dt, { pitch: w.pitch, yaw: w.yaw });
      for (const s of Object.values(swarms)) s.end();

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
