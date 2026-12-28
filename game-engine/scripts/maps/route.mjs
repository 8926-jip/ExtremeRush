import {bundle,root} from './bundle.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
const {route}=await bundle('route.ts')
for(const id of process.argv.slice(2).filter(v=>!v.startsWith('--'))){
  const {samples,...info}=route(id)
  const {main,alternatives,flights,minCrossingClearance}=info
  console.table(main.legs)
  console.table(alternatives)
  console.log(id,main.paved,main.span,main.minY,main.maxY,minCrossingClearance,flights)
  const dest=resolve(root,process.argv.includes('--save')?'docs/evidence/er011':'.tmp-verify/er011',id)
  mkdirSync(dest,{recursive:true})
  writeFileSync(resolve(dest,'route.json'),JSON.stringify(info,null,2)+'\n')
  writeFileSync(resolve(dest,'stations.csv'),'s,lane,x,y,z,halfWidth,gap\n'+samples.map(v=>v.join(',')).join('\n')+'\n')
}
