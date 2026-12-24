import * as THREE from 'three';
import { terrainHeight, coastZ, fishingSpot } from '../core/terrain.js';
import { TREES, HOUSE } from '../core/layout.js';
import { rng } from '../core/math.js';
import { geo, mat, mesh, box, group, dotTexture, glow, canvasTexture } from './kit.js';
import { markShadows, merge } from './batch.js';

const SNOW_COUNT = 1800;
const PRINTS = 260;

/** 月亮方向：天上的月亮、投影光、海面反光共用。 */
export const MOON_DIR = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();

const NOISE = `
  float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
    return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }`;
/** 天空底色与极光，天穹和海面倒影共用。输出线性颜色。 */
const SKY = `${NOISE}
  uniform float time, festival;
  vec3 skyColor(vec3 d, float detail){
    float y = max(d.y, 0.0);
    vec3 c = mix(vec3(0.012,0.028,0.062), vec3(0.0015,0.003,0.013), smoothstep(0.0,0.65,y));
    c += vec3(0.05,0.06,0.09) * pow(max(dot(d, moonDir),0.0), 24.0);
    vec2 ring = normalize(d.xz + vec2(1e-4));
    for (int i=0;i<3;i++){
      float fi = float(i);
      float fold = vn(ring*2.1 + fi*7.0 + time*0.03);
      float wave = 0.10 + fi*0.12 + fold*0.26 + 0.03*vn(ring*9.0 - time*0.05 + fi);
      float up = y - wave;
      float band = up > 0.0 ? exp(-up*(5.5 - festival*1.5)) : exp(up*46.0);
      float rays = mix(0.7, 0.35 + 0.95*vn(vec2(dot(ring,vec2(31.0,17.0)) + fold*9.0, time*0.22 + fi*5.0)), detail);
      float patchy = smoothstep(0.28,0.78, vn(ring*1.5 - time*0.018 + fi*3.0) + festival*0.35);
      vec3 low = mix(vec3(0.03,0.62,0.26), vec3(0.02,0.5,0.55), fi*0.4);
      vec3 high = mix(vec3(0.22,0.08,0.55), vec3(0.65,0.08,0.35), festival*vn(ring*3.0+time*0.1));
      c += mix(low, high, smoothstep(0.0,0.24,up)) * band * rays * patchy * (0.42 + festival*0.42);
    }
    return c;
  }`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

function sky(shared) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: shared,
    // 深度固定在最远处并最后绘制：被地面和房屋挡住的像素不用算极光
    vertexShader: `varying vec3 d; void main(){ d = position; gl_Position = (projectionMatrix * modelViewMatrix * vec4(position,1.0)).xyww; }`,
    fragmentShader: `uniform vec3 moonDir; varying vec3 d; ${SKY}
      void main(){ gl_FragColor = vec4(skyColor(normalize(d), 1.0), 1.0); ${OUT} }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), material);
  dome.renderOrder = 1000;
  return dome;
}

function stars() {
  const r = rng(4), pos = [], col = [];
  for (let i = 0; i < 2200; i++) {
    const a = r() * 6.283, e = Math.asin(0.04 + r() * 0.96), k = 0.15 + r() ** 5 * 1.6, warm = r();
    pos.push(Math.cos(a) * Math.cos(e) * 390, Math.sin(e) * 390, Math.sin(a) * Math.cos(e) * 390);
    col.push(k * (0.8 + warm * 0.25), k * 0.9, k * (1.1 - warm * 0.25));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ vertexColors: true, size: 1.7, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}

function moonDisc() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(74, 74), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 u; void main(){ u = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 u; ${NOISE}
      void main(){ float r = length(u)*5.2; float disc = smoothstep(1.0,0.96,r);
        float maria = 0.72 + 0.4*vn(u*17.0+3.0)*vn(u*31.0+8.0) - 0.28*smoothstep(0.45,0.7,vn(u*13.0+1.7));
        vec3 c = vec3(1.0,0.97,0.9)*disc*maria*1.5 + vec3(0.35,0.45,0.7)*(1.0-disc)*0.3*pow(max(0.0,1.0-length(u)),3.0);
        gl_FragColor = vec4(c,1.0); ${OUT} }`,
  }));
  m.renderOrder = -1;
  return m;
}

