import * as THREE from 'three';
import './ui/style.css';
import { createGame, emptyInput } from './core/game.js';
import { SPOTS, travelTo, travelToWhale, placePlayer } from './core/travel.js';
import { createView, MAX_POINT_LIGHTS } from './view/renderer.js';
import { createAudio } from './audio/audio.js';
import { createHud } from './ui/hud.js';
import { createPanels } from './ui/panels.js';
import { loadHero } from './view/character.js';
import { loadCreatures } from './view/creatures.js';
import { loadModel } from './view/models.js';
import { createNav } from './ui/minimap.js';

const canvas = document.getElementById('view');
const game = createGame({ seed: (Date.now() % 100000) + 1 });
const enter = document.getElementById('enter');
// 其他模型不挡进入：主角下载完才开始，并且一批接一批，免得抢带宽
let heroDownloaded;
const creatureLoad = new Promise((r) => { heroDownloaded = r; }).then(loadCreatures);
const after = (load, file) => load.catch(() => {}).then(() => loadModel(file));
const homeLoad = after(creatureLoad, 'home.glb'), propsLoad = after(homeLoad, 'props.glb');
const heroLoad = loadHero((k) => {
  enter.textContent = k < 1 ? `正在载入 ${Math.round(k * 100)}%` : '正在准备画面…';
  if (k >= 1) heroDownloaded();
});
heroLoad.then(() => { enter.textContent = '正在准备画面…'; heroDownloaded(); }, () => { enter.textContent = '模型载入失败，请刷新页面重试'; });
const audio = createAudio();
const view = await createView(canvas, game, { heroLoad, creatureLoad, homeLoad, propsLoad, meanwhile: audio.prepare });
view.raycaster = new THREE.Raycaster();
const hud = createHud(game);
const nav = createNav(view, game);
const travel = [
  ...Object.entries(SPOTS).map(([id, s]) => [s.name, () => travelTo(game, id)]),
  ['鲸鱼身旁', () => travelToWhale(game)],
];
const panels = createPanels({ game, view, travel });
const input = emptyInput();
let started = false, notice = '';

function clearInput() {
  input.held.clear();
  input.pressed.clear();
  input.look.dx = input.look.dy = 0;
}

function startGame() {
  if (enter.disabled) return; // 还没准备好，按键也不能提前进入
  if (!started) {
    started = true;
    document.getElementById('start').style.display = 'none';
    if (notice) hud.toast(notice);
  }
  audio.start();
}

const GAME_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'BracketLeft', 'BracketRight']);
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  startGame();
  if (GAME_KEYS.has(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyM') { audio.toggleMute(); syncMute(); }
  if (e.code === 'KeyH') { if (game.panel?.type === 'help') game.closePanel(); else game.openPanel('help'); }
  input.held.add(e.code);
  input.pressed.add(e.code);
});
window.addEventListener('keyup', (e) => input.held.delete(e.code));
window.addEventListener('blur', clearInput);
document.addEventListener('visibilitychange', clearInput);

let dragging = false;
canvas.addEventListener('pointerdown', (e) => {
  startGame();
  if (game.panel?.type === 'makeup') return;
  dragging = true;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  input.look.dx += e.movementX;
  input.look.dy += e.movementY;
});
for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => (dragging = false));

// 按钮不抢键盘焦点
document.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
for (const b of document.querySelectorAll('[data-key]')) b.addEventListener('click', () => { startGame(); input.pressed.add(b.dataset.key); });
document.getElementById('enter').addEventListener('click', startGame);
document.getElementById('help').addEventListener('click', () => game.openPanel('help'));
document.getElementById('travel').addEventListener('click', () => game.openPanel('travel'));
document.getElementById('compass').addEventListener('click', () => input.pressed.add('KeyN'));
const muteButton = document.getElementById('mute');
function syncMute() { muteButton.textContent = audio.state.muted ? '已静音 M' : '声音 M'; muteButton.classList.toggle('on', audio.state.muted); }
muteButton.addEventListener('click', () => { startGame(); audio.toggleMute(); syncMute(); });
document.getElementById('volume').addEventListener('input', (e) => audio.setVolume(Number(e.target.value)));

