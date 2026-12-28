// ER-008 GT is an attributed Car Concept derivative. Keep the WebView script URL stable.
// 为什么用独立脚本 + base64：
//   1) Android WebView 以 file:// 加载页面时，XHR/fetch 读取本地 .glb 会被 CORS 拦截（阶段 1 已确认）；
//   2) 独立脚本只加载一次，被 index.html / showroom.html / carviewer.html 共用，不重复打进三个 bundle。
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const src = resolve(root, 'assets/car/ER008-GT.glb')
const outDir = resolve(root, '../hybrid/html/game/assets')
const out = resolve(outDir, 'carconcept-data.js')

if (!existsSync(src)) {
  console.error('[embed-car] 缺少模型文件', src)
  process.exit(1)
}
const glb = readFileSync(src)
const b64 = glb.toString('base64')
const credit = '/* ER-008 GT, adapted by ExtremeRush from Car Concept © 2024 Eric Chadwick / Darmstadt Graphics Group GmbH. https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept · https://creativecommons.org/licenses/by/4.0/ */\n'
writeFileSync(out, credit + 'window.__ER_GT__="' + b64 + '";\n')
console.log('[embed-car] ER008-GT.glb', glb.length, 'bytes')
