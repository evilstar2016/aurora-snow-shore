import { geo, mat, mesh, group, glow } from './kit.js';
import { DRINKS } from '../core/data.js';
import { merge } from './batch.js';

const scatter = (g, n, r, fn) => {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = r * Math.sqrt((i + 0.5) / n);
    fn(Math.cos(a) * d, Math.sin(a) * d, i);
  }
};
const plate = (g, color = 0xf4f1ea) => {
  mesh(g, geo.cyl(0.2, 0.15, 0.025, 20), mat(color, { roughness: 0.3 }), 0, 0.012);
};
const bowl = (g, color, fill) => {
  mesh(g, geo.cyl(0.16, 0.09, 0.09, 20, true), mat(color, { roughness: 0.3, side: 2 }), 0, 0.05);
  mesh(g, geo.cyl(0.145, 0.145, 0.01, 20), mat(fill, { roughness: 0.35 }), 0, 0.078);
};
const fish = (g, y, color) => {
  const body = mesh(g, geo.sphere(0.1), mat(color, { roughness: 0.5 }), 0, y);
  body.scale.set(1.5, 0.35, 0.6);
  const tail = mesh(g, geo.cone(0.055, 0.09, 4), mat(color), -0.18, y);
  tail.rotation.z = -Math.PI / 2;
  mesh(g, geo.sphere(0.012), mat(0x151515), 0.11, y + 0.03, 0.025);
};

const LOOKS = {
  salad(g) {
    bowl(g, 0x9c6b43, 0x3f7a34);
    scatter(g, 16, 0.12, (x, z, i) => mesh(g, geo.sphere(i % 3 ? 0.032 : 0.022, 7, 6), mat([0x58a83e, 0x8fce4a, 0xe0432f, 0xf0a030][i % 4]), x, 0.095 + (i % 2) * 0.012, z).scale.set(1, 0.6, 1));
  },
  risotto(g) {
    plate(g);
    const mound = mesh(g, geo.sphere(0.12), mat(0xe8d9a8), 0, 0.02);
    mound.scale.set(1, 0.45, 1);
    scatter(g, 7, 0.09, (x, z) => { mesh(g, geo.sphere(0.028, 8, 6), mat(0x8a5a38), x, 0.075, z).scale.set(1, 0.6, 1); });
  },
  soup(g) {
    bowl(g, 0xdfe7ee, 0xd9c19a);
    scatter(g, 4, 0.08, (x, z) => mesh(g, geo.sphere(0.025, 8, 6), mat(0x7b5236), x, 0.082, z).scale.set(1, 0.4, 1));
  },
  friedRice(g) {
    plate(g, 0xdbe9f2);
    scatter(g, 60, 0.13, (x, z, i) => mesh(g, geo.sphere(0.018, 6, 4), mat([0xf2c84b, 0xf6e2a0, 0xf2c84b, 0x4f9a3c, 0xd9562c][i % 5]), x, 0.035 + (i % 4) * 0.01, z));
  },
  pancake(g) {
    plate(g, 0xf6dfe4);
    for (let i = 0; i < 4; i++) mesh(g, geo.cyl(0.11 - i * 0.006, 0.11 - i * 0.006, 0.028, 20), mat(0xd99a48), (i % 2) * 0.008, 0.04 + i * 0.03);
    mesh(g, geo.cyl(0.065, 0.07, 0.008, 16), mat(0x9b4f12, { roughness: 0.15 }), 0, 0.147);
    mesh(g, geo.box(0.035, 0.022, 0.035), mat(0xfff1b8), 0, 0.162);
  },
  noodle(g) {
    bowl(g, 0x2f4f7f, 0xc7a35c);
    for (let i = 0; i < 7; i++) { const t = mesh(g, geo.torus(0.03 + i * 0.015, 0.008), mat(0xf3dca0), (i % 3 - 1) * 0.02, 0.085 + (i % 2) * 0.008); t.rotation.x = Math.PI / 2; }
    scatter(g, 5, 0.09, (x, z) => mesh(g, geo.box(0.035, 0.01, 0.018), mat(0x4f9a3c), x, 0.1, z));
  },
  grilledFish(g) {
    plate(g, 0x3a3f48);
    fish(g, 0.06, 0xb86f2a);
    scatter(g, 3, 0.05, (x, z, i) => mesh(g, geo.cyl(0.03, 0.03, 0.008, 12), mat(0xf5dd3a), x + 0.02, 0.1, z));
    mesh(g, geo.sphere(0.035), mat(0x4f9a3c), 0.08, 0.04, 0.12).scale.set(1, 0.5, 1);
  },
  fishSoup(g) {
    mesh(g, geo.cyl(0.18, 0.13, 0.12, 16, true), mat(0x8c3b2a, { roughness: 0.6, side: 2 }), 0, 0.065);
    mesh(g, geo.cyl(0.165, 0.165, 0.01, 18), mat(0xf0e6cf), 0, 0.105);
    fish(g, 0.115, 0x9fb6c6);
    for (const s of [-1, 1]) { const h = mesh(g, geo.torus(0.035, 0.012), mat(0x8c3b2a), s * 0.19, 0.09); h.rotation.x = Math.PI / 2; }
  },
};

export function makeServing(item) {
  const g = group(null);
  if (item.kind === 'food') LOOKS[item.id](g);
  else if (item.kind === 'drink') {
    const d = DRINKS.find((x) => x.id === item.id);
    mesh(g, geo.cyl(0.055, 0.045, 0.15, 16), mat(d.color, { roughness: 0.2 }), 0, 0.075);
    mesh(g, geo.cyl(0.062, 0.05, 0.19, 16, true), mat(0xffffff, { transparent: true, opacity: 0.25, roughness: 0.05, side: 2 }), 0, 0.095);
    if (item.id === 'cocoa') mesh(g, geo.sphere(0.03), mat(0xfff6ee), 0, 0.15).scale.set(1.4, 0.7, 1.4);
    if (item.id === 'soda' || item.id === 'orange') mesh(g, geo.cyl(0.006, 0.006, 0.24, 6), mat(0xe8486a), 0.02, 0.15).rotation.z = -0.25;
  } else if (item.kind === 'book') {
    mesh(g, geo.box(0.2, 0.04, 0.27), mat({ tale: 0x9b3d54, log: 0x2f5d7c, cook: 0x8a6a2f, stars: 0x3b2f6b }[item.id]), 0, 0.03);
    mesh(g, geo.box(0.19, 0.03, 0.26), mat(0xf4ecd8), 0.012, 0.03);
  } else if (item.id === 'feather') {
    mesh(g, geo.cyl(0.008, 0.008, 0.5, 6), mat(0xc8a06a), 0, 0.05).rotation.x = Math.PI / 2.4;
    mesh(g, geo.cone(0.05, 0.18, 6), glow(0x66d6c0, 0.25), 0, 0.16, 0.27).rotation.x = 1.3;
  } else if (item.id === 'treat') mesh(g, geo.box(0.045, 0.02, 0.19), mat(0xf08a4a), 0, 0.02);
  else if (item.id === 'ball') mesh(g, geo.sphere(0.07), mat(0xe8486a), 0, 0.07);
  else { bowl(g, 0x4a7dc0, 0x8a5a2c); }
  return merge(g);
}
