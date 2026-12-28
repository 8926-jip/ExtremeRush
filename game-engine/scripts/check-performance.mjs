// Chrome measures actual rAF deltas in an isolated context. Native Android results are separate.
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'

const args=process.argv.slice(2)
const arg=(name,def)=>args.find(s=>s.startsWith('--'+name+'='))?.split('=').slice(1).join('=')||def
const root=fileURLToPath(new URL('../../',import.meta.url))
const dir=join(root,'hybrid/html/game')
const count=Number(arg('runs','1'))
const profiles=arg('profiles','high,medium,low').split(',')
const name=arg('name','performance')
const [width,height,dpr=1]=arg('size','1440x810x1').split('x').map(Number)
assert(/^[a-zA-Z0-9_-]+$/.test(name)&&count>=1)
const out=join(root,args.includes('--save')?'docs/evidence/er008_codex':'.tmp-verify',name)
mkdirSync(out,{recursive:true})
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const results={tests:{},errors:[],android:'NOT TESTED',start:new Date().toISOString(),width,height,dpr,count,
  engineSHA256:hash(join(dir,'assets/game.js')),gtSHA256:hash(join(root,'game-engine/assets/car/ER008-GT.glb')),profiles:{}}
const save=()=>writeFileSync(join(out,'results.json'),JSON.stringify(results,null,2)+'\n')
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu','--enable-precise-memory-info']})
results.chrome=browser.version()
const mb=bytes=>Math.round(bytes/1048576*100)/100
const summary=values=>{
  const ar=values.slice().sort((a,b)=>a-b)
  const q=p=>+ar[Math.floor(p*(ar.length-1))]?.toFixed(2)
  return {min:q(0),p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)}
}
const stats=dt=>({samples:dt.length,intervalMs:summary(dt),meanFPS:+(1000*dt.length/dt.reduce((a,b)=>a+b,0)).toFixed(2),
  over25ms:dt.filter(v=>v>25).length,over50ms:dt.filter(v=>v>50).length})
