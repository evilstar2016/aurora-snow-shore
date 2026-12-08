import * as THREE from 'three';
import { LIGHTS, FLOOR, WALL_H, ATTIC_Y, SUITE, BAY } from '../core/layout.js';
import { inHouse, inStructure } from '../core/collision.js';
import { cameraPose } from '../core/camera.js';
import { coastZ } from '../core/terrain.js';
import { damp, dist3d } from '../core/math.js';
import { createEnvironment } from './environment.js';
import { createHouse } from './house.js';
import { createGlass, createSubmarine } from './glass.js';
import { createCharacter } from './character.js';
import { createOceanView, createCatView } from './animals.js';
import { createWhaleInterior, createFantasy } from './whale.js';

export const MAX_POINT_LIGHTS = 7;

export function createView(canvas, game) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1424);
  scene.fog = new THREE.FogExp2(0x0e1a2e, 0.0085);
  const camera = new THREE.PerspectiveCamera(64, 1, 0.08, 900);
  const hemi = new THREE.HemisphereLight(0xa8c4f0, 0x2a2c40, 1.15);
  const moon = new THREE.DirectionalLight(0xbcd0ff, 0.75);
  moon.position.set(-40, 60, -20);
  scene.add(hemi, moon);

  // 动态光源池：只有固定数量的真实点光源
  const pool = Array.from({ length: MAX_POINT_LIGHTS }, () => {
    const l = new THREE.PointLight(0xffffff, 0, 10, 1.5);
    scene.add(l);
    return l;
  });

  const env = createEnvironment(scene);
  const house = createHouse(scene);
  const glass = createGlass(scene);
  const sub = createSubmarine(scene);
  const girl = createCharacter(scene);
  const ocean = createOceanView(scene, game.ocean);
  const cat = createCatView(scene);
  const whale = createWhaleInterior();
  const fantasy = createFantasy();

  const mirrorRender = house.mirror.onBeforeRender;
  house.mirror.onBeforeRender = (...args) => {
    const hidden = !girl.head.visible;
    if (hidden) girl.setFirstPerson(false);
    mirrorRender.apply(house.mirror, args);
    if (hidden) girl.setFirstPerson(true);
  };

  let width = 0, height = 0;
  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    if (w === width && h === height) return;
    width = w; height = h;
    renderer.setSize(w, h, false);
    for (const c of [camera, whale.camera, fantasy.camera]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  }
  window.addEventListener('resize', resize);
  resize();

  const smoothPos = new THREE.Vector3(), smoothLook = new THREE.Vector3();
  let snap = true;

  let framing = '';
  function placeCamera(cam, dt) {
    // 视角、面板、姿势切换时直接落位，避免插值穿过角色
    const key = `${game.space}|${game.cam.view}|${game.panel?.type}|${game.pose?.kind}|${game.sub.view}`;
    if (key !== framing) { framing = key; snap = true; }
    const solids = game.space === 'world' ? game.solids() : [];
    const pose = cameraPose(game, solids);
    const p = game.player;
    if (game.space === 'world' && !game.pose?.kind?.startsWith('drive')) {
      // 室内镜头不穿天花板
      if (inHouse(p.x, p.y, p.z)) pose.pos.y = Math.min(pose.pos.y, p.y > FLOOR + 2.5 ? ATTIC_Y + 1.75 : FLOOR + WALL_H - 0.15);
      else if (inStructure(p.x, p.y + 0.2, p.z)) pose.pos.y = Math.min(pose.pos.y, p.y + 2.7);
      else if (p.mode === 'walk') pose.pos.y = Math.max(pose.pos.y, 0.35);
    }
    const first = game.cam.view === 'first' || game.space === 'whale' || game.panel?.type === 'makeup';
    const k = snap || first || dist3d(smoothPos, pose.pos) > 12 ? 1 : 1 - Math.exp(-14 * dt);
    smoothPos.lerp(new THREE.Vector3().copy(pose.pos), k);
    smoothLook.lerp(new THREE.Vector3().copy(pose.look), k);
    snap = false;
    cam.position.copy(smoothPos);
    cam.lookAt(smoothLook);
    // 化妆时给面部特写
    const fov = game.panel?.type === 'makeup' ? 36 : cam === whale.camera ? 72 : 64;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  function assignLights(t) {
    const p = game.player;
    const on = LIGHTS.filter((l) => game.lights[l.id]).map((l) => ({ l, d: Math.hypot(l.x - p.x, l.y - p.y, l.z - p.z) }));
    on.sort((a, b) => a.d - b.d);
    pool.forEach((light, i) => {
      const e = on[i];
      if (!e) { light.intensity = 0; return; }
      const { l } = e;
      light.position.set(l.x, l.y, l.z);
      light.color.set(l.color);
      light.distance = l.range;
      const flicker = l.flicker ? 0.82 + 0.12 * Math.sin(t * 11) + 0.08 * Math.sin(t * 27 + 1) + 0.06 * Math.sin(t * 5.3) : 1;
      light.intensity = l.power * flicker;
    });
  }

  const water = new THREE.Color(0x0a3a52), deep = new THREE.Color(0x041824), air = new THREE.Color(0x0e1a2e);
  let underwater = false, dry = false, indoor = 0;

  return {
    renderer, scene, camera, env, girl, ocean, whale,
    snapCamera() { snap = true; },
    get underwater() { return underwater; },
    activeCamera: () => (game.space === 'whale' ? whale.camera : game.space === 'fantasy' ? fantasy.camera : camera),
    update(t, dt) {
      resize();
      girl.update(t, dt, game);
      girl.setFirstPerson(game.space === 'whale' || (game.cam.view === 'first' && game.pose?.kind !== 'drive' && game.panel?.type !== 'makeup' && game.panel?.type !== 'wardrobe'));
      if (game.space === 'whale') {
        whale.update(t);
        placeCamera(whale.camera, dt);
        underwater = true;
        renderer.render(whale.scene, whale.camera);
        return;
      }
      if (game.space === 'fantasy') {
        fantasy.update(t, dt);
        underwater = true;
        renderer.render(fantasy.scene, fantasy.camera);
        return;
      }
      placeCamera(camera, dt);
      const c = camera.position;
      dry = inStructure(c.x, c.y, c.z) || (c.x > SUITE.x0 && c.x < SUITE.x1 && c.z > SUITE.z0 && c.z < SUITE.z1 && c.y > BAY.y && c.y < SUITE.y + SUITE.h);
      const inCabin = inHouse(c.x, c.y, c.z);
      const submerged = c.y < 0 && c.z > coastZ(c.x) - 1;
      underwater = submerged && !dry;
      indoor = damp(indoor, inCabin ? 1 : 0, 6, dt);
      if (submerged) {
        const k = Math.min(1, -c.y / 25);
        scene.fog.color.copy(water).lerp(deep, k);
        scene.fog.density = dry ? 0.012 : game.pose?.kind === 'drive' && game.sub.light ? 0.02 : 0.032;
        scene.background.copy(scene.fog.color);
        hemi.intensity = 1.5 - k * 0.5;
        moon.intensity = 0.55;
      } else {
        scene.fog.color.copy(air);
        scene.fog.density = 0.0085 * (1 - indoor);
        scene.background.set(0x0b1424);
        hemi.intensity = 1.15 - indoor * 0.65;
        moon.intensity = 0.75 * (1 - indoor);
      }
      // 在地下通道里隐藏会穿插进来的地表
      env.land.visible = !(dry && c.z < coastZ(c.x) && c.y < FLOOR - 0.2);
      env.update(dt, t, camera, { indoors: inCabin || dry, underwater: submerged });
      house.root.visible = !submerged || dry;
      house.update(t, game, camera);
      glass.update(t, game, camera);
      sub.update(t, dt, game);
      cat.update(t, dt, game.cat);
      cat.g.visible = c.y > 0;
      ocean.update(t, dt, camera);
      assignLights(t);
      renderer.render(scene, camera);
    },
  };
}
