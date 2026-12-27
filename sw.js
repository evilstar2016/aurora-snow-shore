// 离线缓存（Service Worker）。只在正式构建里启用，由 vite.config.js 填入文件清单后输出为 dist/sw.js。
// 清单里的地址都带内容哈希，内容变了地址就变，所以先用缓存不会拿到过期内容。
// 页面本身先走网络，发布新版后刷新就是新版；断网或太慢才用上次保存的页面。
const FILES = ["assets/index-uAXojIDC.js","assets/index-CWMcBnzU.css","models/cat.glb?v=bf90f0b0","models/hero.glb?v=5ea0e29c","models/home.glb?v=12068e24","models/props.glb?v=ae4c6b98","models/sea.glb?v=9fba40a5"];
const CACHE = 'aurora-snow-shore', HOME = self.registration.scope, PATIENCE = 3000;
const urls = new Set(FILES.map((f) => new URL(f, HOME).href));
const find = (url) => caches.open(CACHE).then((c) => c.match(url, { ignoreVary: true }));

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all([...urls].map(async (u) => { if (!(await find(u))) await cache.add(u); }));
  await cache.add(new Request(HOME, { cache: 'reload' })); // 最后才存页面，保证它用到的文件都在
})()));

// 不抢先接管：旧页面全部关掉后才会激活，这时清掉旧文件才安全
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  for (const { url } of await cache.keys()) if (url !== HOME && !urls.has(url)) await cache.delete(url);
})()));

async function openPage(request) {
  const fresh = fetch(request), saved = await find(HOME);
  if (!saved) return fresh;
  const late = new Promise((r) => { setTimeout(r, PATIENCE, saved); });
  return Promise.race([fresh.catch(() => saved), late]);
}

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  if (request.mode === 'navigate') { if (request.url.split(/[?#]/)[0].replace(/index\.html$/, '') === HOME) e.respondWith(openPage(request)); }
  else if (urls.has(request.url)) e.respondWith(find(request.url).then((hit) => hit ?? fetch(request)));
});
