// 构建收尾脚本：把 public/index.html 复制到 hybrid/html/game
// （lib 模式 + publicDir:false 时 Vite 不会自动处理 HTML 与静态资源；
//   阶段 2 起所有贴图由 Canvas 运行时生成，不再需要复制 textures/ 与 data/ 目录）
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = resolve(root, 'public')
const outDir = resolve(root, '../hybrid/html/game')

if (!existsSync(resolve(outDir, 'assets/game.js')) || !existsSync(resolve(outDir, 'assets/showroom.js')) || !existsSync(resolve(outDir, 'assets/carviewer.js')) || !existsSync(resolve(outDir, 'assets/carconcept-data.js'))) {
  console.error('[copy-html] 未找到构建产物 assets/game.js / showroom.js / carviewer.js / carconcept-data.js')
  process.exit(1)
}

mkdirSync(outDir, { recursive: true })
cpSync(resolve(publicDir, 'index.html'), resolve(outDir, 'index.html'))
cpSync(resolve(publicDir, 'showroom.html'), resolve(outDir, 'showroom.html'))
// Keep the historical WebView asset URL for existing packaged pages.
const review = readFileSync(resolve(root, 'review.html'), 'utf8')
writeFileSync(resolve(outDir,'carviewer.html'), review.replace('assets/gt-data.js','assets/carconcept-data.js'))
// 复制官方 uni.webview.js（uni-app web-view 通信 SDK，本地加载，不经 CDN）
cpSync(resolve(publicDir, 'vendor'), resolve(outDir, 'vendor'), { recursive: true })

const size = statSync(resolve(outDir, 'assets/game.js')).size
const sizeShowroom = statSync(resolve(outDir, 'assets/showroom.js')).size
const sizeViewer = statSync(resolve(outDir, 'assets/carviewer.js')).size
const sizeCar = statSync(resolve(outDir, 'assets/carconcept-data.js')).size
console.log('[copy-html] 输出目录:', outDir)
console.log('[copy-html] assets/game.js =', (size / 1024).toFixed(1), 'KB（IIFE 经典脚本）')
console.log('[copy-html] assets/showroom.js =', (sizeShowroom / 1024).toFixed(1), 'KB（IIFE 经典脚本）')
console.log('[copy-html] assets/carviewer.js =', (sizeViewer / 1024).toFixed(1), 'KB（IIFE 经典脚本）')
console.log('[copy-html] assets/carconcept-data.js =', (sizeCar / 1024).toFixed(1), 'KB（ER-008 GT GLB base64）')
