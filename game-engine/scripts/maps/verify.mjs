// Run GPU tests sequentially to avoid contention. No external servers, only the production files.
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {here} from './bundle.mjs'
import {strict as assert} from 'node:assert'
const [id,...extra]=process.argv.slice(2)
assert(['sky-ring','iron-inferno','coast-rush'].includes(id))
const run=(script,args=[])=>{
  console.log(new Date().toISOString(),script,...args)
  const job=spawnSync(process.execPath,[join(here,script+'.mjs'),id,...args,...extra.filter(a=>a==='--save')],
    {stdio:'inherit',windowsHide:true})
  if(job.error)throw job.error
  if(job.status!==0)process.exit(job.status||1)
}
if(extra.includes('--recheck-stream')){
  run('flow')
  run('cycle')
}else if(!extra.includes('--drives-only')){
  for(const name of ['route','alignment','simulation','views','flow','cycle'])run(name)
  if(id==='iron-inferno')run('rig-check')
  if(id==='coast-rush')run('traffic-check')
}
if(!extra.includes('--quick')){
  run('run')
  if(!extra.includes('--main-only'))run('run',['--lane=1','--fast','--quality=medium'])
}
