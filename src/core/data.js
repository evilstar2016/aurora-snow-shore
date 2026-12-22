export const INGREDIENTS = [
  { id: 'veg', name: '蔬菜' }, { id: 'fish', name: '鱼' }, { id: 'mushroom', name: '蘑菇' },
  { id: 'rice', name: '大米' }, { id: 'flour', name: '面粉' }, { id: 'egg', name: '鸡蛋' },
];

export const RECIPES = [
  { id: 'salad', name: '雪地时蔬沙拉', needs: ['veg'], look: 'salad' },
  { id: 'risotto', name: '蘑菇烩饭', needs: ['mushroom', 'rice'], look: 'risotto' },
  { id: 'soup', name: '奶油蘑菇汤', needs: ['mushroom', 'flour'], look: 'soup' },
  { id: 'friedRice', name: '金黄蛋炒饭', needs: ['egg', 'rice', 'veg'], look: 'friedRice' },
  { id: 'pancake', name: '蜂蜜松饼', needs: ['flour', 'egg'], look: 'pancake' },
  { id: 'noodle', name: '时蔬手擀面', needs: ['flour', 'veg'], look: 'noodle' },
  { id: 'grilledFish', name: '香煎海鱼', needs: ['fish', 'veg'], look: 'grilledFish' },
  { id: 'fishSoup', name: '热腾腾鱼汤', needs: ['fish', 'mushroom'], look: 'fishSoup' },
];

export const DRINKS = [
  { id: 'cocoa', name: '热可可', color: 0x6b3a22 }, { id: 'milk', name: '热牛奶', color: 0xf6efe2 },
  { id: 'orange', name: '橙汁', color: 0xff9a1f }, { id: 'berry', name: '莓果茶', color: 0xb0264f },
  { id: 'soda', name: '薄荷气泡水', color: 0x9fe8cf },
];

export const BOOKS = [
  { id: 'tale', name: '雪国童话', pages: ['很久以前，极光是一条会唱歌的河。', '小渔夫把一颗星星放回了河里。', '从那以后，每个雪夜天空都会向他招手。'] },
  { id: 'log', name: '航海日志', pages: ['十一月三日，浮冰比昨天更近。', '午夜听见鲸鸣，船身轻轻发颤。', '返航时跟着岸上的暖灯，从未迷路。'] },
  { id: 'cook', name: '雪屋食谱', pages: ['蘑菇要先用小火煸出香气。', '鱼汤里最后放盐，味道更鲜。', '松饼翻面前，等气泡冒满表面。'] },
  { id: 'stars', name: '星空图鉴', pages: ['北极星几乎不动，认准它就认准了北。', '猎户腰带是三颗整齐的亮星。', '绿色极光来自高空的氧原子。'] },
];

export const OUTFIT_OPTIONS = {
  coat: { name: '羽织', items: [['cocoa', '原色深棕'], ['crimson', '绯红'], ['indigo', '藏青'], ['pine', '松绿'], ['snow', '雪白'], ['plum', '暮紫']] },
  kimono: { name: '和服', items: [['sakura', '原色樱粉'], ['aurora', '极光青'], ['wisteria', '藤紫'], ['sun', '暖阳橙'], ['ice', '冰蓝'], ['ruby', '山茶红']] },
  hair: { name: '发梢', items: [['flame', '原色焰橙'], ['frost', '霜蓝'], ['jade', '极光绿'], ['rose', '玫瑰'], ['violet', '紫罗兰']] },
};
/** 换色目标；没有列出的选项使用模型原色。 */
export const TINTS = {
  coat: { crimson: 0x7a1c22, indigo: 0x1f3160, pine: 0x1d4a38, snow: 0xb9c2d0, plum: 0x4a2a5c },
  kimono: { aurora: 0x4fc4a8, wisteria: 0x9a7bd0, sun: 0xf09a48, ice: 0x74b4e4, ruby: 0xc23a48 },
  hair: { frost: 0x4aa8f0, jade: 0x36d08a, rose: 0xf0508a, violet: 0x9a5cf0 },
};
export const defaultOutfit = () => ({ coat: 'cocoa', kimono: 'sakura', hair: 'flame' });