function terrain() {
  const g = new THREE.PlaneGeometry(360, 320, 300, 266);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 40);
  const p = g.attributes.position, colors = [];
  const snow = new THREE.Color(0xe6edf7), shore = new THREE.Color(0x77818f), sand = new THREE.Color(0x51604f), deep = new THREE.Color(0x1d3b4a), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    let h = terrainHeight(x, z);
    // 木屋地面下压一点，避免与地板重叠闪烁
    if (x > HOUSE.x0 - 1 && x < HOUSE.x1 + 1 && z > HOUSE.z0 - 1 && z < HOUSE.z1 + 1) h -= 0.12;
    p.setY(i, h);
    if (h > 0.7) c.copy(snow);
    else if (h > -0.3) c.copy(shore).lerp(snow, Math.max(0, h / 0.7));
    else c.copy(sand).lerp(deep, Math.min(1, -h / 22));
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 });
  // 雪面细节：风吹的波纹、颗粒起伏，以及随视线闪烁的冰晶
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; ${NOISE}
      float relief(vec2 p, float fine){
        float drift = vn(vec2(p.x*0.55 + p.y*0.2, p.y*1.5)) * 0.16 + vn(p*0.35)*0.3;
        return drift + (vn(p*7.0)*0.016 + vn(p*23.0)*0.006) * fine; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float dist = length(vViewPosition), fine = smoothstep(26.0, 4.0, dist), e = mix(0.35, 0.02, fine);
        float r0 = relief(vW.xz, fine);
        vec2 slope = vec2(relief(vW.xz+vec2(e,0.0),fine)-r0, relief(vW.xz+vec2(0.0,e),fine)-r0) / e;
        normal = normalize(normal - mat3(viewMatrix) * vec3(slope.x,0.0,slope.y) * 0.75);
        float snowy = smoothstep(0.3, 0.9, vW.y);
        diffuseColor.rgb *= mix(1.0, 0.82 + 0.22*smoothstep(0.1,0.42,r0), snowy);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec2 cell = floor(vW.xz*38.0); float k = h21(cell);
          vec3 vd = normalize(cameraPosition - vW);
          float glint = pow(0.5+0.5*sin(k*631.0 + dot(vd,vec3(41.0,23.0,37.0))*(3.0+k*5.0)), 60.0);
          float dotShape = smoothstep(0.5,0.1,length(fract(vW.xz*38.0)-0.5));
          totalEmissiveRadiance += vec3(0.65,0.8,1.0) * glint * dotShape * step(0.93,k) * snowy * smoothstep(18.0,3.0,dist) * 1.3; }`);
  };
  const land = new THREE.Mesh(g, m);
  land.receiveShadow = true;
  land.renderOrder = 900; // 雪面着色最贵，排在房屋和树之后画，被挡住的部分不用算
  return land;
}

function sea(shared) {
  const material = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false, uniforms: shared,
    vertexShader: `uniform float time; varying vec3 w;
      void main(){ vec4 p = modelMatrix * vec4(position,1.0);
        p.y += sin(p.x*0.35 + time*1.1)*0.09 + sin(p.z*0.5 - time*1.4)*0.12 + sin((p.x+p.z)*0.13+time*0.6)*0.1;
        w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `uniform vec3 moonDir; varying vec3 w; ${SKY}
      float coast(float x){ return 30.0+6.0*sin(x/17.0)+3.0*sin(x/7.0+1.0)+1.2*sin(x/2.9); }
      float waves(vec2 p){ return vn(p*0.45+vec2(time*0.35,-time*0.2))*0.5 + vn(p*1.3+vec2(-time*0.5,-time*0.55))*0.2 + vn(p*3.7+vec2(time*0.7,-time*0.9))*0.07; }
      void main(){
        float off = w.z - coast(w.x);
        if (off < -0.6) discard;
        vec3 v = cameraPosition - w; float d = length(v); v /= d;
        float calm = 1.0/(1.0+d*0.03), e = 0.06 + d*0.004;
        float h0 = waves(w.xz);
        vec3 n = normalize(vec3(-(waves(w.xz+vec2(e,0.0))-h0)/e*calm, 1.0, -(waves(w.xz+vec2(0.0,e))-h0)/e*calm));
        bool below = cameraPosition.y < 0.0;
        float fres = 0.03 + 0.97*pow(1.0-clamp(abs(dot(n,v)),0.0,1.0), 5.0);
        vec3 c = mix(vec3(0.002,0.012,0.022), vec3(0.004,0.05,0.055), clamp(h0*1.3-0.25,0.0,1.0)*exp(-max(off,0.0)*0.02));
        vec3 refl = reflect(-v,n); refl.y = abs(refl.y);
        c = mix(c, skyColor(refl,0.0), below ? 0.05 : fres);
        c += vec3(0.85,0.92,1.0)*pow(max(dot(refl,moonDir),0.0), 220.0)*(below?0.0:2.2);
        float edge = off + (vn(vec2(w.x*0.8,time*0.35))-0.5)*1.6 + sin(time*0.8)*0.6;
        float foam = smoothstep(2.4,0.0,edge)*(0.45+0.55*vn(w.xz*5.0+time*0.3)) + smoothstep(0.25,0.0,abs(edge-3.6))*vn(w.xz*3.0)*0.35;
        foam += smoothstep(0.6,0.72,h0)*0.12*calm;
        c = mix(c, vec3(0.3,0.38,0.48), clamp(foam,0.0,1.0)*0.8);
        c = mix(c, vec3(0.012,0.028,0.062), smoothstep(90.0,280.0,d));
        float alpha = below ? 0.35 + h0*0.35 : mix(0.8, 0.97, fres);
        gl_FragColor = vec4(c, alpha); ${OUT}
      }`,
  });
  const g = new THREE.PlaneGeometry(800, 600, 260, 195);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, material);
  m.position.set(0, 0, 300);
  m.renderOrder = 2;
  return m;
}

