import * as THREE from 'three';
import { LIGHTS, FLOOR, WALL_H, ATTIC_Y, SUITE, BAY } from '../core/layout.js';
import { inHouse, inStructure } from '../core/collision.js';
import { cameraPose } from '../core/camera.js';
import { coastZ } from '../core/terrain.js';
import { damp, dist3d } from '../core/math.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { createEnvironment, MOON_DIR } from './environment.js';
import { createEffects } from './effects.js';
import { createHouse } from './house.js';
import { createGlass, createSubmarine } from './glass.js';
import { createCharacter } from './character.js';
import { createOceanView } from './animals.js';
import { createCatRig } from './creatures.js';
import { createWhaleInterior, createFantasy } from './whale.js';

export const MAX_POINT_LIGHTS = 7;
const SHADOW = 24; // 月光投影覆盖半径（米）

export function createView(canvas, game, hero, creatures) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.info.autoReset = false; // 一帧有多遍绘制，统计整帧

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1424);
  scene.fog = new THREE.FogExp2(0x0e1a2e, 0.0085);
  const camera = new THREE.PerspectiveCamera(64, 1, 0.08, 900);
  const hemi = new THREE.HemisphereLight(0x8fb0e8, 0x343a52, 0.95);
  const moon = new THREE.DirectionalLight(0xc4d6ff, 1.7);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.07;
  moon.shadow.radius = 2.5;
  Object.assign(moon.shadow.camera, { left: -SHADOW, right: SHADOW, top: SHADOW, bottom: -SHADOW, near: 1, far: 130 });
  scene.add(hemi, moon, moon.target);
  /** 投影跟随角色，并对齐到阴影贴图的整像素，避免走动时边缘闪动。 */
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), MOON_DIR).normalize(), up = new THREE.Vector3().crossVectors(MOON_DIR, right);
  const center = new THREE.Vector3();
  const placeMoon = (p) => {
    const px = (SHADOW * 2) / moon.shadow.mapSize.x;
    center.set(p.x, p.y, p.z);
    const a = Math.round(center.dot(right) / px) * px, b = Math.round(center.dot(up) / px) * px, c = center.dot(MOON_DIR);
    moon.target.position.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(MOON_DIR, c);
    moon.position.copy(moon.target.position).addScaledVector(MOON_DIR, 60);
  };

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
  const girl = createCharacter(scene, hero);
  const ocean = createOceanView(scene, game.ocean, creatures.sea);
  const cat = createCatRig(scene, creatures.cat);
  const fx = createEffects(scene, game);
  const whale = createWhaleInterior();
  const fantasy = createFantasy();

  const mirrorRender = house.mirror.onBeforeRender;
  house.mirror.onBeforeRender = (...args) => girl.withHead(() => mirrorRender.apply(house.mirror, args));
  // 木屋与栈台中够大的部件参与投影，小摆件不参与以节省开销
  for (const part of [house.root, env.root]) part.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.transparent || !o.material.isMeshStandardMaterial) return;
    o.geometry.computeBoundingSphere();
    const size = o.geometry.boundingSphere.radius * Math.max(...o.scale.toArray());
    if (size > 0.45 && size < 30) o.castShadow = true;
    if (size < 30) o.receiveShadow = true;
  });

  // 泛光：只有灯、火、极光、冰晶这类真正亮的东西会发光
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.38, 0.6, 0.82);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // 画质自适应：持续低于 40 帧时先关泛光，再降分辨率
  let quality = 2, slow = 0;
  const watchSpeed = (dt) => {
    if (dt >= 0.1 || document.hidden) return;
    slow = Math.max(0, slow + (dt > 1 / 40 ? dt : -dt * 2));
    if (slow < 3 || quality === 0) return;
    slow = 0;
    quality -= 1;
    if (quality === 0) { renderer.setPixelRatio(1); width = 0; }
  };

  let width = 0, height = 0;
  function resize() {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    if (w === width && h === height) return;
    width = w; height = h;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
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

  const water = new THREE.Color(0x0a3a52), deep = new THREE.Color(0x041824), air = new THREE.Color().setRGB(0.012, 0.028, 0.062);
  const cold = new THREE.Color(0x7fd8c8), warm = new THREE.Color(0xffb070), sea = new THREE.Color(0x58b8d8);
  let festival = 0;
  let underwater = false, dry = false, indoor = 0;

  return {
    renderer, scene, camera, env, girl, ocean, whale, fx,
    get quality() { return quality; },
    snapCamera() { snap = true; },
    get underwater() { return underwater; },
    activeCamera: () => (game.space === 'whale' ? whale.camera : game.space === 'fantasy' ? fantasy.camera : camera),
    update(t, dt) {
      watchSpeed(dt);
      renderer.info.reset();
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
        moon.intensity = 0.8;
      } else {
        scene.fog.color.copy(air);
        scene.fog.density = 0.0085 * (1 - indoor);
        scene.background.copy(air);
        hemi.intensity = 0.95 - indoor * 0.42;
        moon.intensity = 1.7 * (1 - indoor);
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
      fx.update(t, dt, camera, girl);
      festival = damp(festival, game.festival > 0 ? 1 : 0, 0.8, dt);
      env.setFestival(festival);
      assignLights(t);
      const wet = submerged && !dry, room = inCabin || dry;
      girl.setLighting(wet ? sea : room ? warm : cold, wet ? 0.2 : room ? 0.08 : 0.14 + festival * 0.12, room ? 0.08 : 0.32);
      placeMoon(game.player);
      renderer.shadowMap.needsUpdate = moon.intensity > 0.02;
      if (quality === 2) composer.render(); else renderer.render(scene, camera);
    },
  };
}
