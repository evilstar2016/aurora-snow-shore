// 两个独立场景：鲸鱼内部探索空间、小鱼碰撞的简短幻想空间。
import * as THREE from 'three';
import * as W from '../core/whale-space.js';
import { rng } from '../core/math.js';
import { geo, mat, glow, mesh, group, noiseTexture, dotTexture } from './kit.js';
import { merge } from './batch.js';

function particles(scene, n, spread, color, size, center = [0, 0, 0], seed = 2) {
  const r = rng(seed), p = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) p.set([center[0] + (r() - 0.5) * spread[0], center[1] + (r() - 0.5) * spread[1], center[2] + (r() - 0.5) * spread[2]], i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: dotTexture(), color, size, transparent: true, opacity: 0.75, depthWrite: false }));
  scene.add(pts);
  return pts;
}

/** 组织壁：沿法线缓慢起伏；伸进相邻腔体/通道的片元丢弃，形成平滑通口。 */
const NC = W.CHAMBERS.length, NL = W.LINKS.length;
const shapeUniforms = () => ({
  chambers: { value: W.CHAMBERS.map((c) => new THREE.Vector4(c.c.x, c.c.y, c.c.z, c.r)) },
  linkA: { value: W.LINKS.map(([a]) => new THREE.Vector3().copy(W.chamber(a).c)) },
  linkB: { value: W.LINKS.map(([, b]) => new THREE.Vector3().copy(W.chamber(b).c)) },
});

function tissue(self, color, texture, time, shapes) {
  const m = new THREE.MeshStandardMaterial({ color, map: texture, side: THREE.BackSide, roughness: 0.6, emissive: color, emissiveIntensity: 0.12 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shapes, { time, self: { value: self } });
    shader.vertexShader = 'uniform float time; varying vec3 vWall;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vec4 wp = modelMatrix * vec4(position,1.0);
       vWall = wp.xyz;
       transformed += normal * (sin(wp.x*0.9 + time*1.1) * sin(wp.y*1.1 - time*0.8) * 0.28 + sin(wp.z*1.6 + time*1.4)*0.16);`,
    );
    shader.fragmentShader = `uniform vec4 chambers[${NC}]; uniform vec3 linkA[${NL}]; uniform vec3 linkB[${NL}]; uniform int self; varying vec3 vWall;\n`
      + shader.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
         for (int i=0;i<${NC};i++) if (i != self && distance(vWall, chambers[i].xyz) < chambers[i].w - 0.3) discard;
         for (int i=0;i<${NL};i++) {
           if (i + ${NC} == self) continue;
           vec3 ab = linkB[i] - linkA[i];
           float h = clamp(dot(vWall - linkA[i], ab) / dot(ab, ab), 0.0, 1.0);
           if (distance(vWall, linkA[i] + ab*h) < ${W.TUBE_R.toFixed(1)} - 0.3) discard;
         }`,
      );
  };
  return m;
}

