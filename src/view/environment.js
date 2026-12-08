import * as THREE from 'three';
import { terrainHeight, coastZ, fishingSpot } from '../core/terrain.js';
import { TREES, HOUSE } from '../core/layout.js';
import { rng } from '../core/math.js';
import { geo, mat, mesh, box, group, dotTexture, glow } from './kit.js';

const SNOW_COUNT = 1800;
const PRINTS = 160;

function sky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec3 d; void main(){ d = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float time; varying vec3 d;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main(){
        float y = d.y;
        vec3 c = mix(vec3(0.055,0.10,0.19), vec3(0.008,0.015,0.05), smoothstep(0.0,0.7,y));
        float a = atan(d.x, d.z);
        vec2 ring = vec2(cos(a), sin(a));
        for (int i=0;i<3;i++){
          float fi = float(i);
          float wave = n(ring*2.2 + fi*7.0 + time*0.035) * 0.24 + 0.08 + fi*0.09;
          float band = exp(-pow((y - wave) * (y > wave ? 5.5 : 22.0), 2.0));
          float rays = 0.45 + 0.55 * n(ring*22.0 + vec2(time*0.18, y*2.0 + fi));
          float patchy = smoothstep(0.25,0.75, n(ring*1.6 - time*0.02 + fi*3.0));
          vec3 col = mix(vec3(0.1,0.95,0.55), vec3(0.55,0.3,0.95), smoothstep(wave, wave+0.2, y));
          c += col * band * rays * (0.25 + 0.75*patchy) * 0.75;
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 40, 24), material);
  dome.renderOrder = -2;
  return { dome, material };
}

function stars() {
  const r = rng(4), pos = [];
  for (let i = 0; i < 1400; i++) {
    const a = r() * 6.283, e = Math.asin(0.04 + r() * 0.96);
    pos.push(Math.cos(a) * Math.cos(e) * 390, Math.sin(e) * 390, Math.sin(a) * Math.cos(e) * 390);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfeaff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
}

function terrain() {
  const g = new THREE.PlaneGeometry(360, 320, 240, 214);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 40);
  const p = g.attributes.position, colors = [];
  const snow = new THREE.Color(0xdfe9f5), shore = new THREE.Color(0x8f9bab), sand = new THREE.Color(0x51604f), deep = new THREE.Color(0x1d3b4a), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let h = terrainHeight(x, z);
    // 木屋地面下压一点，避免与地板重叠闪烁
    if (x > HOUSE.x0 - 1 && x < HOUSE.x1 + 1 && z > HOUSE.z0 - 1 && z < HOUSE.z1 + 1) h -= 0.12;
    p.setY(i, h);
    if (h > 0.7) c.copy(snow).multiplyScalar(0.94 + 0.06 * Math.sin(x * 1.7) * Math.sin(z * 1.3));
    else if (h > -0.3) c.copy(shore).lerp(snow, Math.max(0, h / 0.7));
    else c.copy(sand).lerp(deep, Math.min(1, -h / 22));
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
}

function sea() {
  const material = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader: `uniform float time; varying vec3 w;
      void main(){ vec4 p = modelMatrix * vec4(position,1.0);
        p.y += sin(p.x*0.35 + time*1.1)*0.09 + sin(p.z*0.5 - time*1.4)*0.12 + sin((p.x+p.z)*0.13+time*0.6)*0.1;
        w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform float time; varying vec3 w;
      float coast(float x){ return 30.0+6.0*sin(x/17.0)+3.0*sin(x/7.0+1.0)+1.2*sin(x/2.9); }
      void main(){
        float off = w.z - coast(w.x);
        if (off < -0.6) discard;
        float rip = sin(w.x*1.3+time*1.6+sin(w.z*0.7))*sin(w.z*1.9-time*2.0+sin(w.x*0.5));
        vec3 c = vec3(0.015,0.07,0.13) + vec3(0.02,0.16,0.14)*max(rip,0.0)*0.6;
        float foam = smoothstep(2.2, 0.0, off + sin(w.x*1.7+time*1.8)*0.5 + sin(time*1.2)*0.7);
        c = mix(c, vec3(0.75,0.85,0.95), foam*0.85);
        float d = distance(w, cameraPosition);
        c = mix(c, vec3(0.055,0.10,0.18), smoothstep(80.0, 260.0, d));
        float alpha = cameraPosition.y < 0.0 ? 0.42 + max(rip,0.0)*0.2 : 0.86;
        gl_FragColor = vec4(c, alpha);
      }`,
  });
  const g = new THREE.PlaneGeometry(800, 600, 260, 195);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, material);
  m.position.set(0, 0, 300);
  m.renderOrder = 2;
  return { m, material };
}

