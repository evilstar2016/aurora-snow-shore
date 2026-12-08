// 共享几何体与材质：相同参数只建一次。
import * as THREE from 'three';

const geoCache = new Map(), matCache = new Map();
const cached = (map, key, make) => { if (!map.has(key)) map.set(key, make()); return map.get(key); };

export const geo = {
  box: (w, h, d) => cached(geoCache, `b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  cyl: (rt, rb, h, s = 12, open = false) => cached(geoCache, `c${rt},${rb},${h},${s},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open)),
  sphere: (r, w = 16, h = 12) => cached(geoCache, `s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h)),
  cone: (r, h, s = 10) => cached(geoCache, `k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)),
  capsule: (r, l) => cached(geoCache, `p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 4, 10)),
  torus: (r, t) => cached(geoCache, `t${r},${t}`, () => new THREE.TorusGeometry(r, t, 8, 20)),
};

export const mat = (color, extra = {}) =>
  cached(matCache, `${color}|${JSON.stringify(extra)}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...extra }));
export const glow = (color, intensity = 1) => mat(color, { emissive: color, emissiveIntensity: intensity });

export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export const box = (parent, w, h, d, material, x, y, z) => mesh(parent, geo.box(w, h, d), material, x, y, z);
export const group = (parent, x = 0, y = 0, z = 0) => {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
};

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function noiseTexture(base, vary, size = 128, repeat = 4, streak = false) {
  const t = canvasTexture(size, size, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, size, size);
    for (let i = 0; i < size * 14; i++) {
      x.fillStyle = vary[i % vary.length];
      x.globalAlpha = 0.25;
      x.fillRect(Math.random() * size, Math.random() * size, streak ? 24 : 3, streak ? 1.5 : 3);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  return t;
}

export const dotTexture = () => cached(matCache, 'dot', () => canvasTexture(32, 32, (x) => {
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 32, 32);
}));
