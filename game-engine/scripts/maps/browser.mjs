import { chromium } from 'playwright-core'
import { root } from './bundle.mjs'
import { join } from 'node:path'
import { mkdirSync,writeFileSync,readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'

export function arg(name,def){return process.argv.find(x=>x.startsWith('--'+name+'='))?.slice(name.length+3)||def}
export function folder(id,kind){
  assert(/^[a-z0-9-]+$/.test(id)&&/^[a-z0-9-]+$/.test(kind))
  const dir=join(root,process.argv.includes('--save')?'docs/evidence/er011':'.tmp-verify/er011',id,kind)
  mkdirSync(dir,{recursive:true})
  return dir
}
const apkDir=arg('apk-work','')
const apk='ExtremeRush-ER011-WebView-test.apk'
export const source=apkDir?join(apkDir,apk+'-check','assets/hybrid/html/game'):join(root,'hybrid/html/game')
export const hash=()=>createHash('sha256').update(readFileSync(join(source,'assets/game.js'))).digest('hex')
export const store=(dir,result,name='results.json')=>writeFileSync(join(dir,name),JSON.stringify(result,null,2)+'\n')

export async function session(id,dir,run,quality='high',query=''){
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu','--enable-precise-memory-info']})
  const test={id,quality,engine:hash(),browser:browser.version(),started:new Date().toISOString(),tests:{},errors:[],android:'NOT TESTED'}
  try{
    if(apkDir){
      const report=JSON.parse(readFileSync(join(apkDir,'build.json'),'utf8'))
      test.apk=createHash('sha256').update(readFileSync(join(apkDir,apk))).digest('hex')
      assert.equal(test.apk,report.artifacts[apk].sha256)
      assert.equal(test.engine,report.game)
    }
    const [width,height]=arg('size','1366x768').split('x').map(Number)
    const p=await browser.newPage({viewport:{width,height},hasTouch:true})
    p.on('console',m=>{if(m.type()==='error')test.errors.push(m.text().slice(0,800))})
    p.on('pageerror',e=>{test.errors.push(e.message); console.error(e.message)})
    const url=pathToFileURL(join(source,'index.html'))
    url.search='?debug=1&sound=0&music=0&level='+id+'&quality='+quality+query
    const st=Date.now()
    await p.goto(url.href)
    await p.waitForFunction(()=>window.__ER_DEBUG__?.snapshot().display.frames>=2 || window.__ER_BOOT__?.failed,null,{timeout:30000})
    const fail=await p.evaluate(()=>window.__ER_BOOT__.failed?document.getElementById('boot-status').innerText:'')
    assert(!fail,fail)
    test.observedMs=Date.now()-st
    const read=()=>p.evaluate(()=>window.__ER_DEBUG__.snapshot())
    test.initial=await read()
    assert.equal(test.initial.track.world?.id,id)
    test.graphics=await p.evaluate(()=>{
      const gl=document.querySelector('#game-root canvas').getContext('webgl2')
      return {webgl:gl.getParameter(gl.VERSION),gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
    })
    test.tests.load='PASS'
    const shot=async key=>p.screenshot({path:join(dir,key+'.jpg'),quality:92})
    const warp=async(s,d=0,v=0)=>p.evaluate(args=>window.__ER_DEBUG__.teleport(...args),[s,d,v])
    await run({p,read,shot,warp,test,dir,url})
    assert.deepEqual(test.errors,[])
    test.tests.console='PASS'
    console.log(test.tests)
  }catch(e){
    test.errors.push(e.message);test.tests.suite='FAIL'
    throw e
  }finally{
    test.ended=new Date().toISOString()
    store(dir,test)
    await browser.close()
  }
}
