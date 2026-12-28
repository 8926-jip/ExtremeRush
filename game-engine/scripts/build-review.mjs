// Only writes a self-contained stand-alone gallery. No writes into the live WebView directory.
import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const candidate = process.argv.includes('--candidate')
const outDir = join(root, 'dist', candidate ? 'candidate' : 'review')
mkdirSync(join(outDir, 'assets'), { recursive: true })
await build({
  root, configFile: false, publicDir: false,
  build: {
    outDir, emptyOutDir: false, target: 'es2018',
    lib: { entry: join(root, 'src/review/main.ts'), name: 'ERGallery', formats: ['iife'], fileName: () => 'assets/carviewer.js' }
  }
})
const glb = readFileSync(join(root,candidate?'dist/workshop/GT-candidate.glb':'assets/car/ER008-GT.glb'))
writeFileSync(join(outDir,'assets/gt-data.js'), 'window.__ER_GT__="' + glb.toString('base64') + '";\n')
writeFileSync(join(outDir,'index.html'), readFileSync(join(root, 'review.html')))
console.log('Offline review:', join(outDir, 'index.html'))
