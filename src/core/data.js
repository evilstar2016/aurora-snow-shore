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
  dress: { name: '裙装', items: [['none', '不穿'], ['plaid', '格纹短裙'], ['long', '雪白长裙'], ['navy', '藏蓝百褶裙']] },
  top: { name: '上衣', items: [['sweater', '雾紫毛衣'], ['shirt', '蓝色衬衣'], ['turtle', '酒红高领']] },
  coat: { name: '外套', items: [['none', '不穿'], ['red', '红色毛呢'], ['white', '白色羽绒'], ['green', '松绿斗篷']] },
  legs: { name: '裤袜', items: [['black', '黑色裤袜'], ['white', '白色裤袜'], ['jeans', '牛仔长裤']] },
  shoes: { name: '鞋', items: [['boots', '棕色雪靴'], ['white', '白色短靴'], ['red', '红色皮鞋']] },
};
export const defaultOutfit = () => ({ dress: 'plaid', top: 'sweater', coat: 'red', legs: 'black', shoes: 'boots' });
