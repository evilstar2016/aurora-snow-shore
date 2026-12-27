import * as THREE from 'three';
import { LIGHTS, FLOOR, WALL_H, ATTIC_Y, SUITE, BAY } from '../core/layout.js';
import { inHouse, inStructure } from '../core/collision.js';
import { cameraPose } from '../core/camera.js';
import { coastZ } from '../core/terrain.js';
import { damp, dist3d } from '../core/math.js';
import './lighting.js';
import { createPost } from './post.js';
import { createWarmer, breathe } from './warm.js';
import { createEnvironment, MOON_DIR } from './environment.js';
import { createEffects } from './effects.js';
import { createHouse } from './house.js';
import { createGlass, createSubmarine } from './glass.js';
import { createCharacter } from './character.js';
import { createOceanView } from './animals.js';
import { catalog } from './models.js';
import { dressFood, foodSamples } from './food.js';
import { createCatRig } from './creatures.js';
import { createWhaleInterior, createFantasy } from './whale.js';

export const MAX_POINT_LIGHTS = 7;
const SHADOW = 24; // 月光投影覆盖半径（米）

/**
 * 分段搭建，段间让出主线程。各个 Load 是模型的载入承诺：等主角的同时先搭好并编译其余场景，其他模型到了再接进来。
 * meanwhile 在着色器提交之后调用，适合放会占住主线程的其他准备工作：这时显卡进程正忙着编译，主线程本来就闲着。
 */
export async function createView(canvas, game, { heroLoad, creatureLoad, homeLoad, propsLoad, meanwhile }) {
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

  await breathe();
  const env = createEnvironment(scene);
  await breathe();
  const house = createHouse(scene);
  await breathe();
  const glass = createGlass(scene);
  const sub = createSubmarine(scene);
  await breathe();
  const ocean = createOceanView(scene, game.ocean);
  const fx = createEffects(scene, game);
  await breathe();
  const whale = createWhaleInterior();
  await breathe();
  const fantasy = createFantasy();
  let cat = null; // 动物模型可能在进入之后才到，见 addCreatures

  const post = createPost(renderer);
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
    post.setSize(renderer.domElement.width, renderer.domElement.height);
    for (const c of [camera, whale.camera, fantasy.camera]) { c.aspect = w / h; c.updateProjectionMatrix(); }
  }
  window.addEventListener('resize', resize);
  resize();

  // 预热：趁主角模型还在下载，先编译其余场景
  const warmer = createWarmer(renderer);
  await breathe();
  await warmer.programs([scene, foodSamples()], camera, scene, post.target);
  glass.setFrosted(true); // 从海里看时的磨砂玻璃是另一个程序
  await warmer.programs([glass.root], camera, scene, post.target);
  glass.setFrosted(false);
  for (const s of [whale, fantasy]) await warmer.programs([s.scene], s.camera, s.scene);
  for (const [quad, target] of post.proxies) await warmer.programs([quad], camera, quad, target);
  meanwhile();
  // 陆续到的模型排队接入，一次只处理一批；某一批失败不影响其他批
  const batches = [];
  let queue = Promise.resolve();
  for (const [load, add] of [[creatureLoad, addCreatures], [homeLoad, addHome], [propsLoad, addProps]]) {
    const batch = { arrived: false, done: load.then((models) => { batch.arrived = true; return (queue = queue.catch(() => {}).then(() => add(models))); }) };
    batches.push(batch);
  }
  const populated = Promise.all(batches.map((b) => b.done));

  const girl = createCharacter(scene, await heroLoad);
  const mirrorRender = house.mirror.onBeforeRender;
  house.mirror.onBeforeRender = (...args) => girl.withHead(() => mirrorRender.apply(house.mirror, args));
  await breathe();
  await warmer.programs([girl.root], camera, scene, post.target);
  warmer.shadows([scene], camera, scene, post.target);
  await warmer.textures([scene, whale.scene, fantasy.scene]);
  await warmer.ready();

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

  /** 动物先在场景外搭好、编译好，再放进来，不卡画面。 */
  async function addCreatures({ sea: seaModel, cat: catModel }) {
    const holder = new THREE.Group();
    const swarms = [];
    for (const kind of ocean.kinds) { swarms.push(ocean.createSwarm(holder, seaModel, kind)); await warmer.pause(); }
    const rig = createCatRig(holder, catModel);
    await warmer.pause();
    await warmer.programs([holder], camera, scene, post.target);
    warmer.shadows([holder], camera, scene, post.target);
    await warmer.textures([holder]);
    await warmer.ready();
    scene.add(holder);
    ocean.populate(swarms);
    cat = rig;
  }

  /** 换装：parts 是一组 [新物件, 换上去]。先在场景外编译、传贴图，全部就绪再同时换。 */
  async function adopt(parts, view = { scene, camera, target: post.target }) {
    const roots = parts.map(([next]) => next);
    await warmer.programs(roots, view.camera, view.scene, view.target);
    if (view.scene === scene) warmer.shadows(roots, view.camera, view.scene, view.target);
    await warmer.textures(roots);
    await warmer.ready();
    for (const [, swap] of parts) await swap();
  }
  async function addHome(models) {
    const pick = catalog(models);
    await adopt([await house.furnish(pick, warmer.pause), glass.furnish(pick)]);
  }
  /** 海底、岸边、潜艇、餐食和鲸鱼心脏。 */
  async function addProps(models) {
    const pick = catalog(models), parts = [];
    for (const place of [ocean, env, sub]) { parts.push(place.dress(pick)); await warmer.pause(); }
    await adopt([...parts, dressFood(pick)]);
    await adopt([whale.dress(pick)], { scene: whale.scene, camera: whale.camera, target: null });
  }

  const water = new THREE.Color(0x0a3a52), deep = new THREE.Color(0x041824), air = new THREE.Color().setRGB(0.012, 0.028, 0.062);
  const cold = new THREE.Color(0x7fd8c8), warm = new THREE.Color(0xffb070), sea = new THREE.Color(0x58b8d8);
  let festival = 0;
  let underwater = false, dry = false, indoor = 0;

  return {
    renderer, scene, camera, env, girl, ocean, whale, fx,
    get quality() { return quality; },
    snapCamera() { snap = true; },
    /** 等显卡画完已提交的画面。 */
    drawn: () => warmer.drawn(),
    /** 全部模型都已接入。 */
    populated,
    /** 已经下载好的那些接入完毕；还没到的不等。 */
    settled: () => Promise.all(batches.filter((b) => b.arrived).map((b) => b.done)),
    goLive: warmer.goLive,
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
      house.update(t, dt, game, camera);
      glass.update(t, dt, game, camera);
      sub.update(t, dt, game);
      if (cat) {
        cat.update(t, dt, game.cat);
        cat.g.visible = c.y > 0;
      }
      ocean.update(t, dt, camera);
      fx.update(t, dt, camera, girl);
      festival = damp(festival, game.festival > 0 ? 1 : 0, 0.8, dt);
      env.setFestival(festival);
      assignLights(t);
      const wet = submerged && !dry, room = inCabin || dry;
      girl.setLighting(wet ? sea : room ? warm : cold, wet ? 0.2 : room ? 0.08 : 0.14 + festival * 0.12, room ? 0.08 : 0.32);
      placeMoon(game.player);
      renderer.shadowMap.needsUpdate = moon.intensity > 0.02;
      post.render(scene, camera, quality === 2);
    },
  };
}
