import { build } from 'vite'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
export const root=fileURLToPath(new URL('../../../',import.meta.url))
export const here=fileURLToPath(new URL('./',import.meta.url))
export async function bundle(entry, browser=false){
  const r=await build({root:resolve(root,'game-engine'),configFile:false,publicDir:false,logLevel:'error',
    build:{write:false,minify:false,target:'es2022',lib:{entry:resolve(here,entry),name:'MapTest',formats:[browser?'iife':'es']},
    rollupOptions:{external:browser?[]:['node:assert','node:fs','node:path']}}})
  const code=(Array.isArray(r)?r[0]:r).output[0].code
  if(browser)return code
  // Use the project-local TypeScript build without affecting the production bundle.
  const {mkdirSync,writeFileSync}=await import('node:fs')
  const dir=resolve(root,'.tmp-verify','er011')
  mkdirSync(dir,{recursive:true})
  const file=resolve(dir,entry.split('/').pop().replace('.ts','.mjs'))
  writeFileSync(file,code)
  const {pathToFileURL}=await import('node:url')
  return import(pathToFileURL(file))
}
