// 餐食、饮料和手持小物。沙拉、松饼、汤面、煎鱼用 props.glb 里的模型，其余由代码搭成。
import * as THREE from 'three';
import { geo, mat, mesh, box, group, glow } from './kit.js';
import { DRINKS } from '../core/data.js';
import { rng } from '../core/math.js';
import { merge } from './batch.js';

let models = null;
/** 模型到了以后版本加一，桌上和手里的旧造型据此重做。 */
export const menu = { version: 0 };

const shapes = new Map();
const cached = (key, make) => { if (!shapes.has(key)) shapes.set(key, make()); return shapes.get(key); };
/** 旋转体：points 是 [半径, 高度] 的轮廓。 */
const lathe = (key, points, seg = 36) => cached(key, () => new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), seg));

const ceramic = (color) => mat(color, { roughness: 0.22, side: 2 });
const plate = (g, color = 0xf4f1ea, k = 1) => {
  const p = mesh(g, lathe('plate', [[0, 0.004], [0.1, 0.004], [0.108, 0], [0.118, 0.004], [0.13, 0.012], [0.2, 0.026], [0.203, 0.03], [0.198, 0.031], [0.13, 0.018], [0.112, 0.012], [0, 0.011]]), ceramic(color));
  p.scale.set(k, 1, k);
};
const bowl = (g, color) => mesh(g, lathe('bowl', [[0, 0.012], [0.07, 0.012], [0.072, 0], [0.082, 0], [0.084, 0.014], [0.12, 0.034], [0.148, 0.066], [0.162, 0.1], [0.166, 0.101], [0.158, 0.098], [0.143, 0.068], [0.115, 0.04], [0.07, 0.024], [0, 0.022]]), ceramic(color));
const disc = (g, r, y, color, extra = { roughness: 0.25 }) => mesh(g, geo.cyl(r, r, 0.006, 36), mat(color, extra), 0, y);

