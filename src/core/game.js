// 游戏状态与规则，不依赖 DOM / Three.js：浏览器与单元测试跑同一份逻辑。
import {
  SPAWN, BOUNDS, SEATS, BAY, MOONPOOL, LADDER, SUB_DOCK, LIGHTS, sameRoomAsTv,
} from './layout.js';
import { terrainHeight, coastZ } from './terrain.js';
import {
  groundAt, inHouse, inStructure, solidsFor, moveWithCollision, blocked, ROOF_BOX, VESTIBULE_ROOF,
} from './collision.js';
import { createSurvival, stepSurvival, eatMeal, sharkHit } from './survival.js';
import { pickInteraction } from './interaction.js';
import { buildInteractables } from './interactables.js';
import { createOcean, stepOcean, whaleGap, FISH_KINDS } from './ocean.js';
import { createCat, stepCat } from './cat.js';
import { moveSub, subDocked } from './sub.js';
import * as W from './whale-space.js';
import { RECIPES, DRINKS, defaultOutfit } from './data.js';
import { createBowling, rollBall, stepBowling, LANE } from './games.js';
import { VIEWS, VIEW_NAMES } from './camera.js';
import { NAV_TARGETS } from './navigation.js';
import { createAdventure, stepAdventure, throwSnowball } from './adventure.js';
import { clamp, damp, dampAngle, wrapAngle, rng, dist3d } from './math.js';

export const SPEED = { walk: 2.7, run: 4.8, crouch: 1.3, swim: 3.4, sprint: 5.2, fly: 8, sub: 6, whale: 6 };
export const STRIDE = 0.78;
const JUMP_BUFFER = 0.14, COYOTE = 0.1; // 落地前一点按跳、刚离开边缘时按跳都算数
const SWIM_ENTER = -1.1;     // 脚底低于此且水深足够时开始游泳
const SURFACE = -1.15;       // 游泳时脚底最高位置

