import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
// ER-008-CAR：独立车辆审核展示页（studio 模式）构建配置
export default defineConfig({
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL('../hybrid/html/game', import.meta.url)),
    emptyOutDir: false,
    target: 'es2018',
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    sourcemap: false,
    minify: true,
    lib: {
      entry: fileURLToPath(new URL('./src/carviewer/main.ts', import.meta.url)),
      name: 'ExtremeRushCarViewer',
      formats: ['iife'],
      fileName: () => 'assets/carviewer.js'
    }
  }
})
