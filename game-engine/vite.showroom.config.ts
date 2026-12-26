import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'

// ER-008：3D 展厅（主菜单 / 车库）独立入口构建配置
// 与游戏主体同为 IIFE 经典脚本，输出到 hybrid/html/game/assets/showroom.js（Android file:// 可直接加载）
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
      entry: fileURLToPath(new URL('./src/showroom/main.ts', import.meta.url)),
      name: 'ExtremeRushShowroom',
      formats: ['iife'],
      fileName: () => 'assets/showroom.js'
    }
  }
})
