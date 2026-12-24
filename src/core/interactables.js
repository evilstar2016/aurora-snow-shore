import {
  FLOOR, ATTIC_Y, SEATS, TABLES, SWITCHES, FURNITURE, FRONT_DOOR, SECRET_DOOR, GLASS_DOOR, TOP_FLAP,
  SUITE, BAY, MOONPOOL, LADDER, SUB_DOCK,
} from './layout.js';
import { RECIPES, DRINKS, BOOKS } from './data.js';
import { isShore } from './terrain.js';
import { petCat, callCat } from './cat.js';

const at = (type, dx = 0, dz = 0) => {
  const o = FURNITURE.find((f) => f.type === type);
  return { x: o.x + dx, y: o.y, z: o.z + dz };
};
const dishName = (c) => (c.kind === 'food' ? RECIPES : DRINKS).find((r) => r.id === c.id).name;

function seatAction(id, label, extra = {}) {
  const s = SEATS[id];
  return {
    id: `seat:${id}`, pos: { x: s.x, y: s.y, z: s.z }, r: 1.7, ...extra,
    label: (g) => (g.player.mode === 'walk' ? label : null),
    act: (g) => g.takeSeat(id),
  };
}

function door(id, key, pos, name, r = 2) {
  return {
    id, pos, r,
    label: (g) => (g.doors[key] ? `关上${name}` : `打开${name}`),
    act: (g) => g.toggleDoor(key),
  };
}