const scatter = (n, r, fn) => {
  for (let i = 0; i < n; i++) { const a = i * 2.4, d = r * Math.sqrt((i + 0.5) / n); fn(Math.cos(a) * d, Math.sin(a) * d, i, d / r); }
};
/** 香菜末、葱花之类的碎叶。 */
const herbs = (g, n, r, y, seed = 4, colors = [0x3f8f35, 0x5fae45, 0x2f7030]) => {
  const q = rng(seed);
  scatter(n, r, (x, z, i, k) => { box(g, 0.009, 0.003, 0.006, mat(colors[i % colors.length]), x + (q() - 0.5) * 0.02, typeof y === 'function' ? y(k) : y, z + (q() - 0.5) * 0.02).rotation.set(q() * 0.6, q() * 6, q() * 0.6); });
};
/** 蘑菇切片：伞盖加菌柄的剖面，边缘深、切面浅。 */
const sliceShape = (k) => cached(`slice${k}`, () => {
  const s = new THREE.Shape();
  s.moveTo(-0.008 * k, -0.026 * k); s.lineTo(0.008 * k, -0.026 * k); s.lineTo(0.009 * k, 0);
  s.quadraticCurveTo(0.032 * k, -0.008 * k, 0.031 * k, 0.006 * k); s.quadraticCurveTo(0.024 * k, 0.03 * k, 0, 0.031 * k); s.quadraticCurveTo(-0.024 * k, 0.03 * k, -0.031 * k, 0.006 * k); s.quadraticCurveTo(-0.032 * k, -0.008 * k, -0.009 * k, 0);
  return new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: false, curveSegments: 5 });
});
const mushroom = (g, x, y, z, turn, tilt = 1.35, k = 1) => {
  const m = group(g, x, y, z);
  m.rotation.set(-tilt, turn, 0, 'YXZ');
  mesh(m, sliceShape(1.12 * k), mat(0x8a5c38, { roughness: 0.6 }), 0, 0, -0.0012);
  mesh(m, sliceShape(k), mat(0xe8d2ae, { roughness: 0.6 }), 0, 0, 0.0012);
};
/** 一捧米饭：底下是米色小丘，表面铺满米粒。 */
const rice = (g, { r = 0.125, h = 0.06, y = 0.014, n = 420, colors, seed = 6 }) => {
  const q = rng(seed);
  mesh(g, geo.sphere(1, 24, 12), mat(colors[0], { roughness: 0.8 }), 0, y).scale.set(r, h, r);
  scatter(n, r * 0.98, (x, z, i, k) => {
    const m = mesh(g, geo.sphere(0.0052, 4, 3), mat(colors[i % colors.length], { roughness: 0.55 }), x + (q() - 0.5) * 0.01, y + h * Math.sqrt(Math.max(0, 1 - k * k * 0.97)) + q() * 0.004, z + (q() - 0.5) * 0.01);
    m.scale.set(1.75, 0.8, 0.8);
    m.rotation.set(0, q() * 3.14, (q() - 0.5) * 0.7);
  });
  return (k) => y + h * Math.sqrt(Math.max(0, 1 - k * k * 0.97));
};
const lemon = (g, x, y, z, turn) => {
  const m = group(g, x, y, z);
  m.rotation.set(0.25, turn, 0.2);
  mesh(m, geo.cyl(0.03, 0.03, 0.007, 20), mat(0xf2cf2a, { roughness: 0.4 }));
  mesh(m, geo.cyl(0.026, 0.026, 0.008, 20), mat(0xfff3b0, { roughness: 0.3 }));
  for (let i = 0; i < 4; i++) box(m, 0.046, 0.0085, 0.0014, mat(0xf4d94a), 0, 0, 0).rotation.y = (i * Math.PI) / 4;
};
const leaf = (g, x, y, z, turn, len, color, curl = 0.5) => {
  const m = group(g, x, y, z);
  m.rotation.set(0, turn, curl);
  mesh(m, geo.sphere(1, 10, 6), mat(color, { roughness: 0.55 }), len * 0.5, 0, 0).scale.set(len * 0.55, 0.004, len * 0.24);
  mesh(m, geo.sphere(1, 6, 4), mat(0xdfe9c4, { roughness: 0.5 }), len * 0.4, 0.002, 0).scale.set(len * 0.48, 0.004, len * 0.035);
};

const fromModel = (g, name) => { const { geometry, material } = models(name); return mesh(g, geometry, material); };
const simpleFish = (g, y, color) => {
  mesh(g, geo.sphere(0.1), mat(color, { roughness: 0.5 }), 0, y).scale.set(1.5, 0.35, 0.6);
  mesh(g, geo.cone(0.055, 0.09, 4), mat(color), -0.18, y).rotation.z = -Math.PI / 2;
  mesh(g, geo.sphere(0.012), mat(0x151515), 0.11, y + 0.03, 0.025);
};

