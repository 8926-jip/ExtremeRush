// 构建收尾脚本：把 public 下的静态页面与本地测试资源复制到 hybrid/html/game
// （lib 模式 + publicDir:false 时 Vite 不会自动处理 HTML 与静态资源）
import { cpSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const publicDir = resolve(root, 'public')
const outDir = resolve(root, '../hybrid/html/game')

if (!existsSync(resolve(outDir, 'assets/game.js'))) {
  console.error('[copy-html] 未找到构建产物 assets/game.js，请先确认 vite build 成功')
  process.exit(1)
}

mkdirSync(outDir, { recursive: true })

// 1) 复制 index.html
cpSync(resolve(publicDir, 'index.html'), resolve(outDir, 'index.html'))

// 2) 复制其余静态资源（data/、textures/ 等），保持相对目录结构
for (const entry of ['data', 'textures']) {
  const src = resolve(publicDir, entry)
  if (!existsSync(src)) continue
  const dest = resolve(outDir, entry)
  rmSync(dest, { recursive: true, force: true })
  cpSync(src, dest, { recursive: true })
}

const size = statSync(resolve(outDir, 'assets/game.js')).size
console.log('[copy-html] 输出目录:', outDir)
console.log('[copy-html] assets/game.js =', (size / 1024).toFixed(1), 'KB（IIFE 经典脚本）')
