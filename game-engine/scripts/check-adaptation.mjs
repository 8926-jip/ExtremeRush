// Exercise real slow-frame decisions in a desktop browser. These are not Android FPS samples.
import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
const save=process.argv.includes('--save')
const out=fileURLToPath(new URL(save?'../../docs/evidence/er008_codex/adaptation/':'../../.tmp-verify/adaptation/',import.meta.url))
mkdirSync(out,{recursive:true})
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu']})
const results={tests:{},errors:[],android:'NOT TESTED',browser:b.version(),cases:{}}
try{
  for(const quality of ['high','medium','low']){
    const p=await b.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,hasTouch:true})
    p.on('pageerror',e=>results.errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')results.errors.push(m.text().slice(0,180))})
    // Submit each frame to the real display scheduler after a delay, preserving real timestamps.
    await p.addInitScript(()=>{
      const native=window.requestAnimationFrame.bind(window)
      const tasks=new Map()
      let id=0
      window.requestAnimationFrame=callback=>{
        const token=++id
        const timer=setTimeout(()=>{
          const f=native(t=>{tasks.delete(token);callback(t)})
          tasks.set(token,()=>window.cancelNativeFrame(f))
        },27)
        tasks.set(token,()=>clearTimeout(timer))
        return token
      }
      window.cancelNativeFrame=window.cancelAnimationFrame.bind(window)
      window.cancelAnimationFrame=token=>{tasks.get(token)?.();tasks.delete(token)}
    })
    const url=new URL('../../hybrid/html/game/index.html?debug=1&sound=0&music=0&quality='+quality,import.meta.url)
    await p.goto(url.href)
    const sample=async()=>p.evaluate(()=>{
      const {display,resources,paused,racing}=window.__ER_DEBUG__.snapshot()
      return {frames:display.frames,post:display.post,ratio:display.pixelRatio,resources,time:racing.raceTime,paused}
    })
    const reach=async n=>p.waitForFunction(count=>window.__ER_DEBUG__?.snapshot().display.frames>=count,n,{polling:90,timeout:16000})
    await reach(10)
    const steps=results.cases[quality]=[await sample()]
    for(const frame of [103,193,281]){
      if(quality==='low' && frame>103)break
      await reach(frame)
      steps.push(await sample())
    }
    console.log(quality,steps.map(s=>[s.frames,s.post.quality,s.ratio,s.resources.textures]))
    assert.deepEqual(steps.map(s=>s.post.quality),{high:['high','low','off','off'],medium:['low','off','off','off'],low:['off','off']}[quality])
    for(const [i,s] of steps.entries()){
      if(!i)continue
      assert(s.resources.textures<=steps[i-1].resources.textures)
      assert.equal(s.post.sceneSamples,0)
      assert.equal(s.post.scratchSamples,0)
      assert(!s.post.bloom)
      if(s.post.quality==='off')assert.equal(s.post.estimatedMiB,0)
    }
    assert.equal(steps.at(-1).ratio,1)
    results.tests[quality]='PASS'
    await p.tap('[data-edge=pause]')
    await p.waitForTimeout(250)
    const a=await sample()
    await p.waitForTimeout(820)
    const z=await sample()
    assert(z.paused&&a.frames===z.frames&&a.time===z.time)
    await p.setViewportSize({width:720,height:360})
    await p.waitForTimeout(300)
    const resized=await sample()
    assert(resized.paused&&resized.frames>a.frames&&resized.time===z.time)
    if(quality==='high')await p.screenshot({path:join(out,'paused-resize.jpg'),quality:92})
    await p.tap('#btn-resume')
    await reach(resized.frames+8)
    const live=await sample()
    assert(!live.paused && live.time>z.time)
    results.cases[quality+'Pause']=[a,z,resized,live]
    results.tests[quality+'Pause']='PASS'
    await p.close()
  }
  assert.deepEqual(results.errors,[])
  results.tests.console='PASS'
}catch(e){
  results.errors.push(e.message)
  results.tests.suite='FAIL'
  throw e
}finally{
  writeFileSync(join(out,'results.json'),JSON.stringify(results,null,2)+'\n')
  await b.close()
}
