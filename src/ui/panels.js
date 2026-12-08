import { INGREDIENTS, RECIPES, DRINKS, BOOKS, OUTFIT_OPTIONS } from '../core/data.js';
import { createCards, handValue, hit, stand } from '../core/games.js';

export const KEY_HELP = [
  ['W A S D / 方向键', '移动（上下 = 前进后退）'], ['鼠标拖动', '转头 / 环顾'], ['Shift', '奔跑 / 快速游动'], ['Space', '跳跃 / 掷球'],
  ['C', '蹲下'], ['T', '互动（开门、坐、躺、做饭、钓鱼、摸猫…）'], ['X', '退出坐卧/钓鱼/界面'], ['V', '切换视角（潜艇内：外部/驾驶座）'],
  ['G', '起飞 / 降落'], ['Q / E', '下降 / 上升（游泳、飞行、潜艇）'], ['L', '潜艇探照灯'], ['N', '切换导航目标'],
  ['P / K / [ ]', '电视：暂停、换集、音量'], ['M', '静音'], ['H', '本帮助'],
];

const el = (tag, attrs = {}, ...children) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.filter((c) => c != null && c !== false));
  return e;
};

export function createPanels({ game, view, travel }) {
  const root = document.getElementById('panel');
  const paint = { color: '#e0486a', size: 6, erase: false };
  let shown = null, cleanup = null, picked = new Set(), cards = null, page = -1;

  const close = () => game.closePanel();
  const head = (title) => [el('button', { class: 'close', onclick: close }, '关闭 X'), el('h2', {}, title)];
  const render = (...nodes) => root.replaceChildren(...nodes.filter(Boolean));

  const VIEWS = {
    help() {
      render(...head('按键说明'), el('table', {}, ...KEY_HELP.map(([k, d]) => el('tr', {}, el('td', {}, k), el('td', {}, d)))));
    },
    travel() {
      render(...head('快速前往'), el('p', {}, '体验用捷径；所有地点靠走路和游泳也能到达。'),
        el('div', { class: 'list' }, ...travel.map(([name, go]) => el('button', { 'data-travel': name, onclick: () => { close(); go(); } }, name))));
    },
    kitchen() {
      const draw = () => {
        const list = RECIPES.filter((r) => [...picked].every((i) => r.needs.includes(i)));
        render(...head('厨房'),
          el('h3', {}, `直接点选食材（可食鱼库存 ${game.inventory.fish}）`),
          el('div', { class: 'chips' }, ...INGREDIENTS.map((i) => el('button', {
            class: picked.has(i.id) ? 'on' : '', 'data-ingredient': i.id,
            onclick: () => { if (!picked.delete(i.id)) picked.add(i.id); draw(); },
          }, i.name))),
          el('h3', {}, '菜谱'),
          el('div', { class: 'list' }, ...(list.length ? list.map((r) => el('button', {
            'data-recipe': r.id, disabled: r.needs.includes('fish') && game.inventory.fish < 1,
            onclick: () => game.cook(r.id),
          }, `${r.name}　· ${r.needs.map((n) => INGREDIENTS.find((i) => i.id === n).name).join('、')}`)) : [el('p', {}, '这些食材暂时凑不出一道菜')])));
      };
      picked = new Set();
      draw();
    },
    drinks() {
      render(...head('饮料柜'), el('div', { class: 'list' }, ...DRINKS.map((d) => el('button', { 'data-drink': d.id, onclick: () => game.pourDrink(d.id) }, `倒一杯${d.name}`))));
    },
    books() {
      render(...head('书架'), el('div', { class: 'list' }, ...BOOKS.map((b) => el('button', { 'data-book': b.id, onclick: () => game.takeBook(b.id) }, `《${b.name}》`))));
    },
    bookRead() {
      const b = BOOKS.find((x) => x.id === game.carry.id);
      const n = game.carry.page % b.pages.length;
      page = game.carry.page;
      render(el('h2', {}, `《${b.name}》 ${n + 1}/${b.pages.length}`), el('div', { class: 'book' }, b.pages[n]), el('p', {}, 'T 翻页 · X 起身'));
    },
    wardrobe() {
      const draw = () => render(...head('衣柜'), ...Object.entries(OUTFIT_OPTIONS).flatMap(([slot, o]) => [
        el('h3', {}, o.name),
        el('div', { class: 'chips' }, ...o.items.map(([id, name]) => el('button', {
          class: game.outfit[slot] === id ? 'on' : '', 'data-outfit': `${slot}:${id}`,
          onclick: () => { game.outfit[slot] = id; draw(); },
        }, name))),
      ]));
      draw();
    },
    makeup() {
      const canvas = view.renderer.domElement;
      const draw = () => render(...head('梳妆台'),
        el('p', {}, '在左侧脸上按住鼠标绘制。'),
        el('h3', {}, '颜色'),
        el('div', { class: 'chips' }, ...['#e0486a', '#ff9ab0', '#b0203a', '#8a4fd0', '#3f78d8', '#2fae86', '#f2b030', '#3a1c14'].map((c) => el('button', {
          class: `swatch${!paint.erase && paint.color === c ? ' on' : ''}`, style: `background:${c}`, 'aria-label': c,
          onclick: () => { paint.color = c; paint.erase = false; draw(); },
        }))),
        el('h3', {}, '笔刷'),
        el('div', { class: 'chips' },
          ...[['细', 3], ['中', 6], ['粗', 13]].map(([n, s]) => el('button', { class: paint.size === s ? 'on' : '', onclick: () => { paint.size = s; draw(); } }, n)),
          el('button', { class: paint.erase ? 'on' : '', 'data-act': 'erase', onclick: () => { paint.erase = !paint.erase; draw(); } }, '橡皮擦'),
          el('button', { 'data-act': 'undo', onclick: () => view.girl.face.undo() }, '撤销'),
          el('button', { onclick: () => view.girl.face.clear() }, '全部擦掉')));
      draw();
      // 射线求交得到脸部 UV
      let down = false;
      const uvAt = (e) => {
        const box = canvas.getBoundingClientRect();
        const ray = view.raycaster;
        ray.setFromCamera({ x: ((e.clientX - box.left) / box.width) * 2 - 1, y: -((e.clientY - box.top) / box.height) * 2 + 1 }, view.camera);
        return ray.intersectObject(view.girl.headMesh, false)[0]?.uv;
      };
      const start = (e) => { const uv = uvAt(e); if (!uv) return; down = true; view.girl.face.begin(); view.girl.face.stroke(uv, paint.color, paint.size, paint.erase); };
      const move = (e) => { if (!down) return; const uv = uvAt(e); if (uv) view.girl.face.stroke(uv, paint.color, paint.size, paint.erase); };
      const end = () => { down = false; };
      canvas.addEventListener('pointerdown', start);
      canvas.addEventListener('pointermove', move);
      window.addEventListener('pointerup', end);
      return () => { canvas.removeEventListener('pointerdown', start); canvas.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); };
    },
    cards() {
      const face = (c) => el('span', { class: `cardface${'♥♦'.includes(c.s) ? ' red' : ''}` }, `${c.s}${{ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }[c.v] ?? c.v}`);
      const draw = () => render(...head('21 点'),
        el('h3', {}, `庄家 ${handValue(cards.dealer)} 点`), el('div', {}, ...cards.dealer.map(face)),
        el('h3', {}, `你 ${handValue(cards.you)} 点`), el('div', {}, ...cards.you.map(face)),
        el('h3', {}, cards.result || '要牌还是停牌？'),
        el('div', { class: 'chips' },
          el('button', { 'data-act': 'hit', disabled: cards.over, onclick: () => { hit(cards); draw(); } }, '要牌'),
          el('button', { 'data-act': 'stand', disabled: cards.over, onclick: () => { stand(cards); draw(); } }, '停牌'),
          el('button', { onclick: () => { cards = createCards(); draw(); } }, '再来一局')));
      cards = createCards();
      draw();
    },
    arcade() {
      const c = el('canvas', { class: 'arcade', width: 320, height: 240 });
      render(...head('接星星'), el('p', {}, '←→ 或 A/D 移动小船接住星星，躲开冰块。'), c);
      const x = c.getContext('2d');
      const keys = new Set();
      const kd = (e) => keys.add(e.code), ku = (e) => keys.delete(e.code);
      window.addEventListener('keydown', kd);
      window.addEventListener('keyup', ku);
      let px = 160, items = [], score = 0, t = 0, last = performance.now(), raf;
      const loop = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now; t -= dt;
        px = Math.max(20, Math.min(300, px + ((keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0)) * 220 * dt));
        if (t <= 0) { t = 0.55; items.push({ x: 15 + Math.random() * 290, y: -10, bad: Math.random() < 0.28 }); }
        x.fillStyle = '#050a18'; x.fillRect(0, 0, 320, 240);
        items = items.filter((i) => {
          i.y += 100 * dt;
          if (i.y > 205 && i.y < 230 && Math.abs(i.x - px) < 24) { score = i.bad ? Math.max(0, score - 3) : score + 1; return false; }
          x.font = '20px sans-serif'; x.textAlign = 'center'; x.fillStyle = i.bad ? '#9fd8ff' : '#ffe066'; x.fillText(i.bad ? '◆' : '★', i.x, i.y);
          return i.y < 250;
        });
        x.fillStyle = '#ff9a5a'; x.fillRect(px - 22, 215, 44, 12);
        x.fillStyle = '#fff'; x.textAlign = 'left'; x.font = '14px sans-serif'; x.fillText(`得分 ${score}`, 8, 18);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
    },
  };

  return {
    update() {
      const type = game.panel?.type ?? null;
      if (type === shown && !(type === 'bookRead' && page !== game.carry?.page)) return;
      cleanup?.();
      cleanup = null;
      shown = type;
      root.style.display = type ? 'block' : 'none';
      if (type) cleanup = VIEWS[type]() ?? null;
      else root.replaceChildren();
    },
  };
}
