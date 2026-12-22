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
});