export function createWhaleInterior() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a0a14);
  scene.fog = new THREE.FogExp2(0x2c0a16, 0.034);
  scene.add(new THREE.HemisphereLight(0xffd8d0, 0x2a0c18, 0.8));
  const time = { value: 0 };
  // 带血管纹的柔软组织纹理
  const texture = noiseTexture('#cf9c9a', ['#ffffff', '#6a2c3c', '#c98884'], 256, 2);
  const vein = texture.image.getContext('2d');
  const vr = rng(8);
  vein.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    let x = vr() * 256, y = vr() * 256;
    vein.strokeStyle = i % 3 ? 'rgba(90,10,40,0.8)' : 'rgba(255,235,225,0.65)';
    vein.lineWidth = 1.5 + vr() * 5;
    vein.beginPath();
    vein.moveTo(x, y);
    for (let k = 0; k < 4; k++) vein.quadraticCurveTo(x + (vr() - 0.5) * 50, y + (vr() - 0.5) * 50, (x += (vr() - 0.3) * 38), (y += (vr() - 0.5) * 38));
    vein.stroke();
  }

  const shapes = shapeUniforms();
  const addWall = (self, geometry, color, position, quaternion) => {
    const m = mesh(scene, geometry, tissue(self, color, texture, time, shapes));
    m.position.copy(position);
    if (quaternion) m.quaternion.copy(quaternion);
  };
  W.CHAMBERS.forEach((c, i) => {
    addWall(i, new THREE.SphereGeometry(c.r, 56, 40), c.color, new THREE.Vector3().copy(c.c));
    const light = new THREE.PointLight(c.id === 'side' ? 0xd8a8ff : 0xffb0a0, c.r * 5, c.r * 2.4, 1.6);
    light.position.set(c.c.x + c.r * 0.35, c.c.y + c.r * 0.55, c.c.z + c.r * 0.2);
    scene.add(light);
  });
  W.LINKS.forEach(([a, b], i) => {
    const from = new THREE.Vector3().copy(W.chamber(a).c), to = new THREE.Vector3().copy(W.chamber(b).c);
    const d = to.clone().sub(from), len = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    addWall(NC + i, new THREE.CylinderGeometry(W.TUBE_R, W.TUBE_R, len, 32, Math.ceil(len), true), 0xb86470, from.add(to).multiplyScalar(0.5), q);
  });

  const r = rng(5);
  // 柔软的壁面隆起，让空间有起伏和远近层次
  const dummy = new THREE.Object3D();
  const others = (p, self) => W.CHAMBERS.some((c) => c !== self && p.distanceTo(c.c) < c.r + 0.8)
    || W.LINKS.some(([a, b]) => new THREE.Line3(new THREE.Vector3().copy(W.chamber(a).c), new THREE.Vector3().copy(W.chamber(b).c)).closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p) < W.TUBE_R + 0.8);
  for (const c of W.CHAMBERS) {
    const n = Math.round(c.r * c.r * 1.2);
    const bumps = new THREE.InstancedMesh(geo.sphere(1, 12, 8), mat(c.color, { roughness: 0.5, emissive: c.color, emissiveIntensity: 0.1 }), n);
    let used = 0;
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, s = Math.sqrt(1 - y * y);
      const dir = new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s);
      dummy.position.copy(dir).multiplyScalar(c.r + 0.12).add(c.c);
      if (others(dummy.position, c)) continue;
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      const w = 0.45 + r() * 0.8;
      dummy.scale.set(w, 0.25 + r() * 0.35, w * (0.5 + r()));
      dummy.updateMatrix();
      bumps.setMatrixAt(used++, dummy.matrix);
    }
    bumps.count = used;
    scene.add(bumps);
  }
  const still = group(scene); // 不会动的组织，最后合并
  // 胃：褶皱与胃液光点
  for (const id of ['fore', 'main']) {
    const c = W.chamber(id);
    for (let i = 0; i < 5; i++) {
      const y = -c.r * 0.55 - i * 0.12;
      const t = mesh(still, geo.torus(c.r * (0.45 + i * 0.07), 0.35), mat(c.color, { emissive: c.color, emissiveIntensity: 0.18 }), c.c.x, c.c.y + y, c.c.z + (i - 2) * 0.9);
      t.rotation.x = Math.PI / 2 + (r() - 0.5) * 0.25;
    }
  }
  // 肠道环状皱襞
  for (const id of ['gut1', 'gut2', 'gut3', 'gut4']) {
    const c = W.chamber(id);
    for (const k of [-0.5, 0.5]) mesh(still, geo.torus(c.r * 0.82, 0.3), mat(0xe8b078, { emissive: 0x8a5030, emissiveIntensity: 0.4 }), c.c.x, c.c.y, c.c.z + k * c.r).rotation.z = r();
  }
  // 牙齿状的鲸须在嘴边
  for (let i = -6; i <= 6; i++) {
    for (const [y, rot] of [[3.6, Math.PI], [-3.6, 0]]) {
      const t = mesh(still, geo.cone(0.28, 2.2, 6), mat(0xf4ecd8, { emissive: 0x605848 }), i * 0.55, y, 3.7 - Math.abs(i) * 0.12);
      t.rotation.z = rot;
    }
  }
  const exitGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0x9fe8ff, transparent: true, opacity: 0.55, depthWrite: false }));
  exitGlow.position.set(0, 0, 5);
  exitGlow.scale.set(4.5, 3.2, 1);
  scene.add(exitGlow);

  // 心脏：两个心房心室鼓包 + 血管
  const heartDef = W.ORGANS[0];
  const heart = group(scene, heartDef.c.x, heartDef.c.y, heartDef.c.z), basic = group(heart);
  const red = mat(0xa8182e, { roughness: 0.55, emissive: 0x3c040e, emissiveIntensity: 0.8 });
  // 心形：下端收尖、顶部中央下陷
  const shape = new THREE.SphereGeometry(2.1, 48, 36);
  const sp = shape.attributes.position;
  const heartPoint = (x, y, z) => {
    const k = y / 2.1;
    if (k < 0) { const t = 1 - 0.75 * k * k; x *= t; z *= t; y *= 1.3; x += k * k * 0.5; }
    else y -= 0.55 * Math.exp(-x * x * 2.2) * k;
    return [x * 1.08, y, z * 0.85];
  };
  for (let i = 0; i < sp.count; i++) sp.setXYZ(i, ...heartPoint(sp.getX(i), sp.getY(i), sp.getZ(i)));
  shape.computeVertexNormals();
  mesh(basic, shape, red);
  // 冠状血管贴着表面蜿蜒
  const vr2 = rng(23);
  for (let i = 0; i < 14; i++) {
    let a = (i / 14) * 6.283, e = 0.9;
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const [x, y, z] = heartPoint(Math.cos(a) * Math.cos(e) * 2.14, Math.sin(e) * 2.14, Math.sin(a) * Math.cos(e) * 2.14);
      pts.push(new THREE.Vector3(x, y, z));
      a += (vr2() - 0.5) * 0.5;
      e -= 0.27;
    }
    mesh(basic, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, i % 2 ? 0.05 : 0.09, 6), mat(i % 3 ? 0x5a1030 : 0x34408a, { roughness: 0.4 }));
  }
  for (const [x, c] of [[-0.6, 0xc82a42], [0.6, 0x4a5ac8]]) mesh(basic, geo.cyl(0.32, 0.46, 2.6, 14), mat(c, { emissive: c, emissiveIntensity: 0.15 }), x, 2.4, 0).rotation.z = -x * 0.55;
  const heartLight = new THREE.PointLight(0xffb0a8, 12, 14, 1.4);
  heartLight.position.set(heartDef.c.x + 4, heartDef.c.y + 2.5, heartDef.c.z + 2);
  scene.add(heartLight);

  const lungs = W.ORGANS.slice(1).map((o) => {
    const g = group(scene, o.c.x, o.c.y, o.c.z);
    mesh(g, geo.sphere(o.r * 0.8, 24, 18), mat(0xf0a8bc, { emissive: 0x803850, emissiveIntensity: 0.5 }));
    for (let i = 0; i < 70; i++) {
      const y = 1 - (2 * (i + 0.5)) / 70, a = i * 2.4, s = Math.sqrt(1 - y * y);
      mesh(g, geo.sphere(0.4, 8, 6), mat(i % 3 ? 0xf4bccc : 0xd88aa4, { emissive: 0x703048, emissiveIntensity: 0.35 }), Math.cos(a) * s * o.r * 0.75, y * o.r * 0.75, Math.sin(a) * s * o.r * 0.75);
    }
    return g;
  });
  merge(still, ({ z }) => Math.floor(z / 30));
  for (const g of [basic, ...lungs]) merge(g);
  const motes = particles(scene, 1600, [56, 34, 100], 0xffd8c8, 0.14, [0, 0, -40]);

  const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 200);
  const lamp = new THREE.PointLight(0xfff0e8, 6, 14, 1.4);
  camera.add(lamp);
  scene.add(camera);

  return {
    scene, camera, heart,
    /** 换成心脏模型，血肉自带一点亮度，免得在鲸腹里发黑。返回 [新心脏, 换上去]。 */
    dress(pick) {
      const { geometry, material } = pick('heart'), flesh = material.clone();
      Object.assign(flesh, { emissive: new THREE.Color(0xff8a80), emissiveIntensity: 0.16, emissiveMap: flesh.map });
      const next = group(null, 0, -2.9, 0);
      mesh(next, geometry, flesh).scale.setScalar(2.2);
      next.rotation.y = 0.9;
      return [next, () => { heart.remove(basic); basic.traverse((o) => o.geometry?.dispose()); heart.add(next); }];
    },
    /** 心脏按 1.2 秒一个周期做双拍收缩（音频用同一周期）。 */
    update(t) {
      time.value = t;
      const k = t % 1.2;
      const beat = Math.exp(-(((k - 0.12) / 0.07) ** 2)) + 0.7 * Math.exp(-(((k - 0.42) / 0.07) ** 2));
      heart.scale.setScalar(1 - beat * 0.09);
      heartLight.intensity = 10 + beat * 14;
      lungs.forEach((l, i) => l.scale.setScalar(1 + Math.sin(t * 0.9 + i) * 0.06));
      motes.position.set(Math.sin(t * 0.21) * 0.8, Math.sin(t * 0.33) * 0.6, Math.cos(t * 0.17) * 0.8);
    },
  };
}

