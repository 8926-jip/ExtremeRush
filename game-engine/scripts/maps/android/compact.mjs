// Exercise the same release files sequentially. Rendering remains desktop Chrome.
import {spawnSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {here} from '../bundle.mjs'
import {strict as assert} from 'node:assert'

assert(process.argv[2],'Pass the Android build workspace')
for (const [id,first] of [['sky-ring',0],['iron-inferno',1],['coast-rush',0]]) {
  const job=spawnSync(process.execPath,[join(here,'run.mjs'),id,'--fast','--quality=low','--size=844x390',
    '--lane='+first,'--second='+(1-first),'--folder=compact','--apk-work='+resolve(process.argv[2]),
    ...(process.argv.includes('--save')?['--save']:[])],{stdio:'inherit',windowsHide:true})
  if(job.error)throw job.error
  if(job.status!==0)process.exit(job.status||1)
}
