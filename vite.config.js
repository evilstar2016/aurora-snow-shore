import { defineConfig } from 'vite';

// base 用相对路径：本地预览、静态服务器子目录和 GitHub Pages 的资源地址一致。
export default defineConfig({
  base: './',
  server: { host: '0.0.0.0', port: 5180 },
  preview: { host: '0.0.0.0', port: 4180 },
  build: { chunkSizeWarningLimit: 900 },
});