const LOOKS = {
  salad(g) {
    if (models) return void fromModel(g, 'salad');
    bowl(g, 0x9c6b43); disc(g, 0.145, 0.078, 0x3f7a34);
    scatter(16, 0.12, (x, z, i) => mesh(g, geo.sphere(i % 3 ? 0.032 : 0.022, 7, 6), mat([0x58a83e, 0x8fce4a, 0xe0432f, 0xf0a030][i % 4]), x, 0.095 + (i % 2) * 0.012, z).scale.set(1, 0.6, 1));
  },
  // 蘑菇烩饭：奶油色米粒、煎过的蘑菇片、芝士薄片
  risotto(g) {
    plate(g, 0xf4f1ea);
    const top = rice(g, { r: 0.13, h: 0.042, colors: [0xe6d3a0, 0xf0e2ba, 0xdcc48c, 0xf4ead0] }), q = rng(5);
    scatter(11, 0.1, (x, z, i, k) => mushroom(g, x, top(k) + 0.008, z, i * 1.9, 1.2 + q() * 0.3, 0.95));
    for (let i = 0; i < 6; i++) { const a = i * 1.1 + 0.4, c = box(g, 0.036, 0.0018, 0.017, mat(0xfff2c4, { roughness: 0.45 }), Math.cos(a) * 0.045, top(0.4) + 0.016 + i * 0.001, Math.sin(a) * 0.045); c.rotation.set(q() * 0.5 - 0.25, q() * 6, q() * 0.5 - 0.25); }
    herbs(g, 34, 0.12, (k) => top(k) + 0.009);
  },
  // 奶油蘑菇汤：淋一圈奶油，撒黑胡椒，配两片烤面包
  soup(g) {
    bowl(g, 0xdfe7ee);
    disc(g, 0.149, 0.075, 0xd8bd92);
    const swirl = Array.from({ length: 34 }, (_, i) => { const a = i * 0.38, d = 0.016 + i * 0.003; return new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d); });
    mesh(g, cached('swirl', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(swirl), 90, 0.005, 5)), mat(0xfffaf0, { roughness: 0.25 }), 0, 0.0775).scale.y = 0.35;
    scatter(6, 0.095, (x, z, i) => mushroom(g, x, 0.083, z, i * 2.2, 1.5, 0.95));
    herbs(g, 26, 0.12, 0.081);
    herbs(g, 30, 0.13, 0.0795, 9, [0x2a2320, 0x40332c]);
    for (const [x, a] of [[0.1, 0.5], [0.13, 0.78]]) {
      const t = group(g, x, 0.1, -0.075);
      t.rotation.set(0.9, a, 0.3);
      mesh(t, geo.capsule(0.034, 0.05), mat(0xb87333, { roughness: 0.9 })).scale.set(1, 1, 0.26);
      mesh(t, geo.capsule(0.029, 0.048), mat(0xf0d8a4, { roughness: 0.95 }), 0, 0, 0.003).scale.set(1, 1, 0.26);
    }
  },
  // 金黄蛋炒饭：蛋块、青豆、胡萝卜丁、葱花
  friedRice(g) {
    plate(g, 0xdbe9f2);
    const top = rice(g, { r: 0.128, h: 0.066, colors: [0xe9b94a, 0xf6dd8e, 0xf0c660, 0xfaecb8] }), q = rng(11);
    scatter(17, 0.118, (x, z, i, k) => { const e = mesh(g, geo.sphere(0.015, 7, 5), mat(i % 3 ? 0xffd23e : 0xfff0b8, { roughness: 0.6 }), x, top(k) + 0.004, z); e.scale.set(1 + q() * 0.6, 0.5, 0.8 + q() * 0.5); e.rotation.set(q() - 0.5, q() * 6, q() - 0.5); });
    scatter(18, 0.12, (x, z, i, k) => mesh(g, geo.sphere(0.0085, 8, 6), mat(0x5aa83c, { roughness: 0.4 }), z, top(k) + 0.006, -x));
    scatter(16, 0.112, (x, z, i, k) => { box(g, 0.012, 0.012, 0.012, mat(0xe8762c, { roughness: 0.5 }), -z, top(k) + 0.005, x).rotation.set(q() * 3, q() * 3, 0); });
    scatter(20, 0.115, (x, z, i, k) => { mesh(g, geo.torus(0.0055, 0.0022), mat(i % 2 ? 0x7fc25a : 0x3f9a3c), -x, top(k) + 0.01, -z).rotation.set(1.3 + q() * 0.5, 0, q() * 3); });
  },
  pancake(g) {
    plate(g, 0xf6dfe4);
    if (models) { fromModel(g, 'pancake').position.y = 0.014; return; }
    for (let i = 0; i < 4; i++) mesh(g, geo.cyl(0.11 - i * 0.006, 0.11 - i * 0.006, 0.028, 20), mat(0xd99a48), (i % 2) * 0.008, 0.04 + i * 0.03);
    mesh(g, geo.cyl(0.065, 0.07, 0.008, 16), mat(0x9b4f12, { roughness: 0.15 }), 0, 0.147);
    mesh(g, geo.box(0.035, 0.022, 0.035), mat(0xfff1b8), 0, 0.162);
  },
  // 时蔬手擀面：模型里的肉和虾已去掉，另摆青菜、胡萝卜片和蘑菇
  noodle(g) {
    if (!models) {
      bowl(g, 0x2f4f7f); disc(g, 0.145, 0.078, 0xc7a35c);
      for (let i = 0; i < 7; i++) mesh(g, geo.torus(0.03 + i * 0.015, 0.008), mat(0xf3dca0), (i % 3 - 1) * 0.02, 0.085 + (i % 2) * 0.008).rotation.x = Math.PI / 2;
      return;
    }
    g.scale.setScalar(0.88);
    fromModel(g, 'noodle');
    for (let i = 0; i < 4; i++) leaf(g, 0.05 + i * 0.012, 0.142, 0.035 + i * 0.018, -0.5 - i * 0.45, 0.085, [0x3f8f35, 0x57a844][i % 2], 0.22);
    for (let i = 0; i < 4; i++) { const c = mesh(g, geo.cyl(0.021, 0.021, 0.005, 14), mat(0xef7d2a, { roughness: 0.45 }), -0.03 - i * 0.017, 0.14 + i * 0.002, 0.085 - i * 0.02); c.rotation.set(0.25, 0, 0.18); }
    for (let i = 0; i < 3; i++) mushroom(g, 0.085 - i * 0.012, 0.145, -0.035 - i * 0.026, 0.8 + i * 0.4, 1.25, 1.05);
  },
  grilledFish(g) {
    plate(g, 0x3a3f48, 1.12);
    if (models) {
      const f = fromModel(g, 'grilledFish');
      f.position.set(0, 0.02, 0.01);
      f.rotation.y = 0.18;
      f.scale.set(0.98, 1.05, 1.5);
      for (let i = 0; i < 3; i++) lemon(g, 0.03 + i * 0.035, 0.032 + i * 0.004, 0.09 - i * 0.006, i);
      for (let i = 0; i < 5; i++) leaf(g, -0.06, 0.03 + i * 0.003, 0.095, i * 0.62 - 1.1, 0.075, [0x3f8f35, 0x6cb84a, 0x2f7030][i % 3], 0.25);
      herbs(g, 16, 0.06, 0.066);
      return;
    }
    simpleFish(g, 0.06, 0xb86f2a);
    for (let i = 0; i < 3; i++) lemon(g, 0.03 + i * 0.035, 0.04, 0.09, i);
  },
  // 热腾腾鱼汤：砂锅、奶白汤，鱼段、豆腐、蘑菇和葱花
  fishSoup(g) {
    const clay = mat(0x8a4a32, { roughness: 0.65, side: 2 });
    mesh(g, lathe('pot', [[0, 0], [0.1, 0], [0.135, 0.02], [0.168, 0.06], [0.178, 0.105], [0.19, 0.118], [0.19, 0.126], [0.172, 0.126], [0.162, 0.1], [0.15, 0.06], [0, 0.03]]), clay);
    for (const s of [-1, 1]) mesh(g, geo.torus(0.032, 0.012), clay, s * 0.196, 0.096).rotation.x = Math.PI / 2;
    disc(g, 0.165, 0.102, 0xf1e6cc, { roughness: 0.18 });
    // 鱼段：皮在两侧，断面是白肉
    const skin = mat(0x8fa3ad, { roughness: 0.3 }), flesh = mat(0xfaf0e2, { roughness: 0.6 });
    for (const [x, z, a, k] of [[-0.065, 0.015, 0.35, 1], [0.0, -0.01, 0.12, 0.92], [0.06, 0.012, -0.25, 0.8]]) {
      const m = group(g, x, 0.108, z);
      m.rotation.set(0, a, 0.12);
      mesh(m, geo.sphere(1, 16, 10), skin).scale.set(0.027, 0.027 * k, 0.055 * k);
      for (const s of [-1, 1]) { mesh(m, geo.cyl(1, 1, 0.004, 16), flesh, s * 0.02, 0, 0).scale.set(1, 1, 1); const c = m.children.at(-1); c.rotation.z = Math.PI / 2; c.scale.set(0.02 * k, 1, 0.042 * k); }
    }
    const q = rng(15);
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5, c = box(g, 0.032, 0.026, 0.032, mat(0xfffaf0, { roughness: 0.5 }), Math.cos(a) * 0.115, 0.106, Math.sin(a) * 0.105); c.rotation.set((q() - 0.5) * 0.4, q() * 3, (q() - 0.5) * 0.4); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05; mushroom(g, Math.cos(a) * 0.105, 0.11, Math.sin(a) * 0.1, a * 2, 1.4, 0.95); }
    scatter(20, 0.14, (x, z, i) => { mesh(g, geo.torus(0.007, 0.0026), mat(i % 2 ? 0x7fc25a : 0x3f9a3c), x, 0.108, z).rotation.x = 1.5; });
  },
};

