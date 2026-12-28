import {bundle,root} from './bundle.mjs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {existsSync,writeFileSync,readFileSync} from 'node:fs'
const {metadata}=await bundle('meta.ts')
const all=metadata()
function output(file,content){
  const path=join(root,file)
  if(process.argv.includes('--write'))writeFileSync(path,content)
  else assert.equal(readFileSync(path,'utf8').replaceAll('\r\n','\n'),content,file)
}
for(const {meta,svg} of all){
  assert(existsSync(join(root,meta.preview)))
  output(meta.trace,svg+'\n')
}
output('common/mapCatalog.js','// Generated from src/maps/courses by node game-engine/scripts/maps/meta.mjs --write\nexport const LARGE_MAPS = '+JSON.stringify(all.map(a=>a.meta),null,2)+'\n')
console.log('Map selection data and routes PASS')
