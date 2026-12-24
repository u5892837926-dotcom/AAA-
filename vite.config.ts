import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
    watch: {
      // 编辑工具的原子写入会留下 .*.tmpdir 临时文件，被 watcher 抓到会 EBUSY 崩掉
      ignored: ['**/*.tmpdir/**', '**/*.tmp'],
    },
  },
  build: {
    rollupOptions: {
      // 主游戏 index.html 与 3D 试玩 render3d.html 一起进 dist
      input: {
        main: 'index.html', street: 'street.html',
        render3d: 'render3d.html',
      },
      output: {
        // 拆开第三方依赖，两个入口各自只加载自己用到的包：
        // react/react-dom 归主游戏、three 归 3D 试玩，避免单个 chunk 超过 500 kB 警戒线。
        manualChunks(id) {
          if (id.includes('/node_modules/three/')) return 'vendor-three';
          if (
            id.includes('/node_modules/react/') ||
            id.includes('/node_modules/react-dom/') ||
            id.includes('/node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
});

