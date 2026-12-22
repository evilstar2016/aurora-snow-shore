// 冒险内容的画面：碎片、雪人、雪球、呵气、扬雪与碎屑。粒子共用一个固定大小的池。
import * as THREE from 'three';
import { SHARDS } from '../core/adventure.js';
import { mat, geo, mesh, group } from './kit.js';

const N = 420;

function particlePool(scene) {
  const pos = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N), color = new Float32Array(N * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  g.setAttribute('tone', new THREE.BufferAttribute(color, 3));
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute float size, alpha; attribute vec3 tone; varying float a; varying vec3 c;
      void main(){ a = alpha; c = tone; vec4 v = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*v; gl_PointSize = min(size*projectionMatrix[1][1]*420.0/max(0.1,-v.z), 180.0); }`,
    fragmentShader: `varying float a; varying vec3 c; void main(){ float k = max(0.0, 1.0-length(gl_PointCoord-0.5)*2.0); gl_FragColor = vec4(c, a*k*k*(3.0-2.0*k));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
  points.frustumCulled = false;
  scene.add(points);
  const live = Array.from({ length: N }, () => ({ life: 0 }));
  let next = 0;
  return {
    add(x, y, z, vx, vy, vz, o) {
      const i = next++ % N;
      Object.assign(live[i], { vx, vy, vz, age: 0, grow: 0, gravity: 0, drag: 0, ...o });
      pos.set([x, y, z], i * 3);
      color.set(o.color, i * 3);
    },
    update(dt) {
      live.forEach((p, i) => {
        if (p.life <= 0) { alpha[i] = 0; return; }
        p.age += dt; p.life -= dt;
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.gravity * dt;
        pos[i * 3] += p.vx * dt; pos[i * 3 + 1] += p.vy * dt; pos[i * 3 + 2] += p.vz * dt;
        size[i] = p.size + p.grow * p.age;
        alpha[i] = p.alpha * Math.min(1, p.age * 12) * Math.max(0, p.life / (p.life + p.age));
      });
      for (const n of ['position', 'size', 'alpha', 'tone']) g.attributes[n].needsUpdate = true;
    },
  };
}

function snowman() {
  const g = group(null), snow = mat(0xe8eff9, { roughness: 0.95 }), coal = mat(0x15161c), wood = mat(0x4a3324);
  const cast = (m) => { m.castShadow = m.receiveShadow = true; return m; };
  cast(mesh(g, geo.sphere(0.46, 20, 16), snow, 0, 0.36, 0)).scale.y = 0.9;
  cast(mesh(g, geo.sphere(0.33, 20, 16), snow, 0, 0.95, 0));
  cast(mesh(g, geo.sphere(0.23, 20, 16), snow, 0, 1.42, 0));
  const nose = mesh(g, geo.cone(0.035, 0.24, 8), mat(0xe8762a), 0, 1.41, 0.32);
  nose.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    mesh(g, geo.sphere(0.028, 8, 6), coal, s * 0.08, 1.49, 0.2);
    const arm = cast(mesh(g, geo.cyl(0.012, 0.02, 0.62, 5), wood, s * 0.52, 1.1, 0));
    arm.rotation.z = -s * 1.05;
  }
  for (const y of [0.84, 0.98, 1.1]) mesh(g, geo.sphere(0.026, 8, 6), coal, 0, y, Math.sqrt(Math.max(0, 0.109 - (y - 0.95) ** 2)) + 0.005);
  const scarf = cast(mesh(g, geo.torus(0.2, 0.055), mat(0x2c7f8c, { roughness: 1 }), 0, 1.24, 0));
  scarf.rotation.x = Math.PI / 2;
  cast(mesh(g, geo.box(0.1, 0.34, 0.04), mat(0x2c7f8c, { roughness: 1 }), 0.13, 1.06, 0.27)).rotation.z = 0.12;
  return g;
}

