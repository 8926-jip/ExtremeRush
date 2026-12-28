// Read only. Never publish serial numbers, paths, account details or unrelated phone state.
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {folder,store} from '../browser.mjs'

const hx=process.argv[2]||process.env.HBUILDERX_HOME
assert(hx,'Pass HBuilderX root')
const adb=join(hx,'plugins/launcher-tools/tools/adbs/adb.exe')
const query=(...args)=>execFileSync(adb,args,{windowsHide:true,encoding:'utf8',timeout:18000}).trim()
const rows=query('devices','-l').split(/\r?\n/).slice(1).filter(Boolean)
const states=rows.map(row=>row.split(/\s+/)[1])
const real=rows.filter(row=>!row.startsWith('emulator-') && /^\S+\s+device\b/.test(row))
const result={checkedUTC:new Date().toISOString(),command:'adb devices -l',version:query('version').split(/\r?\n/)[0],
  detected:rows.length,states,available:real.length,
  tests:{adb:'PASS',singleDevice:real.length===1?'PASS':'BLOCKED',installation:'NOT TESTED',
    webgl2:'NOT TESTED',touch:'NOT TESTED',skyRing:'NOT TESTED',ironInferno:'NOT TESTED',coastRush:'NOT TESTED',
    checkpoints:'NOT TESTED',mechanisms:'NOT TESTED',fps:'NOT TESTED',memory:'NOT TESTED',stability:'NOT TESTED'}}
if(real.length===1){
  const serial=real[0].split(/\s+/)[0]
  const field=k=>query('-s',serial,'shell','getprop',k)
  result.model=field('ro.product.model')
  result.os=field('ro.build.version.release')
  if(field('ro.kernel.qemu')==='1')result.tests.singleDevice='BLOCKED'
}
store(folder('android','device'),result)
console.log(result)