/** 一棵松树：层层下垂的锯齿枝裙，枝面积雪，合成单个几何体以便实例化。 */
function pineGeometry(seed) {
  const r = rng(seed), pos = [], col = [], index = [];
  const green = new THREE.Color(0x16342b), dark = new THREE.Color(0x0a1c18), snow = new THREE.Color(0xe4ecf7), bark = new THREE.Color(0x5a4436), c = new THREE.Color();
  const push = (x, y, z, color) => { pos.push(x, y, z); col.push(color.r, color.g, color.b); return pos.length / 3 - 1; };
  const N = 7;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 6.283, b = ((i + 1) / N) * 6.283;
    const q = [[a, 0.2, -0.4], [b, 0.2, -0.4], [b, 0.07, 3], [a, 0.07, 3]].map(([t, rad, y]) => push(Math.cos(t) * rad, y, Math.sin(t) * rad, bark));
    index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
  const LAYERS = 9;
  for (let l = 0; l < LAYERS; l++) {
    const f = l / (LAYERS - 1), y = 0.95 + f * 3.25, rad = (1 - f) ** 0.8 * 1.5 + 0.2, arms = 9 + Math.round((1 - f) * 6), spin = r() * 6;
    const top = push(0, y + 0.62, 0, c.copy(green).lerp(snow, 0.5));
    const ring = [];
    for (let i = 0; i < arms * 2; i++) {
      const tip = i % 2 === 0, a = spin + (i / (arms * 2)) * 6.283 + (r() - 0.5) * 0.12, k = tip ? rad * (0.82 + r() * 0.32) : rad * 0.5;
      const mid = push(Math.cos(a) * k * 0.55, y + 0.24 - (tip ? 0 : 0.1), Math.sin(a) * k * 0.55, c.copy(green).lerp(snow, tip ? 0.55 + r() * 0.4 : 0.1));
      const end = push(Math.cos(a) * k, y - (tip ? 0.16 + r() * 0.2 : 0.05), Math.sin(a) * k, c.copy(green).lerp(tip ? snow : dark, tip ? 0.15 + r() * 0.35 : 0.5));
      ring.push([mid, end]);
    }
    const under = push(0, y - 0.02, 0, dark);
    ring.forEach(([m0, e0], i) => {
      const [m1, e1] = ring[(i + 1) % ring.length];
      index.push(top, m1, m0, m0, m1, e1, m0, e1, e0, under, e0, e1);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function forest(shared) {
  const g = group(null), r = rng(5), o = new THREE.Object3D(), tone = new THREE.Color();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.time = shared.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { float ph = instanceMatrix[3][0]*0.7 + instanceMatrix[3][2]*0.4;
        float k = position.y*position.y*0.0035; transformed.x += sin(time*0.9+ph)*k + sin(time*2.3+ph+position.y)*k*0.35; transformed.z += cos(time*0.7+ph)*k*0.6; }`);
  };
  const VARIANTS = 3;
  for (let v = 0; v < VARIANTS; v++) {
    const list = TREES.filter((_, i) => i % VARIANTS === v);
    const inst = new THREE.InstancedMesh(pineGeometry(31 + v), m, list.length);
    list.forEach((t, i) => {
      o.position.set(t.x, terrainHeight(t.x, t.z), t.z);
      o.rotation.y = r() * 6.283;
      o.scale.set(t.s, t.s * (0.95 + r() * 0.35), t.s);
      o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
      inst.setColorAt(i, tone.setScalar(0.8 + r() * 0.35));
    });
    inst.castShadow = inst.receiveShadow = true;
    g.add(inst);
  }
  return g;
}

/** 远山：环绕陆地三面的连续山脊，按坡度分出积雪与裸岩。 */
function mountains() {
  const r = rng(9), offs = Array.from({ length: 5 }, () => [r() * 50, r() * 50]);
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
  };
  const ridged = (x, z) => { let s = 0, amp = 0.55, f = 1 / 58; for (const [a, b] of offs) { s += amp * (1 - Math.abs(noise(x * f + a, z * f + b) * 2 - 1)) ** 1.7; amp *= 0.47; f *= 2.1; } return s; };
  const A = 260, R = 34, pos = [], index = [];
  for (let i = 0; i <= A; i++) for (let j = 0; j <= R; j++) {
    // 角度从东南沿北侧绕到西南
    const a = -0.42 + (i / A) * (Math.PI + 0.84), rad = 112 + (j / R) ** 1.3 * 190;
    const x = Math.cos(a) * rad * 1.12, z = -Math.sin(a) * rad;
    const rise = Math.min(1, Math.max(0, (rad - 116) / 80)), sea = Math.min(1, Math.max(0, (62 - z) / 60));
    pos.push(x, -9 + (rise * rise * (3 - 2 * rise)) * sea * (16 + ridged(x, z) * 74), z);
  }
  for (let i = 0; i < A; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const n = g.attributes.normal, col = [], rock = new THREE.Color(0x323d52), snow = new THREE.Color(0xd3deef), c = new THREE.Color();
  for (let i = 0; i < n.count; i++) { const k = Math.min(1, Math.max(0, (Math.abs(n.getY(i)) - 0.52) / 0.2)); c.copy(rock).lerp(snow, k); col.push(c.r, c.g, c.b); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  // 远景自带空气透视，不走场景雾，否则会整片糊掉
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, fog: false });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float air = 1.0 - exp(-length(vViewPosition)*0.0042);
      outgoingLight = mix(outgoingLight, vec3(0.012,0.028,0.062), air); #include <opaque_fragment>`.replace('; #include', ';\n#include'));
  };
  return new THREE.Mesh(g, m);
}

/** 雪地鞋印：中间压暗，边缘挤出一圈亮雪。 */
const printTexture = () => canvasTexture(64, 128, (x) => {
  const sole = (grow) => { x.beginPath(); x.ellipse(32, 44, 17 + grow, 32 + grow, 0, 0, 7); x.ellipse(32, 96, 13 + grow, 18 + grow, 0, 0, 7); x.fill(); };
  x.filter = 'blur(3px)'; x.fillStyle = 'rgba(235,243,255,0.5)'; sole(7);
  x.filter = 'blur(2px)'; x.fillStyle = 'rgba(74,94,134,0.6)'; sole(0);
  x.filter = 'blur(3px)'; x.fillStyle = 'rgba(120,142,180,0.4)'; x.beginPath(); x.ellipse(35, 52, 9, 22, 0, 0, 7); x.fill();
});

export function createEnvironment(scene) {
  const root = group(scene);
  const shared = { time: { value: 0 }, festival: { value: 0 }, moonDir: { value: MOON_DIR } };
  const dome = sky(shared), starField = stars(), moon = moonDisc();
  const land = terrain(), ocean = sea(shared), far = mountains();
  root.add(dome, starField, moon, land, ocean, forest(shared), far);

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
  const rockMat = mat(0x45505f, { flatShading: true }), rocks = group(root);
  for (let i = 0; i < 70; i++) {
    const x = -95 + r() * 190;
    if (Math.abs(x - fs.x) < 4 || (x > -28 && x < -18)) continue;
    const z = coastZ(x) + (r() - 0.35) * 3;
    const s = 0.2 + r() * 0.8;
    const rock = mesh(rocks, new THREE.DodecahedronGeometry(1, 0), rockMat, x, terrainHeight(x, z), z);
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
  const printGeo = new THREE.PlaneGeometry(0.15, 0.31);
  printGeo.rotateX(-Math.PI / 2);
  printGeo.rotateY(Math.PI);
  const prints = new THREE.InstancedMesh(printGeo, new THREE.MeshStandardMaterial({ map: printTexture(), roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), PRINTS);
  prints.receiveShadow = true;
  prints.count = 0;
  prints.frustumCulled = false;
  root.add(prints);
  let printIndex = 0;
  const o = new THREE.Object3D();

  markShadows(root);
  merge(pier);
  merge(rocks, ({ x }) => Math.floor(x / 50));

  return {
    root, land,
    /** 极光祭强度 0–1。 */
    setFestival(k) { shared.festival.value = k; },
    addPrint({ x, z, yaw, foot }) {
      const px = x + Math.cos(yaw) * 0.11 * foot, pz = z - Math.sin(yaw) * 0.11 * foot;
      o.position.set(px, terrainHeight(px, pz) + 0.02, pz);
      o.rotation.set(0, yaw, 0);
      o.updateMatrix();
      prints.setMatrixAt(printIndex % PRINTS, o.matrix);
      printIndex++;
      prints.count = Math.min(printIndex, PRINTS);
      prints.instanceMatrix.needsUpdate = true;
    },
    printCount: () => printIndex,
    update(dt, t, camera, { indoors, underwater }) {
      shared.time.value = t;
      dome.position.set(camera.position.x, 0, camera.position.z);
      starField.position.copy(dome.position);
      moon.position.copy(camera.position).addScaledVector(MOON_DIR, 360);
      moon.lookAt(camera.position);
      dome.visible = starField.visible = moon.visible = !underwater;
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