function handleEvents() {
  for (const e of game.events.splice(0)) {
    audio.play(e);
    view.fx.event(e);
    if (e.type === 'message') hud.toast(e.text);
    else if (e.type === 'quest') hud.questDone(e.text);
    else if (e.type === 'step' && e.surface === 'snow') view.env.addPrint(e);
    else if (e.type === 'splash') view.ocean.burst(game.player.x, 0, game.player.z, e.small ? 0.25 : 0.55);
    else if (e.type === 'spout') {
      view.ocean.burst(e.x, 0.2, e.z, 1.7);
      if (Math.hypot(e.x - game.player.x, e.z - game.player.z) < 110 && game.player.y > -1.5) hud.droplets();
    } else if (e.type === 'space' || e.type === 'teleport') {
      // 场景切换：清理临时输入、镜头与画面残留
      clearInput();
      dragging = false;
      view.snapCamera();
      hud.clearDroplets();
    }
  }
}

let simTime = 0;
function tick(dt) {
  simTime += dt;
  game.update(dt, input);
  input.pressed.clear();
  input.look.dx = input.look.dy = 0;
  handleEvents();
}

function draw(dt) {
  view.update(simTime, dt);
  audio.update(dt, game);
  panels.update();
  hud.update();
  nav.update();
}

let last = performance.now(), paused = false;
function frame(now) {
  const elapsed = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  if (!paused) {
    // 固定上限步长，低帧率下碰撞仍然可靠
    const steps = Math.max(1, Math.ceil(elapsed / (1 / 45)));
    if (started && elapsed > 0) for (let i = 0; i < steps; i++) tick(elapsed / steps);
    else simTime += elapsed;
    draw(elapsed || 1 / 60);
  }
  requestAnimationFrame(frame);
}
// 已经下载好的模型一并备好再放行；还没到的先不等，到了再接进场景
const populated = view.populated.catch((e) => {
  console.error(e);
  notice = '部分模型没有载入，刷新页面可以重试';
  if (started) hud.toast(notice); // 开始界面会挡住提示，没进入就等进入时再弹
});
await view.settled().catch(() => {});
// 第一帧画完才让人点“进入”，点下去立刻就有反应
draw(1 / 60);
await view.drawn();
view.goLive();
enter.textContent = '点击进入';
enter.disabled = false;
last = performance.now();
requestAnimationFrame(frame);
// 离线缓存等一切就绪再装，不和载入抢资源；装不上也只是下次照常下载
if (import.meta.env.PROD && 'serviceWorker' in navigator) populated.then(() => navigator.serviceWorker.register('./sw.js')).catch(() => {});

// 开发/测试专用：?dev 开启可控时钟与出生点
const params = new URLSearchParams(location.search);
if (params.has('dev')) {
  await populated;
  window.__aurora = {
    game, view, audio, input,
    MAX_POINT_LIGHTS,
    travel: (id) => { travelTo(game, id); handleEvents(); draw(1 / 60); },
    travelToWhale: () => { travelToWhale(game); handleEvents(); draw(1 / 60); },
    place: (p) => { placePlayer(game, p); handleEvents(); draw(1 / 60); },
    /** 快进模拟 seconds 秒（沿用当前按住的按键）。 */
    advance(seconds) {
      for (let t = 0; t < seconds; t += 1 / 60) tick(1 / 60);
      if (seconds >= 0.3) { view.snapCamera(); for (let i = 0; i < 20; i++) view.update(simTime, 1 / 20); }
      draw(1 / 60);
    },
    setPaused: (v) => { paused = v; },
  };
}
const spawn = params.get('spawn');
if (params.has('dev') && SPOTS[spawn]) travelTo(game, spawn);