function forest() {
  const g = group(null);
  const trunk = new THREE.InstancedMesh(geo.cyl(0.14, 0.22, 1.4, 6), mat(0x3b2a20), TREES.length);
  const layers = [0, 1, 2].map((i) => new THREE.InstancedMesh(geo.cone(1.5 - i * 0.36, 1.9, 8), mat(0x17372f), TREES.length));
  const caps = new THREE.InstancedMesh(geo.cone(0.46, 0.65, 8), mat(0xe6eef8), TREES.length);
  const o = new THREE.Object3D();
  TREES.forEach((t, i) => {
    const y = terrainHeight(t.x, t.z);
    const put = (inst, h) => { o.position.set(t.x, y + h * t.s, t.z); o.scale.setScalar(t.s); o.updateMatrix(); inst.setMatrixAt(i, o.matrix); };
    put(trunk, 0.6);
    layers.forEach((l, k) => put(l, 1.7 + k * 0.95));
    put(caps, 4.28);
  });
  g.add(trunk, ...layers, caps);
  return g;
}

function mountains() {
  const g = group(null), r = rng(9);
  const rock = new THREE.MeshStandardMaterial({ color: 0x5a6f93, flatShading: true, roughness: 1 });
  const snow = new THREE.MeshStandardMaterial({ color: 0xcfdcf2, flatShading: true, roughness: 1 });
  const peak = (x, z, h, w) => {
    const base = mesh(g, new THREE.ConeGeometry(w, h, 7, 1), rock, x, h / 2 - 3, z);
    base.rotation.y = r() * 6;
    const cap = mesh(g, new THREE.ConeGeometry(w * 0.4, h * 0.4, 7, 1), snow, x, h * 0.8 - 3 + 0.2, z);
    cap.rotation.y = base.rotation.y;
  };
  for (let x = -190; x <= 190; x += 24) peak(x + r() * 10, -115 - r() * 45, 20 + r() * 26, 28 + r() * 12);
  for (let z = -70; z <= 40; z += 24) for (const side of [-1, 1]) peak(side * (135 + r() * 25), z, 16 + r() * 20, 26);
  return g;
}

