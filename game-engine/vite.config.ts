import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'

// 构建说明：
// - 产物输出到 uni-app 的 hybrid/html/game 目录，供 App 端 web-view 本地加载。
// - 采用 lib 模式的 iife（经典脚本）输出 assets/game.js，而不是 vite 默认的 ESM：
//   Android WebView 以 file:// 加载本地页面时，<script type="module" src="..."> 会因
//   origin 为 null 被 CORS 拦截，导致白屏；经典脚本不受此限制。
// - index.html 与静态资源由 scripts/copy-html.mjs 复制（publicDir 关闭，避免重复复制）。
export default defineConfig({
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL('../hybrid/html/game', import.meta.url)),
    emptyOutDir: false,
    target: 'es2018',
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    sourcemap: false,
    // Vite 8（Rolldown 内核）默认使用 oxc 压缩，无需额外安装 esbuild
    minify: true,
    lib: {
      entry: fileURLToPath(new URL('./src/main.ts', import.meta.url)),
      name: 'ExtremeRushGame',
      formats: ['iife'],
      fileName: () => 'assets/game.js'
    }
  }
})