export function createGame({ seed = 1 } = {}) {
  const random = rng(seed);
  const game = {
    time: 0,
    space: 'world',
    player: { x: SPAWN.x, y: SPAWN.y, z: SPAWN.z, yaw: SPAWN.yaw, vy: 0, mode: 'walk', grounded: true, crouch: false, speed: 0, stride: 0, landing: false, flyY: 0 },
    cam: { view: 'auto', yaw: SPAWN.yaw, pitch: 0.06 },
    lookOffset: { yaw: 0, pitch: 0 },
    doors: { front: false, secret: false, glass: false, flap: false, hatch: false },
    lights: Object.fromEntries(LIGHTS.map((l) => [l.id, !l.sensor])),
    pose: null,
    panel: null,
    carry: null,
    ready: null,
    cooking: null,
    tables: { cabin: [], glass: [] },
    inventory: { fish: 0 },
    survival: createSurvival(),
    outfit: defaultOutfit(),
    sub: { ...SUB_DOCK, light: false, view: 'ext', speed: 0 },
    ocean: createOcean(seed + 10),
    cat: createCat(),
    bowling: createBowling(),
    tv: {
      cabin: { episode: 0, playing: true, volume: 0.6, time: 0 },
      glass: { episode: 0, playing: true, volume: 0.6, time: 0 },
    },
    navTarget: 'quest',
    prompt: null,
    events: [],
    cooldown: { whale: 0, fish: 0 },
    saved: null,
    fantasy: null,
    ...createAdventure(),
  };
  const interactables = buildInteractables();
  game.interactables = interactables;

  game.emit = (type, data = {}) => {
    game.events.push({ type, ...data });
    if (game.events.length > 200) game.events.shift();
  };
  game.message = (text) => game.emit('message', { text });
  game.solids = () => solidsFor(game.doors);

  // ---------- 动作 ----------
  game.toggleDoor = (key) => {
    const p = game.player;
    if (game.doors[key]) {
      game.doors[key] = false;
      if (blocked(solidsFor(game.doors), p.x, p.y, p.z)) { game.doors[key] = true; game.message('站在门口时关不上'); return; }
    } else game.doors[key] = true;
    game.emit(key === 'flap' ? 'flap' : 'door', { open: game.doors[key] });
  };
  game.openPanel = (type, data = {}) => {
    game.panel = { type, ...data };
    game.player.speed = 0;
    // 换装时角色背对衣柜、面向镜头
    if (type === 'wardrobe') { game.player.yaw = Math.PI; game.cam.yaw = 0; game.cam.pitch = -0.12; }
  };
  game.closePanel = () => { game.panel = null; };

  game.takeSeat = (id) => {
    const s = SEATS[id], p = game.player;
    game.pose = { kind: s.type, seat: id, t: 0, eating: 0 };
    p.x = s.x; p.y = s.y; p.z = s.z; p.yaw = s.yaw; p.vy = 0; p.speed = 0; p.crouch = false;
    game.cam.yaw = s.yaw;
    game.cam.pitch = s.type === 'lie' ? 0.35 : -0.1;
    if (s.type === 'bath') game.emit('water');
    if (s.table && game.tables[s.table].length) game.message('按 T 享用桌上的食物，X 起身');
  };
  game.leavePose = () => {
    const pose = game.pose;
    if (!pose) return;
    const p = game.player;
    if (pose.kind === 'drive') return game.leaveSub();
    if (pose.seat) {
      const s = SEATS[pose.seat];
      p.x = s.exit.x; p.z = s.exit.z;
      p.y = groundAt(p.x, p.z, s.y + 0.3);
    }
    game.pose = null;
    if (game.panel?.type === 'bookRead') game.panel = null;
  };
  game.startTimedPose = (kind, seconds) => { game.pose = { kind, t: 0, duration: seconds }; game.player.speed = 0; };
  game.washHands = () => { game.startTimedPose('wash', 2.5); game.emit('water'); };

  game.climb = (toY) => {
    const p = game.player;
    p.x = LADDER.x; p.z = LADDER.z; p.speed = 0;
    game.pose = { kind: 'climb', t: 0, duration: 2.4, fromY: p.y, toY };
    game.emit('ladder');
  };

  game.cook = (id) => {
    const r = RECIPES.find((x) => x.id === id);
    if (!r || game.cooking) return false;
    if (game.ready) { game.message('灶上还有一道菜，先端走'); return false; }
    if (r.needs.includes('fish')) {
      if (game.inventory.fish < 1) { game.message('没有鱼了，先去海边钓一条'); return false; }
      game.inventory.fish -= 1;
    }
    game.cooking = { id, t: 0, duration: 5 };
    game.panel = null;
    game.emit('sizzle');
    game.message(`开始做${r.name}…`);
    return true;
  };
  game.pourDrink = (id) => {
    if (game.carry) return false;
    game.carry = { kind: 'drink', id };
    game.panel = null;
    game.emit('pour');
    game.message(`倒好了${DRINKS.find((d) => d.id === id).name}`);
    return true;
  };
  game.takeBook = (id) => { game.carry = { kind: 'book', id, page: 0 }; game.panel = null; game.message('找个凳子或椅子坐下阅读'); };

  game.castLine = () => {
    const p = game.player;
    p.yaw = Math.atan2(0, 1); // 面向南面的大海
    p.speed = 0;
    game.cam.yaw = p.yaw;
    game.pose = { kind: 'fish', t: 0, state: 'wait', biteAt: 2.5 + random() * 3.5 };
    game.emit('cast');
  };
  function reel() {
    const f = game.pose;
    if (f.state !== 'bite') { game.message('还没咬钩，收竿太早了'); game.pose = null; return; }
    game.pose = null;
    game.emit('splash', { small: true });
    if (random() < 0.28) game.message('钓到一条有毒的河豚，已放回海里');
    else { game.inventory.fish += 1; game.stats.fish += 1; game.message(`钓到可食鱼！厨房库存：${game.inventory.fish}`); }
  }

  game.startBowling = () => {
    const p = game.player;
    p.x = -10.7; p.z = LANE.z; p.yaw = -Math.PI / 2; p.speed = 0;
    game.cam.yaw = p.yaw; game.cam.pitch = -0.3;
    game.pose = { kind: 'bowl', t: 0 };
    game.message('A/D 瞄准，T 掷球，X 退出');
  };

  game.subDocked = () => subDocked(game.sub);
  game.boardSub = () => {
    game.pose = { kind: 'drive', t: 0 };
    game.player.mode = 'sub';
    game.player.speed = 0;
    game.cam.yaw = game.sub.yaw; game.cam.pitch = -0.15;
    game.lookOffset = { yaw: 0, pitch: 0 };
    game.message('W/S 进退，A/D 转向，Q/E 下潜上浮，L 探照灯，V 换视角，靠泊后按 T 离艇');
    game.emit('hatch');
  };
  game.leaveSub = () => {
    if (!subDocked(game.sub)) { game.message('请先把潜艇开回泊位（跟着指南针）'); return; }
    Object.assign(game.sub, { x: SUB_DOCK.x, y: SUB_DOCK.y, z: SUB_DOCK.z, yaw: SUB_DOCK.yaw, light: false });
    const p = game.player;
    p.mode = 'walk'; p.x = MOONPOOL.x1 + 1.5; p.y = BAY.y; p.z = SUB_DOCK.z; p.yaw = -Math.PI / 2;
    game.cam.yaw = p.yaw;
    game.pose = null;
    game.emit('hatch');
  };

  game.enterWhale = () => {
    const p = game.player;
    game.saved = { cam: { ...game.cam } };
    game.space = 'whale';
    game.pose = null; game.panel = null; game.prompt = null;
    Object.assign(p, W.SPAWN, { mode: 'swim', vy: 0, speed: 0, crouch: false, yaw: Math.PI });
    game.cam.yaw = Math.PI; game.cam.pitch = -0.08;
    game.emit('space', { space: 'whale' });
    game.message('你来到了鲸鱼的肚子里。游回嘴边按 T 离开');
  };
  game.exitWhale = () => {
    const w = game.ocean.whale, p = game.player;
    // 放到鲸鱼头前方的安全深水
    let x = w.x + Math.sin(w.yaw) * 22, z = w.z + Math.cos(w.yaw) * 22;
    x = clamp(x, -80, 80);
    z = clamp(z, coastZ(x) + 12, BOUNDS.z1 - 5);
    const y = clamp(w.y + 7, terrainHeight(x, z) + 2, -3);
    Object.assign(p, { x, y, z, mode: 'swim', yaw: w.yaw });
    game.space = 'world';
    game.cam = { ...game.saved.cam, yaw: w.yaw };
    game.cooldown.whale = 10;
    game.prompt = null;
    game.emit('space', { space: 'world' });
    game.emit('splash');
  };
  game.enterFantasy = (kind) => {
    const p = game.player;
    game.fantasy = { kind, t: 8, from: { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, cam: { ...game.cam } };
    game.space = 'fantasy';
    Object.assign(p, { x: 0, y: 0, z: 0 });
    game.emit('space', { space: 'fantasy' });
  };
  function leaveFantasy() {
    const f = game.fantasy;
    Object.assign(game.player, f.from, { mode: 'swim' });
    game.cam = f.cam;
    game.space = 'world';
    game.fantasy = null;
    game.cooldown.fish = 45;
    game.emit('space', { space: 'world' });
  }

  // ---------- 每帧 ----------
  const isExposed = () => {
    const p = game.player;
    if (game.space !== 'world' || p.mode === 'sub') return false;
    return !inHouse(p.x, p.y, p.z) && !inStructure(p.x, p.y + 0.2, p.z);
  };
  game.isExposed = isExposed;
  game.isIndoors = () => inHouse(game.player.x, game.player.y, game.player.z);

  function look(input) {
    const { dx, dy } = input.look;
    if (!dx && !dy) return;
    if (game.pose?.kind === 'drive' && game.sub.view === 'cockpit') {
      game.lookOffset.yaw = clamp(game.lookOffset.yaw - dx * 0.004, -1.2, 1.2);
      game.lookOffset.pitch = clamp(game.lookOffset.pitch - dy * 0.004, -0.7, 0.7);
      return;
    }
    const sign = game.cam.view === 'front' && game.space === 'world' ? -1 : 1;
    game.cam.yaw = wrapAngle(game.cam.yaw - dx * 0.0045);
    game.cam.pitch = clamp(game.cam.pitch - dy * 0.0035 * sign, -1.2, 1.1);
    game.cam.dragged = 1.5;
  }

  const axis = (input, plus, minus) =>
    (plus.some((k) => input.held.has(k)) ? 1 : 0) - (minus.some((k) => input.held.has(k)) ? 1 : 0);
  const moveAxes = (input) => ({
    f: axis(input, ['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
    s: axis(input, ['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']),
    v: axis(input, ['KeyE'], ['KeyQ']),
  });

  /** 按镜头朝向算水平移动方向；返回 null 表示没有输入。 */
  function heading(a, dt) {
    const c = game.cam, p = game.player;
    if (!a.f && !a.s) return null;
    // 屏幕右方 = 朝向角减 90°
    const x = Math.sin(c.yaw) * a.f - Math.cos(c.yaw) * a.s;
    const z = Math.cos(c.yaw) * a.f + Math.sin(c.yaw) * a.s;
    const move = Math.atan2(x, z);
    if (c.view === 'auto') {
      p.yaw = dampAngle(p.yaw, move, 10, dt);
      // 前进/横移时镜头缓慢跟到身后；后退时保持，让玩家看到正面。
      if (a.f >= 0 && !(c.dragged > 0)) c.yaw = dampAngle(c.yaw, move, a.f > 0 ? 1.1 : 0.6, dt);
    } else p.yaw = c.yaw;
    return move;
  }

  function clampWorld(p) {
    p.x = clamp(p.x, BOUNDS.x0, BOUNDS.x1);
    p.z = clamp(p.z, BOUNDS.z0, BOUNDS.z1);
  }

  function splashInto() {
    const p = game.player;
    p.mode = 'swim'; p.vy = 0; p.landing = false; p.crouch = false;
    p.y = Math.min(p.y, SURFACE);
    game.emit('splash');
  }

  function walk(dt, input) {
    const p = game.player, a = moveAxes(input);
    p.crouch = input.held.has('KeyC');
    const move = heading(a, dt);
    const run = input.held.has('ShiftLeft') || input.held.has('ShiftRight');
    const wading = p.y < -0.2 && !inStructure(p.x, p.y + 0.2, p.z);
    // 起步有一小段加速，不再瞬间满速
    p.push = damp(p.push ?? 0, move === null ? 0 : 1, move === null ? 16 : 11, dt);
    const speed = (p.crouch ? SPEED.crouch : run ? SPEED.run : SPEED.walk) * (wading ? 0.65 : 1) * (0.35 + 0.65 * p.push);
    const solids = game.solids();
    const bx = p.x, bz = p.z;
    if (move !== null) moveWithCollision(solids, p, Math.sin(move) * speed * dt, Math.cos(move) * speed * dt, p.crouch ? 1.05 : 1.6);
    clampWorld(p);
    const moved = Math.hypot(p.x - bx, p.z - bz);
    p.speed = moved / dt;

    p.jumpWish = input.pressed.has('Space') ? JUMP_BUFFER : Math.max(0, (p.jumpWish ?? 0) - dt);
    p.airTime = p.grounded ? 0 : (p.airTime ?? 0) + dt;
    if (p.jumpWish > 0 && (p.grounded || (p.airTime < COYOTE && p.vy <= 0))) { p.vy = 4.4; p.grounded = false; p.jumpWish = 0; p.airTime = COYOTE; game.emit('jump'); }
    const g = groundAt(p.x, p.z, p.y);
    if (!p.grounded || p.y > g + 0.45) {
      p.grounded = false;
      p.vy -= 12 * dt;
      p.y += p.vy * dt;
      if (p.y <= g) { p.y = g; p.vy = 0; p.grounded = true; game.emit('land'); }
    } else { p.y = g; p.vy = 0; }

    if (p.grounded && moved > 0) {
      const before = Math.floor(p.stride / STRIDE);
      p.stride += moved * (run && !p.crouch ? 0.55 : 0.82); // 跑得越快步幅越大
      const after = Math.floor(p.stride / STRIDE);
      if (after !== before) {
        const indoor = inHouse(p.x, p.y, p.z) || inStructure(p.x, p.y + 0.2, p.z);
        const surface = indoor ? 'wood' : p.y < 0.05 ? 'water' : 'snow';
        game.emit('step', { foot: after % 2 ? 1 : -1, x: p.x, y: p.y, z: p.z, yaw: p.yaw, surface });
      }
    }
    if (!inStructure(p.x, p.y + 0.2, p.z) && p.y < SWIM_ENTER && terrainHeight(p.x, p.z) < SWIM_ENTER - 0.1) splashInto();
  }

  function swim(dt, input) {
    const p = game.player, a = moveAxes(input);
    const move = heading(a, dt);
    const speed = input.held.has('ShiftLeft') || input.held.has('ShiftRight') ? SPEED.sprint : SPEED.swim;
    const solids = game.solids();
    const bx = p.x, bz = p.z, by = p.y;
    if (move !== null) {
      const dx = Math.sin(move) * speed * dt, dz = Math.cos(move) * speed * dt;
      moveWithCollision(solids, p, dx, dz, 1.2);
      // 水下不能穿过建筑
      if (inStructure(p.x, p.y + 0.6, p.z)) { p.x = bx; p.z = bz; }
    }
    clampWorld(p);
    p.y += a.v * 2.8 * dt;
    if (inStructure(p.x, p.y + 0.6, p.z)) p.y = by;
    const floor = terrainHeight(p.x, p.z);
    p.y = Math.max(p.y, floor + 0.1);
    p.y = Math.min(p.y, SURFACE);
    p.speed = Math.hypot(p.x - bx, p.y - by, p.z - bz) / dt;
    p.stride += p.speed * dt;
    p.grounded = false;
    if (floor > SWIM_ENTER + 0.15) { p.mode = 'walk'; p.y = floor; p.grounded = true; game.emit('splash', { small: true }); }
  }

  function toggleFlight() {
    const p = game.player;
    if (p.mode === 'walk') {
      if (inHouse(p.x, p.y, p.z) || inStructure(p.x, p.y + 0.2, p.z)) { game.message('室内不能起飞'); return; }
      p.mode = 'fly'; p.landing = false; p.flyY = p.y + 3.2; p.vy = 0; p.grounded = false; p.crouch = false;
      game.emit('takeoff');
    } else if (p.mode === 'fly') {
      p.landing = !p.landing;
      p.flyY = p.y;
      game.message(p.landing ? '减速下降中' : '继续飞行');
    }
  }

  function fly(dt, input) {
    const p = game.player, a = moveAxes(input);
    const move = heading(a, dt);
    const bx = p.x, bz = p.z;
    const solids = game.solids().concat(ROOF_BOX, VESTIBULE_ROOF);
    if (move !== null) {
      const s = p.landing ? SPEED.fly * 0.35 : SPEED.fly;
      moveWithCollision(solids, p, Math.sin(move) * s * dt, Math.cos(move) * s * dt);
    }
    clampWorld(p);
    p.speed = Math.hypot(p.x - bx, p.z - bz) / dt;
    const g = Math.max(terrainHeight(p.x, p.z), -Infinity);
    const overWater = g < SWIM_ENTER;
    const floor = overWater ? SURFACE : g;
    let want;
    if (p.landing) want = p.y - floor > 3 ? -3.2 : -Math.max(0.7, (p.y - floor) * 0.9);
    else if (a.v) { want = a.v * 4.5; p.flyY = p.y; }
    else want = clamp((p.flyY - p.y) * 1.4, -3, 3);
    p.vy = damp(p.vy, want, 4, dt);
    const ny = Math.min(45, p.y + p.vy * dt);
    if (!blocked(solids, p.x, ny, p.z)) p.y = ny; else p.vy = 0;
    p.stride += dt * 4;
    if (p.y <= floor + 0.02 && p.vy <= 0 && (p.landing || a.v < 0)) {
      p.y = floor; p.vy = 0; p.landing = false;
      if (overWater) splashInto();
      else { p.mode = 'walk'; p.grounded = true; game.emit('land'); }
    } else if (p.y < floor) p.y = floor;
  }

  function drive(dt, input) {
    const s = game.sub, a = moveAxes(input);
    s.yaw = wrapAngle(s.yaw - a.s * 1.4 * dt);
    s.speed = damp(s.speed, a.f * SPEED.sub, 2.2, dt);
    moveSub(s, Math.sin(s.yaw) * s.speed * dt, a.v * 2.6 * dt, Math.cos(s.yaw) * s.speed * dt);
    if (a.s && s.view === 'ext') game.cam.yaw = dampAngle(game.cam.yaw, s.yaw, 3, dt);
    else if (a.f && !(game.cam.dragged > 0)) game.cam.yaw = dampAngle(game.cam.yaw, s.yaw, 1.5, dt);
    Object.assign(game.player, { x: s.x, y: s.y, z: s.z, yaw: s.yaw });
    if (input.pressed.has('KeyL')) { s.light = !s.light; game.emit('switch'); }
    if (input.pressed.has('KeyT') || input.pressed.has('KeyX')) game.leaveSub();
  }

  function whaleMove(dt, input) {
    const p = game.player, a = moveAxes(input), c = game.cam;
    const cp = Math.cos(c.pitch);
    const dx = Math.sin(c.yaw) * cp * a.f - Math.cos(c.yaw) * a.s;
    const dz = Math.cos(c.yaw) * cp * a.f + Math.sin(c.yaw) * a.s;
    const dy = Math.sin(c.pitch) * a.f + a.v;
    const len = Math.hypot(dx, dy, dz);
    p.speed = len ? SPEED.whale : 0;
    if (len) {
      const k = (SPEED.whale * dt) / len;
      // 镜头在头部高度，按脚底+1 做腔体约束
      const eye = W.constrainWhale({ x: p.x + dx * k, y: p.y + 1.05 + dy * k, z: p.z + dz * k });
      p.x = eye.x; p.y = eye.y - 1.05; p.z = eye.z;
      p.stride += SPEED.whale * dt;
    }
    p.yaw = c.yaw;
    const eye = { x: p.x, y: p.y + 1.05, z: p.z };
    const atMouth = dist3d(eye, W.EXIT) < W.EXIT_RADIUS;
    game.prompt = atMouth ? { label: '从鲸鱼嘴里游出去' } : null;
    if (atMouth && input.pressed.has('KeyT')) game.exitWhale();
  }

  function stepPose(dt, input) {
    const pose = game.pose, p = game.player;
    pose.t += dt;
    if (pose.kind === 'drive') return drive(dt, input);
    if (pose.duration) {
      if (pose.kind === 'climb') p.y = pose.fromY + (pose.toY - pose.fromY) * Math.min(1, pose.t / pose.duration);
      if (pose.t >= pose.duration) game.pose = null;
      return;
    }
    if (input.pressed.has('KeyX')) { game.leavePose(); return; }
    const t = input.pressed.has('KeyT');
    if (pose.kind === 'fish') {
      if (pose.state === 'wait' && pose.t >= pose.biteAt) { pose.state = 'bite'; pose.t = 0; game.emit('bite'); }
      else if (pose.state === 'bite' && pose.t > 2.5) { game.pose = null; game.message('鱼跑掉了'); return; }
      game.prompt = { label: pose.state === 'bite' ? '咬钩了！收竿' : '等待咬钩…（X 收起鱼竿）' };
      if (t) reel();
      return;
    }
    if (pose.kind === 'bowl') {
      const a = moveAxes(input);
      game.bowling.aim = clamp(game.bowling.aim + a.s * dt, -1, 1);
      game.prompt = { label: '掷球（A/D 瞄准，X 退出）' };
      if ((t || input.pressed.has('Space')) && rollBall(game.bowling)) game.emit('roll');
      return;
    }
    const seat = SEATS[pose.seat];
    const table = seat.table && game.tables[seat.table];
    let label = '按 X 起身';
    if (pose.eating > 0) {
      pose.eating -= dt;
      label = '正在享用…';
      if (pose.eating <= 0) {
        const item = table.shift();
        if (item?.kind === 'food') { eatMeal(game.survival); game.stats.meals += 1; game.message('吃饱了一些（饥饿 -1）'); }
        else if (item) game.message('喝完了');
      }
    } else if (table?.length) {
      label = table[0].kind === 'food' ? '吃饭' : '喝饮料';
      if (t) { pose.eating = 3; game.emit(table[0].kind === 'food' ? 'eat' : 'drink'); }
    } else if (game.carry?.kind === 'book') {
      label = '阅读 / 翻页（X 起身）';
      if (t) {
        if (game.panel?.type !== 'bookRead') game.openPanel('bookRead');
        else { game.carry.page += 1; game.emit('page'); }
      }
    } else if (pose.seat === 'toilet') {
      label = '冲水（X 起身）';
      if (t) game.emit('flush');
    }
    game.prompt = { label, exitOnly: label.startsWith('按 X') };
  }

  function worldTriggers(dt) {
    const p = game.player;
    game.cooldown.whale = Math.max(0, game.cooldown.whale - dt);
    game.cooldown.fish = Math.max(0, game.cooldown.fish - dt);
    if (p.mode !== 'swim' || game.survival.freeze > 0) return;
    if (game.cooldown.whale <= 0 && whaleGap(game.ocean.whale, p) <= 0) { game.enterWhale(); return; }
    if (game.cooldown.fish <= 0) {
      const c = game.ocean.creatures.find((f) => FISH_KINDS.includes(f.kind) && Math.hypot(f.x - p.x, f.y - p.y - 0.8, f.z - p.z) < 0.35 + f.size * 0.5);
      if (c) game.enterFantasy(c.kind);
    }
  }

  function tvControls(input) {
    const p = game.player;
    for (const [key, tv] of Object.entries(game.tv)) {
      if (!sameRoomAsTv(key, p)) continue;
      if (input.pressed.has('KeyP')) tv.playing = !tv.playing;
      if (input.pressed.has('KeyK')) { tv.episode = (tv.episode + 1) % 3; tv.time = 0; }
      if (input.pressed.has('BracketLeft')) tv.volume = Math.max(0, tv.volume - 0.15);
      if (input.pressed.has('BracketRight')) tv.volume = Math.min(1, tv.volume + 0.15);
    }
  }
  game.nearbyTv = () => {
    const p = game.player;
    return game.space === 'world' ? Object.keys(game.tv).find((k) => sameRoomAsTv(k, p)) : undefined;
  };

  /** input: {held:Set<code>, pressed:Set<code>, look:{dx,dy}} */
  game.update = (dt, input) => {
    game.time += dt;
    const p = game.player;
    game.cam.dragged = Math.max(0, (game.cam.dragged || 0) - dt);
    look(input);

    const frozenBefore = game.survival.freeze > 0;
    for (const e of stepSurvival(game.survival, dt, isExposed())) {
      if (e === 'starve') { game.panel = null; game.prompt = null; p.speed = 0; game.emit('starve'); }
      if (e === 'revive') { game.emit('hurt'); game.message('缓过来了（生命 -1），记得按时吃饭'); }
    }
    const frozen = frozenBefore || game.survival.freeze > 0;

    if (input.pressed.has('KeyV') && !game.panel) {
      if (game.pose?.kind === 'drive') game.sub.view = game.sub.view === 'ext' ? 'cockpit' : 'ext';
      else if (game.space === 'world') {
        game.cam.view = VIEWS[(VIEWS.indexOf(game.cam.view) + 1) % VIEWS.length];
        game.cam.yaw = p.yaw;
        game.message(`视角：${VIEW_NAMES[game.cam.view]}`);
      }
    }
    if (input.pressed.has('KeyN')) game.navTarget = NAV_TARGETS[(NAV_TARGETS.indexOf(game.navTarget) + 1) % NAV_TARGETS.length];

    // 世界中持续运行的事物
    if (game.cooking) {
      game.cooking.t += dt;
      if (game.cooking.t >= game.cooking.duration) {
        game.ready = { kind: 'food', id: game.cooking.id };
        game.cooking = null;
        game.emit('ding');
        game.message('做好了！到灶台按 T 端起');
      }
    }
    const score = stepBowling(game.bowling, dt);
    if (score !== null) { game.emit('pins', { n: score }); game.message(`击倒 ${score} 个球瓶`); }
    for (const [key, tv] of Object.entries(game.tv)) if (tv.playing) tv.time += dt;
    stepCat(game.cat, dt, { player: p, playerIndoors: game.space === 'world' && inHouse(p.x, p.y, p.z) });
    for (const e of stepOcean(game.ocean, dt, { x: p.x, y: p.y, z: p.z, swimming: game.space === 'world' && p.mode === 'swim' })) {
      if (e.type === 'bite') { if (sharkHit(game.survival)) { game.emit('hurt'); game.message('被鲨鱼咬了一口！快游上岸'); } }
      else if (game.space === 'world') game.emit(e.type, e);
    }
    for (const l of LIGHTS) if (l.sensor) game.lights[l.id] = game.space === 'world' && Math.hypot(l.x - p.x, l.y - p.y - 1, l.z - p.z) < 15;

    stepAdventure(game, dt);

    if (game.space === 'fantasy') {
      game.fantasy.t -= dt;
      game.prompt = null;
      if (game.fantasy.t <= 0) leaveFantasy();
      return;
    }
    if (frozen) { p.speed = 0; game.prompt = null; return; }
    if (game.panel && game.panel.type !== 'bookRead') {
      p.speed = 0; game.prompt = null;
      if (input.pressed.has('KeyX') || input.pressed.has('Escape')) game.closePanel();
      return;
    }
    if (game.space === 'whale') return whaleMove(dt, input);

    tvControls(input);
    game.prompt = null;
    if (game.pose) return stepPose(dt, input);

    if (input.pressed.has('KeyF')) throwSnowball(game);
    if (input.pressed.has('KeyG')) toggleFlight();
    if (p.mode === 'walk') walk(dt, input);
    else if (p.mode === 'swim') swim(dt, input);
    else if (p.mode === 'fly') fly(dt, input);

    const best = pickInteraction(interactables, game);
    game.prompt = best ? { label: best.label, id: best.it.id } : null;
    if (best && input.pressed.has('KeyT')) best.it.act(game);
    worldTriggers(dt);
  };

  return game;
}

export const emptyInput = () => ({ held: new Set(), pressed: new Set(), look: { dx: 0, dy: 0 } });
