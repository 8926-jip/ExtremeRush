// ER-008 第二轮：把 CC-BY 4.0 的 Khronos glTF-Sample-Assets「CarConcept」模型编码为独立脚本
// 输出：hybrid/html/game/assets/carconcept-data.js（window.__ER_CARCONCEPT_B64__ = base64 GLB）
// 为什么用独立脚本 + base64：
//   1) Android WebView 以 file:// 加载页面时，XHR/fetch 读取本地 .glb 会被 CORS 拦截（阶段 1 已确认）；
//   2) 独立脚本只加载一次，被 index.html / showroom.html / carviewer.html 共用，不重复打进三个 bundle。
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src = resolve(root, 'assets/car/CarConcept.glb')
const outDir = resolve(root, '../hybrid/html/game/assets')
const out = resolve(outDir, 'carconcept-data.js')

if (!existsSync(src)) {
  console.error('[embed-car] 缺少模型文件', src)
  process.exit(1)
}
const glb = readFileSync(src)
const b64 = glb.toString('base64')
writeFileSync(out, 'window.__ER_CARCONCEPT_B64__="' + b64 + '";\n')
console.log('[embed-car] CarConcept.glb =', (glb.length / 1024).toFixed(1), 'KB → carconcept-data.js =', ((b64.length + 40) / 1024).toFixed(1), 'KB')