export function createEffects(scene, game) {
  const particles = particlePool(scene);
  const snowTone = [0.75, 0.83, 0.95];
  const gauss = () => Math.random() + Math.random() - 1;

  const men = game.snowmen.map((s, i) => { const g = snowman(); g.position.set(s.x, s.y, s.z); g.rotation.y = i * 1.7; scene.add(g); return g; });

  const crystal = new THREE.OctahedronGeometry(0.2, 0).scale(0.7, 1.5, 0.7);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0xb8ffe6, emissive: 0x3cf0b0, emissiveIntensity: 1.7, roughness: 0.1, flatShading: true });
  const beamMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 u; void main(){ float k = pow(1.0-u.y,2.0)*pow(sin(u.x*3.14159),2.0); gl_FragColor = vec4(vec3(0.05,0.5,0.32)*k*0.55,1.0); }',
  });
  const shards = SHARDS.filter((s) => !s.space).map((s) => {
    const g = group(scene, s.x, s.y, s.z), c = mesh(g, crystal, crystalMat);
    const beam = mesh(g, new THREE.PlaneGeometry(0.7, 9), beamMat, 0, 4.6, 0);
    beam.visible = s.y > 0 && s.id !== 'attic';
    return { s, g, c, beam };
  });

  const ballGeo = new THREE.SphereGeometry(0.075, 12, 10), balls = Array.from({ length: 12 }, () => { const m = mesh(scene, ballGeo, mat(0xf2f6fc, { roughness: 1 })); m.visible = false; m.castShadow = true; return m; });
  const mouth = new THREE.Vector3(), facing = new THREE.Vector3();
  let breath = 1, firework = 0;

  const snowBurst = (x, y, z, n, power) => {
    for (let i = 0; i < n; i++) particles.add(x + gauss() * 0.2, y + gauss() * 0.25, z + gauss() * 0.2, gauss() * 2.4 * power, (0.6 + Math.random() * 2.2) * power, gauss() * 2.4 * power,
      { life: 0.7 + Math.random() * 0.7, size: 0.05 + Math.random() * 0.12, grow: 0.15, gravity: 5, drag: 1.4, alpha: 0.85, color: snowTone });
  };
  return {
    event(e) {
      if (e.type === 'smash') snowBurst(e.x, e.y, e.z, 110, 1.25);
      else if (e.type === 'puff') snowBurst(e.x, e.y + 0.05, e.z, 16, 0.6);
      else if (e.type === 'land' && game.isExposed()) snowBurst(game.player.x, game.player.y + 0.05, game.player.z, 18, 0.5);
      else if (e.type === 'step' && e.surface === 'snow' && game.player.speed > 3.2) snowBurst(e.x, game.player.y + 0.04, e.z, 7, 0.42);
      else if (e.type === 'shard') for (let i = 0; i < 70; i++) {
        const a = Math.random() * 6.28, h = gauss();
        particles.add(e.x, e.y, e.z, Math.cos(a) * 1.8, h * 2 + 0.8, Math.sin(a) * 1.8, { life: 1 + Math.random(), size: 0.05, drag: 1.8, alpha: 1, color: [0.15 + Math.random() * 0.3, 1.5, 0.9] });
      }
    },
    update(t, dt, camera, girl) {
      game.snowmen.forEach((s, i) => {
        // 打散后最后两秒重新长出来
        const k = s.down > 2 ? 0 : 1 - s.down / 2;
        men[i].visible = k > 0.02 && camera.position.y > 0;
        men[i].scale.setScalar(Math.max(0.02, k * k * (3 - 2 * k)));
      });
      for (const { s, g, c, beam } of shards) {
        g.visible = !game.shards.has(s.id) && Math.hypot(s.x - camera.position.x, s.z - camera.position.z) < 95;
        if (!g.visible) continue;
        c.rotation.y = t * 1.3 + s.x;
        c.position.y = Math.sin(t * 1.6 + s.z) * 0.12;
        beam.rotation.y = Math.atan2(camera.position.x - s.x, camera.position.z - s.z);
      }
      balls.forEach((m, i) => { const b = game.snowballs[i]; m.visible = !!b; if (b) m.position.set(b.x, b.y, b.z); });

      // 呵气：户外步行、非第一人称时从嘴边呼出
      const p = game.player;
      breath -= dt * (p.speed > 3 ? 2 : 1);
      if (breath < 0) {
        breath = 3.1;
      } else if (breath < 0.7 && game.isExposed() && p.mode !== 'swim' && !girl.firstPerson && Math.random() < dt * 34) {
        girl.bones.Head.getWorldPosition(mouth);
        facing.set(0, 0, 1).transformDirection(girl.bones.Head.matrixWorld);
        mouth.addScaledVector(facing, 0.13);
        particles.add(mouth.x, mouth.y + 0.03, mouth.z, facing.x * 0.35 + gauss() * 0.05 + 0.1, 0.1 + gauss() * 0.03, facing.z * 0.35 + gauss() * 0.05, { life: 1.3, size: 0.045, grow: 0.17, drag: 1.4, alpha: 0.1, color: [0.7, 0.8, 0.95] });
      }

      // 极光祭：海面上空的光焰
      if (game.festival > 0 && camera.position.y > 0) {
        firework -= dt;
        if (firework <= 0) {
          firework = 0.9 + Math.random() * 0.8;
          const x = p.x + gauss() * 26, y = 17 + Math.random() * 9, z = p.z + 24 + Math.random() * 16;
          const tone = [[0.2, 2.2, 1.2], [1.2, 0.5, 2.4], [2.4, 0.6, 1.1], [0.4, 1.4, 2.6]][Math.floor(Math.random() * 4)];
          for (let i = 0; i < 75; i++) {
            const a = i * 2.39996, v = 1 - (2 * (i + 0.5)) / 75, s = Math.sqrt(1 - v * v), k = 6.5 + Math.random();
            particles.add(x, y, z, Math.cos(a) * s * k, v * k, Math.sin(a) * s * k, { life: 1.6 + Math.random() * 0.7, size: 0.3, gravity: 1.3, drag: 1.1, alpha: 1, color: tone });
          }
        }
      }
      particles.update(dt);
    },
  };
}