try {
  for(const key of profiles){
    const [quality,post,shadow]=key.split('-')
    assert(['high','medium','low'].includes(quality)&&(!post||['high','low','off'].includes(post)))
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:true})
    const page=await context.newPage()
    page.setDefaultTimeout(30000)
    page.on('console',m=>{if(m.type()==='error')results.errors.push(m.text().slice(0,200))})
    page.on('pageerror',e=>results.errors.push(e.message))
    const cdp=await context.newCDPSession(page)
    const heap=async()=>{
      const v=await cdp.send('Runtime.getHeapUsage')
      return {usedMiB:mb(v.usedSize),totalMiB:mb(v.totalSize),buffersMiB:mb(v.backingStorageSize),embedderMiB:mb(v.embedderHeapUsedSize)}
    }
    const snapshot=()=>page.evaluate(()=>window.__ER_DEBUG__.snapshot())
    // Use the next animation callback after the first rendered scene, not DOMContentLoaded.
    await page.addInitScript(()=>{
      const record=window.__run={dt:[],draw:[],tris:[],samples:[],last:0,ready:0,first:0}
      function observe(t){
        requestAnimationFrame(observe)
        const api=window.__ER_DEBUG__
        if(!api)return
        if(!record.ready)record.ready=performance.now()
        const prev=record.last
        record.last=t
        if(!record.first && api.snapshot().display.drawCalls>0) record.first=performance.now()
        if(record.active && prev && t>prev){
          record.dt.push(t-prev)
          if(t-(record.sampled||0)>250){
            record.sampled=t
            const {display,resources,racing}=api.snapshot()
            record.draw.push(display.drawCalls)
            record.tris.push(display.triangles)
            record.samples.push({frames:display.frames,post:display.post?.quality,s:racing.vehicle.s,kmh:racing.vehicle.speedKmh,...resources})
          }
        }
      }
      requestAnimationFrame(observe)
    })
    const profile=results.profiles[key]={runs:[]}
    const url=pathToFileURL(join(dir,'index.html'))
    url.search='?debug=1&sound=0&music=0&level=1&quality='+quality+(post?'&post='+post:'')+(shadow==='unlit'?'&shadows=0':'')
    await page.goto(url.href)
    await page.waitForFunction(()=>window.__run.first && JSON.parse(document.getElementById('diag-json').textContent).runtime)
    const meta=await page.evaluate(()=>{
      const gl=document.querySelector('#game-root canvas').getContext('webgl2')
      const {carModel,coastMaps}=JSON.parse(document.getElementById('diag-json').textContent)
      return {gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        gl:gl.getParameter(gl.VERSION),maxSamples:gl.getParameter(gl.MAX_SAMPLES),canvasAA:gl.getContextAttributes().antialias,
        readyMs:Math.round(window.__run.ready),firstFrameObservedMs:Math.round(window.__run.first),carModel,coastMaps}
    })
    profile.meta=meta
    assert(meta.gl.includes('WebGL 2') && meta.carModel.source==='ER-008 GT')
    profile.boot=(await snapshot()).display
    assert.equal(profile.boot.shadows,quality!=='low'&&shadow!=='unlit')
    assert.equal(profile.boot.post.scratchSamples,0)
    assert(!profile.boot.post.scratchDepth)
    profile.heapStart=await heap()
    if(count===1)await page.screenshot({path:join(out,key+'-grid.jpg'),quality:93})
    const frames=[]
    for(let i=0;i<count;i++){
      if(i) await page.tap('#btn-retry')
      await page.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.phase==='racing')
      await page.evaluate(()=>{const r=window.__run;r.dt=[];r.draw=[];r.tris=[];r.samples=[];r.active=true})
      await page.keyboard.down('w')
      await page.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.finished || window.__ER_DEBUG__.snapshot().racing.failReason,null,{timeout:80000,polling:140})
      await page.keyboard.up('w')
      const rec=await page.evaluate(()=>{const r=window.__run;r.active=false;return r})
      const end=await snapshot()
      assert(end.racing.finished && end.racing.checkpointPassed===4 && !end.racing.failReason)
      assert(rec.dt.length>60)
      frames.push(...rec.dt)
      const last=rec.samples.at(-1)
      const sample={run:i+1,time:end.racing.time??end.racing.raceTime,checkpointPassed:end.racing.checkpointPassed,...stats(rec.dt),
        drawCalls:summary(rec.draw),triangles:summary(rec.tris),
        changes:[...new Set(rec.samples.map(s=>s.post))].filter(Boolean),
        resources:end.resources,peakGeometries:Math.max(...rec.samples.map(s=>s.geometries)),
        peakTextures:Math.max(...rec.samples.map(s=>s.textures)),peakPrograms:Math.max(...rec.samples.map(s=>s.programs)),
        finalS:end.racing.vehicle.s,heap:await heap()}
      profile.runs.push(sample)
      console.log(key,i+1,'FPS',sample.meanFPS,'p95 ms',sample.intervalMs.p95,'MiB',sample.heap.usedMiB,sample.resources)
      if(i===count-1) {
        profile.finish=end.display
        await page.waitForTimeout(520)
        assert.equal((await snapshot()).display.frames,end.display.frames,'Settlement must not redraw')
      }
      if(i===0||i===count-1) await page.screenshot({path:join(out,key+'-finish-'+(i+1)+'.jpg'),quality:91})
      if(i%4===0 || i===count-1)save()
    }
    profile.all=stats(frames)
    // Compare only *after* completed races. No forced GC in a timed sample.
    await cdp.send('HeapProfiler.collectGarbage')
    profile.heapAfterGC=await heap()
    profile.elapsedSec=await page.evaluate(()=>Math.round(performance.now()/100)/10)
    await context.close()
    results.tests[key]='PASS'
  }
  assert.deepEqual(results.errors,[])
  results.tests.console='PASS'
} catch(e) {
  results.tests.suite='FAIL'
  results.errors.push(e.message)
  throw e
} finally {
  results.end=new Date().toISOString()
  save()
  await browser.close()
}