export function createFantasy() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0630);
  scene.add(new THREE.AmbientLight(0xffffff, 1.4));
  const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 200);
  const r = rng(77);
  const bubbles = [];
  const colors = [0x6fe8ff, 0xff8fd8, 0xffe06a, 0x9cff8a, 0xb59bff];
  for (let i = 0; i < 160; i++) {
    const c = colors[i % colors.length];
    const a = r() * 6.283, d = 3 + r() * 9;
    const b = mesh(scene, geo.sphere(0.4, 14, 10), mat(c, { emissive: c, emissiveIntensity: 0.7, transparent: true, opacity: 0.55, depthWrite: false }), Math.cos(a) * d, Math.sin(a) * d, -r() * 90);
    b.scale.setScalar(0.3 + r() * 1.5);
    bubbles.push(b);
  }
  const rings = [];
  for (let i = 0; i < 14; i++) rings.push(mesh(scene, geo.torus(6, 0.08), glow(colors[i % colors.length], 1), 0, 0, -i * 6));
  return {
    scene, camera,
    update(t, dt) {
      for (const o of [...bubbles, ...rings]) { o.position.z += 9 * dt; if (o.position.z > 4) o.position.z -= 84; }
      rings.forEach((o, i) => (o.rotation.z = t * 0.4 + i));
      camera.rotation.z = Math.sin(t * 0.6) * 0.15;
    },
  };
}