export function buildInteractables() {
  const list = [
    door('door:front', 'front', { x: FRONT_DOOR.x, y: FLOOR, z: FRONT_DOOR.z }, '木屋门'),
    door('door:secret', 'secret', { x: SECRET_DOOR.x, y: FLOOR, z: SECRET_DOOR.z }, '墙角暗门', 1.9),
    door('door:glass', 'glass', { x: GLASS_DOOR.x, y: SUITE.y, z: GLASS_DOOR.z }, '玻璃门', 2.2),
    door('door:flap', 'flap', { x: TOP_FLAP.x, y: FLOOR, z: TOP_FLAP.z }, '通道顶端小门', 1.8),

    seatAction('sofa', '坐到沙发上', { r: 2.1 }),
    seatAction('chairA', '坐下（餐椅）'),
    seatAction('chairB', '坐下（餐椅）'),
    seatAction('reading', '坐到阅读椅上'),
    seatAction('bedBig', '躺到主卧大床上', { r: 2.5 }),
    seatAction('bedSmall', '躺到客房床上'),
    seatAction('toilet', '使用马桶'),
    seatAction('bathtub', '泡澡', { r: 2.4 }),
    seatAction('glassSofa', '坐到玻璃客厅沙发上', { r: 2.7 }),
    seatAction('glassChairA', '坐到玻璃椅上'),
    seatAction('glassChairB', '坐到玻璃椅上'),
    seatAction('glassBed', '躺到玻璃床上', { r: 2.5 }),
    seatAction('stool', '坐到圆桌凳上'),
    seatAction('glassTub', '在海景浴缸泡澡', { r: 2.7 }),

    ...SWITCHES.map((s) => ({
      id: `switch:${s.id}`, pos: s, r: 1.5, priority: 0.2,
      label: (g) => `${g.lights[s.id] ? '关闭' : '打开'}${s.name}`,
      act: (g) => { g.lights[s.id] = !g.lights[s.id]; g.emit('switch'); },
    })),

    { id: 'sink', pos: at('sink', 0.6), r: 1.5, label: () => '洗手', act: (g) => g.washHands() },
    { id: 'vanity', pos: at('vanity', -0.6), r: 1.5, label: () => '照镜子化妆', act: (g) => g.openPanel('makeup') },
    { id: 'wardrobe', pos: at('wardrobe', 0, -0.8), r: 1.6, label: () => '打开衣柜换装', act: (g) => g.openPanel('wardrobe') },

    {
      id: 'stove', pos: at('stove', 0, 1), r: 2,
      label: (g) => {
        if (g.cooking) return null;
        if (g.ready) return g.carry ? null : `端起${dishName(g.ready)}`;
        return '做饭（选择食材与菜谱）';
      },
      act: (g) => { if (g.ready) { g.carry = g.ready; g.ready = null; g.emit('clink'); } else g.openPanel('kitchen'); },
    },
    { id: 'pantry', pos: at('pantry', 1, 0), r: 1.7, label: () => '查看食材储藏角', act: (g) => g.openPanel('kitchen') },
    { id: 'drinks', pos: at('drinkCabinet', -0.8), r: 1.7, label: (g) => (g.carry ? null : '打开饮料柜'), act: (g) => g.openPanel('drinks') },

    ...Object.entries(TABLES).map(([key, t]) => ({
      id: `table:${key}`, pos: { x: t.x, y: t.y - 0.8, z: t.z }, r: 2.1, priority: 0.6,
      label: (g) => (g.carry && g.carry.kind !== 'book' && g.carry.kind !== 'toy' ? `把${dishName(g.carry)}放到${t.name}上` : null),
      act: (g) => { g.tables[key].push(g.carry); g.carry = null; g.emit('clink'); },
    })),

    {
      id: 'bowling', pos: { x: -10.7, y: FLOOR, z: -17.4 }, r: 1.5,
      label: () => '玩滚球', act: (g) => g.startBowling(),
    },
    { id: 'cards', pos: at('cardTable'), r: 2, label: () => '玩 21 点', act: (g) => g.openPanel('cards') },
    { id: 'arcade', pos: at('arcade', 0, 0.9), r: 1.6, label: () => '玩电子游戏', act: (g) => g.openPanel('arcade') },

    ...[['feather', '羽毛棒', -12.7], ['treat', '猫条', -12], ['ball', '猫球', -11.3], ['kibble', '猫粮', -13.6]].map(([id, name, x]) => ({
      id: `toy:${id}`, pos: { x, y: ATTIC_Y, z: -8.9 }, r: 1.3, dy: 1.2,
      label: (g) => (g.carry ? (g.carry.kind === 'toy' && g.carry.id === id ? `放回${name}` : null) : `拿起${name}`),
      act: (g) => { if (g.carry) g.carry = null; else { g.carry = { kind: 'toy', id, name }; callCat(g.cat); } g.emit('clink'); },
    })),

    {
      id: 'cat', pos: (g) => g.cat, r: 1.5, dy: 1.2, priority: 0.35,
      label: (g) => (g.cat.state === 'petted' ? null : '摸摸橘猫'),
      act: (g) => { g.player.yaw = Math.atan2(g.cat.x - g.player.x, g.cat.z - g.player.z); petCat(g.cat); g.stats.pets += 1; g.startTimedPose('pet', 2.4); g.emit('meow'); g.emit('purr'); },
    },

    {
      id: 'glassShelf', pos: { x: -32.7, y: SUITE.y, z: 70.2 }, r: 1.7,
      label: (g) => (g.carry ? (g.carry.kind === 'book' ? '把书放回书架' : null) : '从书架取书'),
      act: (g) => { if (g.carry) g.carry = null; else g.openPanel('books'); },
    },

    {
      id: 'hatch', pos: { x: LADDER.x, y: SUITE.y, z: LADDER.z }, r: 1.6,
      label: (g) => (g.doors.hatch ? '顺梯子爬下潜艇舱' : '掀开地板暗板'),
      act: (g) => { if (g.doors.hatch) g.climb(BAY.y); else { g.doors.hatch = true; g.emit('flap'); } },
    },
    {
      id: 'ladderUp', pos: { x: LADDER.x, y: BAY.y, z: LADDER.z }, r: 1.6,
      label: () => '顺梯子爬回玻璃客厅', act: (g) => { g.doors.hatch = true; g.climb(SUITE.y); },
    },
    {
      id: 'board', pos: { x: MOONPOOL.x1 + 0.7, y: BAY.y, z: SUB_DOCK.z }, r: 2.4,
      label: (g) => (g.subDocked() ? '登上潜艇' : null), act: (g) => g.boardSub(),
    },

    {
      id: 'fishing', pos: (g) => g.player, r: 1, priority: -2,
      label: (g) => (g.player.mode === 'walk' && !g.carry && g.player.y > -0.5 && isShore(g.player.x, g.player.z) ? '抛竿钓鱼' : null),
      act: (g) => g.castLine(),
    },
    {
      id: 'carried', pos: (g) => g.player, r: 1, priority: -3,
      label: (g) => {
        if (g.carry?.kind === 'drink') return `喝掉${dishName(g.carry)}`;
        if (g.carry?.kind === 'toy') return `用${g.carry.name}逗猫`;
        return null;
      },
      act: (g) => {
        if (g.carry.kind === 'drink') { g.carry = null; g.emit('drink'); }
        else { callCat(g.cat); g.emit('meow'); g.startTimedPose('pet', 1.2); }
      },
    },
  ];
  return list;
}
export const BOOK_NAMES = Object.fromEntries(BOOKS.map((b) => [b.id, b.name]));
