import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

// 模型地址带内容哈希：文件变了地址就变，浏览器和离线缓存可以放心一直用旧的。
const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);
const models = Object.fromEntries(readdirSync('public/models').filter((f) => f.endsWith('.glb')).map((f) => [f, `models/${f}?v=${hash(`public/models/${f}`)}`]));

/** 把本次构建的文件清单填进 src/sw.js，输出为 dist/sw.js。 */
const offline = {
  name: 'offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = [...Object.keys(bundle).filter((f) => !f.endsWith('.html')), ...Object.values(models)];
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: readFileSync('src/sw.js', 'utf8').replace('__FILES__', JSON.stringify(files)) });
  },
};

// base 用相对路径：本地预览、静态服务器子目录和 GitHub Pages 的资源地址一致。
export default defineConfig({
  base: './',
  define: { __MODELS__: JSON.stringify(models) },
  plugins: [offline],
  server: { host: '0.0.0.0', port: 5180 },
  preview: { host: '0.0.0.0', port: 4180 },
  build: { chunkSizeWarningLimit: 900 },
});