export function createEnvironment(scene) {
  const root = group(scene);
  const skyDome = sky(), starField = stars();
  const moon = mesh(root, geo.sphere(7, 20, 16), new THREE.MeshBasicMaterial({ color: 0xf2f4ff, fog: false }), -150, 170, -260);
  const land = terrain();
  const ocean = sea();
  const far = mountains();
  root.add(skyDome.dome, starField, land, ocean.m, forest(), far);

  // 浮冰
  const r = rng(21);
  const floes = [];
  const iceMat = mat(0xcfe6f5, { roughness: 0.4, flatShading: true });
  for (let i = 0; i < 34; i++) {
    const x = -90 + r() * 180;
    const f = mesh(root, new THREE.CylinderGeometry(0.8 + r() * 2.4, 0.6 + r() * 2, 0.5, 5 + (i % 3)), iceMat, x, 0.05, coastZ(x) + 14 + r() * 80);
    f.rotation.y = r() * 6;
    floes.push(f);
  }

  // 钓点木栈台
  const fs = fishingSpot();
  const wood = mat(0x7a5538);
  const pier = group(root, fs.x, 0, fs.z);
  for (let i = 0; i < 8; i++) box(pier, 2.2, 0.1, 0.5, wood, 0, terrainHeight(fs.x, fs.z + i * 0.55 - 1) + 0.12, i * 0.55 - 1);
  mesh(pier, geo.cyl(0.07, 0.07, 1.8, 8), wood, 1, 1.2, -1);
  mesh(pier, geo.sphere(0.07), glow(0x8dff9a, 0.8), 1, 2.1, -1);

  // 海岸礁石
  const rockMat = mat(0x45505f, { flatShading: true });
  for (let i = 0; i < 70; i++) {
    const x = -95 + r() * 190;
    if (Math.abs(x - fs.x) < 4 || (x > -28 && x < -18)) continue;
    const z = coastZ(x) + (r() - 0.35) * 3;
    const s = 0.2 + r() * 0.8;
    const rock = mesh(root, new THREE.DodecahedronGeometry(1, 0), rockMat, x, terrainHeight(x, z), z);
    rock.scale.set(s, s * 0.6, s);
    rock.rotation.set(r(), r(), r());
  }

  // 飘雪
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  for (let i = 0; i < SNOW_COUNT; i++) snowPos.set([(r() - 0.5) * 44, r() * 18, (r() - 0.5) * 44], i * 3);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: dotTexture(), color: 0xffffff, size: 0.11, transparent: true, depthWrite: false }));
  snow.frustumCulled = false;
  root.add(snow);

  // 脚印（环形缓冲）
  const printGeo = new THREE.CircleGeometry(0.1, 10);
  printGeo.scale(0.75, 1.35, 1);
  printGeo.rotateX(-Math.PI / 2);
  const prints = new THREE.InstancedMesh(printGeo, new THREE.MeshBasicMaterial({ color: 0x7f93b4, transparent: true, opacity: 0.55, depthWrite: false }), PRINTS);
  prints.count = 0;
  prints.frustumCulled = false;
  root.add(prints);
  let printIndex = 0;
  const o = new THREE.Object3D();

  return {
    root, land,
    addPrint({ x, z, yaw, foot }) {
      const px = x + Math.cos(yaw) * 0.11 * foot, pz = z - Math.sin(yaw) * 0.11 * foot;
      o.position.set(px, terrainHeight(px, pz) + 0.025, pz);
      o.rotation.set(0, yaw, 0);
      o.updateMatrix();
      prints.setMatrixAt(printIndex % PRINTS, o.matrix);
      printIndex++;
      prints.count = Math.min(printIndex, PRINTS);
      prints.instanceMatrix.needsUpdate = true;
    },
    printCount: () => printIndex,
    update(dt, t, camera, { indoors, underwater }) {
      skyDome.material.uniforms.time.value = t;
      ocean.material.uniforms.time.value = t;
      skyDome.dome.position.set(camera.position.x, 0, camera.position.z);
      starField.position.copy(skyDome.dome.position);
      skyDome.dome.visible = starField.visible = moon.visible = !underwater;
      far.visible = !underwater;
      floes.forEach((f, i) => { f.position.y = 0.05 + Math.sin(t * 0.9 + i) * 0.1; f.rotation.z = Math.sin(t * 0.7 + i * 2) * 0.04; });
      snow.visible = !underwater && camera.position.y > 0;
      if (!snow.visible) return;
      const cx = camera.position.x, cz = camera.position.z, base = Math.max(0, camera.position.y - 7);
      snow.position.set(cx, base, cz);
      const wx = 0.7 + Math.sin(t * 0.23) * 0.6;
      for (let i = 0; i < SNOW_COUNT; i++) {
        let x = snowPos[i * 3], y = snowPos[i * 3 + 1], z = snowPos[i * 3 + 2];
        y -= (0.55 + (i % 7) * 0.05) * dt;
        x += (wx + Math.sin(t + i) * 0.25) * dt;
        if (y < 0) y += 18;
        if (x > 22) x -= 44;
        // 木屋内不下雪
        if (indoors && x + cx > HOUSE.x0 - 0.3 && x + cx < HOUSE.x1 + 0.3 && z + cz > HOUSE.z0 - 0.3 && z + cz < HOUSE.z1 + 0.3) x -= 33;
        snowPos[i * 3] = x; snowPos[i * 3 + 1] = y; snowPos[i * 3 + 2] = z;
      }
      snowGeo.attributes.position.needsUpdate = true;
    },
  };
}