/** 马克杯：热饮。 */
function mug(g, color, drink) {
  mesh(g, lathe('mug', [[0, 0], [0.046, 0], [0.05, 0.004], [0.051, 0.12], [0.0495, 0.124], [0.047, 0.12], [0.046, 0.01], [0, 0.008]], 28), ceramic(color));
  mesh(g, cached('handle', () => new THREE.TorusGeometry(0.03, 0.0065, 8, 18, Math.PI)), ceramic(color), 0.05, 0.062).rotation.z = -Math.PI / 2;
  mesh(g, geo.cyl(0.0465, 0.0465, 0.004, 28), mat(drink, { roughness: 0.3 }), 0, 0.107);
}
const tumbler = () => mat(0xe8f6ff, { transparent: true, opacity: 0.24, roughness: 0.04, side: 2, depthWrite: false });
/** 玻璃杯：冷饮和果茶，杯口有亮边，里面有冰块。 */
function glassCup(g, drink, ice) {
  mesh(g, geo.cyl(0.0505, 0.0415, 0.128, 28), mat(drink, { transparent: true, opacity: 0.86, roughness: 0.12, emissive: drink, emissiveIntensity: 0.3 }), 0, 0.075);
  mesh(g, lathe('tumbler', [[0, 0.002], [0.043, 0.002], [0.045, 0.008], [0.0565, 0.168], [0.055, 0.17], [0.0535, 0.168], [0.0425, 0.012], [0, 0.01]], 28), tumbler()).renderOrder = 1;
  mesh(g, geo.torus(0.055, 0.0014), mat(0xffffff, { roughness: 0.1 }), 0, 0.169).rotation.x = Math.PI / 2;
  const q = rng(8);
  if (ice) for (let i = 0; i < 4; i++) box(g, 0.025, 0.025, 0.025, mat(0xf2fbff, { roughness: 0.1 }), Math.cos(i * 1.6) * 0.022, 0.134 + (i % 2) * 0.009, Math.sin(i * 1.6) * 0.022).rotation.set(q(), q() * 3, q());
}
const straw = (g, color) => {
  const s = mesh(g, geo.cyl(0.0045, 0.0045, 0.2, 8), mat(color), 0.024, 0.125, -0.01);
  s.rotation.z = -0.2;
  mesh(g, geo.cyl(0.0045, 0.0045, 0.055, 8), mat(color), 0.066, 0.232, -0.01).rotation.z = -1.1;
};
const POURS = {
  cocoa(g, color) {
    mug(g, 0xb5473c, color);
    for (const [x, z, a] of [[0.012, 0.012, 0], [-0.018, 0.004, 0.7], [0.004, -0.02, 1.4]]) { const m = mesh(g, geo.cyl(0.0115, 0.0115, 0.016, 12), mat(0xfff8f0, { roughness: 0.9 }), x, 0.115, z); m.rotation.set(0.3 * a, a, 0.25); }
  },
  milk(g, color) { mug(g, 0x6f93b0, color); disc(g, 0.036, 0.109, 0xfffdf8, { roughness: 0.8 }); },
  orange(g, color) {
    glassCup(g, color, true); straw(g, 0xf4f4f4);
    const w = group(g, -0.054, 0.168, 0); w.rotation.set(Math.PI / 2, 0, 0.3);
    mesh(w, geo.cyl(0.028, 0.028, 0.005, 20), mat(0xff8a1a)); mesh(w, geo.cyl(0.0245, 0.0245, 0.006, 20), mat(0xffc255));
    for (let i = 0; i < 4; i++) box(w, 0.046, 0.0065, 0.0014, mat(0xffe2a0), 0, 0, 0).rotation.y = (i * Math.PI) / 4;
  },
  berry(g, color) {
    glassCup(g, color, false);
    for (let i = 0; i < 6; i++) mesh(g, geo.sphere(0.0095, 10, 8), mat([0x7a1030, 0xc02048, 0x3a2a6a][i % 3], { roughness: 0.25 }), Math.cos(i * 1.1) * 0.026, 0.142, Math.sin(i * 1.1) * 0.026);
    for (const a of [0.4, 2.2]) leaf(g, 0, 0.147, 0, a, 0.036, 0x4f9a4a, 0.35);
  },
  soda(g, color) {
    glassCup(g, color, true); straw(g, 0x4fb896);
    for (const a of [0.6, 1.9, 3.4]) leaf(g, -0.012, 0.156, 0.006, a, 0.038, 0x3f9a58, 0.55);
  },
};

