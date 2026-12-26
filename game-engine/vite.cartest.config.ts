import { defineConfig } from 'vite'
import { fileURLToPath, URL } from 'node:url'
export default defineConfig({
  publicDir: false,
  build: {
    outDir: fileURLToPath(new URL('../.tmp-test/cartest', import.meta.url)),
    emptyOutDir: true, target: 'es2018', minify: false, sourcemap: false,
    lib: { entry: fileURLToPath(new URL('./src/cartest/main.ts', import.meta.url)), name: 'CarTest', formats: ['iife'], fileName: () => 'cartest.js' }
  }
})
