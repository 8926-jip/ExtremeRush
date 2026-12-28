import {bundle,root} from './bundle.mjs'
import {resolve} from 'node:path'
import {writeFileSync} from 'node:fs'
const {verify}=await bundle('foundation.ts')
const result=verify()
console.log(result)
if(process.argv.includes('--save'))writeFileSync(resolve(root,'docs/evidence/er011/foundation.json'),JSON.stringify(result,null,2)+'\n')
