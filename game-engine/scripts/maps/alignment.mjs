import {bundle} from './bundle.mjs'
import {store,folder} from './browser.mjs'
const {check}=await bundle('alignment.ts')
for(const id of process.argv.slice(2).filter(v=>!v.startsWith('--'))){
  const result=check(id)
  store(folder(id,'alignment'),result)
  console.log(result)
}