export function makeServing(item) {
  const g = group(null);
  if (item.kind === 'food') LOOKS[item.id](g);
  else if (item.kind === 'drink') POURS[item.id](g, DRINKS.find((x) => x.id === item.id).color);
  else if (item.kind === 'book') {
    mesh(g, geo.box(0.2, 0.04, 0.27), mat({ tale: 0x9b3d54, log: 0x2f5d7c, cook: 0x8a6a2f, stars: 0x3b2f6b }[item.id]), 0, 0.03);
    mesh(g, geo.box(0.19, 0.03, 0.26), mat(0xf4ecd8), 0.012, 0.03);
  } else if (item.id === 'feather') {
    mesh(g, geo.cyl(0.008, 0.008, 0.5, 6), mat(0xc8a06a), 0, 0.05).rotation.x = Math.PI / 2.4;
    mesh(g, geo.cone(0.05, 0.18, 6), glow(0x66d6c0, 0.25), 0, 0.16, 0.27).rotation.x = 1.3;
  } else if (item.id === 'treat') mesh(g, geo.box(0.045, 0.02, 0.19), mat(0xf08a4a), 0, 0.02);
  else if (item.id === 'ball') mesh(g, geo.sphere(0.07), mat(0xe8486a), 0, 0.07);
  else { bowl(g, 0x4a7dc0); scatter(40, 0.13, (x, z, i) => mesh(g, geo.sphere(0.013, 6, 5), mat([0x8a5a2c, 0x9c6a38][i % 2]), x, 0.08 + (i % 3) * 0.006, z)); }
  return merge(g);
}

/** 四道菜换成模型。返回 [样品, 换上去]，样品只为提前编译和传贴图。 */
export function dressFood(pick) {
  const samples = group(null);
  for (const name of ['salad', 'pancake', 'noodle', 'grilledFish']) { const { geometry, material } = pick(name); mesh(samples, geometry, material); }
  return [samples, () => { models = pick; menu.version++; }];
}
/** 饮料用到的透明材质，进入前就要编译好。 */
export function foodSamples() {
  const g = group(null);
  for (const { id } of DRINKS) g.add(makeServing({ kind: 'drink', id }));
  g.add(makeServing({ kind: 'food', id: 'risotto' }), makeServing({ kind: 'food', id: 'fishSoup' }));
  return g;
}
