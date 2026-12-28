// Regression on the packaged, offline WebView sources. Dedicated ephemeral Chrome context.
import { strict as assert } from 'node:assert'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const dir=new URL('../../hybrid/html/game/',import.meta.url)
const stage=process.argv[2] || 'runtime'
assert(/^[a-z0-9_-]+$/.test(stage))
const out=fileURLToPath(new URL('../../docs/evidence/er008_codex/'+stage+'/',import.meta.url))
mkdirSync(out,{recursive:true})
const results={tests:{},images:{},errors:[],android:'NOT TESTED'}
const packed=readFileSync(new URL('assets/carconcept-data.js',dir),'utf8')
const bin=Buffer.from(packed.split('window.__ER_GT__="')[1].split('"')[0],'base64')
assert(bin.equals(readFileSync(new URL('../assets/car/ER008-GT.glb',import.meta.url))))
results.sha256=createHash('sha256').update(bin).digest('hex')
results.tests.sharedAsset='PASS'
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu']})
try {
  const context=await browser.newContext({viewport:{width:1440,height:810},hasTouch:true})
  results.browser=browser.version()
  const p=await context.newPage()
  let missing=false
  p.on('pageerror',e=>results.errors.push(e.message))
  p.on('console',m=>{
    if(m.type()==='error' && !missing) results.errors.push(m.text().slice(0,240))
    if(m.text().includes('回退程序化')) results.errors.push(m.text())
  })
  const wait=ms=>p.waitForTimeout(ms)
  async function open(url) {
    const t=Date.now()
    await p.goto(new URL(url,dir).href)
    if(url.startsWith('showroom')) await p.waitForFunction(()=>window.__SHOWROOM_DEBUG__?.info().model,null,{timeout:16000})
    else if(url.startsWith('carviewer')) await p.waitForFunction(()=>window.__CARVIEW_DEBUG__?.info().frames,null,{timeout:16000})
    else if(!missing) await p.waitForFunction(()=>window.__ER_DEBUG__?.snapshot().model,null,{timeout:16000})
    else await p.waitForFunction(()=>document.body.innerText.includes('赛车资源加载失败'),null,{timeout:8000})
    return Date.now()-t
  }
  async function shot(id,delay=110) {
    await wait(delay)
    const data=await p.screenshot({path:join(out,id+'.jpg'),quality:93})
    assert(data.length>10000)
    results.images[id]=await p.evaluate(()=>window.__ER_DEBUG__?.snapshot() || window.__SHOWROOM_DEBUG__?.info() || window.__CARVIEW_DEBUG__?.info() || document.body.innerText.slice(0,300))
    console.log(id)
  }
  const snap=()=>p.evaluate(()=>window.__ER_DEBUG__.snapshot())
  const driveUntil=(fn,timeout=7500)=>p.waitForFunction(fn,null,{timeout})
  const press=key=>p.keyboard.press(key)
  const kd=key=>p.keyboard.down(key)
  const ku=key=>p.keyboard.up(key)
  await open('carviewer.html')
  await shot('review',350)
  for (const kind of ['menu','garage']) {
    await open('showroom.html?mode='+kind)
    await shot(kind,780)
    const m=results.images[kind].model
    assert.equal(m.source,'ER-008 GT')
    assert.equal(m.triangles,results.images.review.triangles)
    assert.equal(m.wheelPivots,4)
    if (kind==='garage') {
      await p.locator('.car-card[data-car="speedster"] .cc-name').click()
      await shot('garage-red',520)
      assert.notEqual(results.images['garage-red'].model.paint,m.paint)
    }
  }
  const race='index.html?level=1&debug=1&music=0&sound=0'
  results.bootMs=await open(race)
  results.gpu=await p.evaluate(()=>{
    const gl=document.querySelector('#game-root canvas').getContext('webgl2')
    return [gl.getParameter(gl.VERSION),gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)]
  })
  await shot('grid',600)
  const ref=results.images.grid.model
  assert.equal(ref.source,'ER-008 GT')
  assert.equal(ref.triangles,results.images.review.triangles)
  assert.equal(ref.paint,results.images.menu.model.paint)
  results.tests.allEntrances='PASS'
  await driveUntil(()=>window.__ER_DEBUG__.snapshot().racing.phase==='racing')
  await kd('w')
  await driveUntil(()=>window.__ER_DEBUG__.snapshot().racing.vehicle.speedKmh>86)
  await shot('chase')
  assert.notEqual(results.images.chase.model.spin,0)
  assert(results.images.chase.racing.vehicle.s>45)
  results.tests.throttleAndRoll='PASS'
  await press('c')
  await shot('cockpit',340)
  const fp=results.images.cockpit
  assert.equal(fp.model.dashKmh,fp.racing.vehicle.speedKmh)
  assert(fp.racing.camera==='cockpit' && fp.model.cockpit && !fp.model.exteriorVisible && !fp.model.wheelsVisible)
  await press('c')
  await ku('w')
  await kd('s')
  await kd('d')
  await driveUntil(()=>window.__ER_DEBUG__.snapshot().racing.vehicle.drifting)
  await shot('drift',220)
  const drift=results.images.drift
  assert(drift.racing.camera==='chase' && drift.model.wheelsVisible && drift.model.exteriorVisible)
  assert(drift.model.steer<0 && drift.model.brakeIntensity>ref.brakeIntensity && drift.racing.vehicle.drifting)
  await ku('s')
  await kd('w')
  await driveUntil(()=>window.__ER_DEBUG__.snapshot().racing.vehicle.wallContact)
  await shot('guard',30)
  await ku('w')
  await ku('d')
  assert(Math.abs((await snap()).racing.vehicle.d)<=6.46)
  results.tests.camerasDriftSteerBrakeCollision='PASS'
  await press('r')
  await shot('reset',220)
  const reset=await snap()
  assert(reset.racing.resets>0 && Math.abs(reset.racing.vehicle.d)<.01 && reset.racing.vehicle.speedKmh===0)
  await kd('s')
  await driveUntil(()=>window.__ER_DEBUG__.snapshot().racing.vehicle.reversing)
  results.reverse=(await snap()).racing.vehicle
  await ku('s')
  await press('r')
  results.tests.resetAndReverse='PASS'
  const cdp=await context.newCDPSession(p)
  const buttons=await p.evaluate(()=>Object.fromEntries(Array.from(document.querySelectorAll('[data-hold]')).map(n=>{
    const r=n.getBoundingClientRect()
    return [n.dataset.hold,{x:r.x+r.width/2,y:r.y+r.height/2}]
  })))
  const touch=(type,...keys)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:keys.map((key,id)=>({...buttons[key],id}))})
  await touch('touchStart','throttle','left')
  await driveUntil(()=>{const s=window.__ER_DEBUG__.snapshot();return s.model.steer>.1 && s.racing.vehicle.speedKmh>15})
  await shot('touch',50)
  await touch('touchEnd')
  await press('r')
  await press('Escape')
  await shot('pause')
  assert((await snap()).paused)
  await p.click('#btn-resume')
  await driveUntil(()=>!window.__ER_DEBUG__.snapshot().paused)
  results.tests.desktopMultitouchPause='PASS'
  // Drive the entire straight with real throttle input. No teleport or forceFinish.
  await kd('w')
  await driveUntil(()=>window.__ER_DEBUG__.snapshot().racing.checkpointPassed>=2,21000)
  await shot('high-speed')
  await driveUntil(()=>window.__ER_DEBUG__.snapshot().racing.finished,23000)
  await ku('w')
  await shot('result',580)
  const finish=results.images.result.racing
  assert.equal(finish.checkpointPassed,4)
  assert(!finish.failReason && finish.vehicle.s>=finish.finishS)
  results.tests.finish='PASS'
  for(const level of [2,3,4,5]){
    await open('index.html?level='+level+'&debug=1&music=0&sound=0&quality=low')
    await wait(200)
    const state=await snap()
    assert.equal(state.model.triangles,ref.triangles)
    assert.equal(state.display.shadows,false)
    results['level'+level]=[state.racing.kind,state.display]
  }
  results.tests.otherTrackBoot='PASS'
  missing=true
  await p.route('**/carconcept-data.js',r=>r.abort())
  await open(race)
  await shot('missing')
  assert(!await p.evaluate(()=>!!window.__ER_DEBUG__))
  results.tests.noToyFallback='PASS'
  assert.deepEqual(results.errors,[])
  results.tests.console='PASS'
  console.log(results.tests)
} catch(e) {
  results.tests.suite='FAIL'
  results.errors.push(e.message)
  console.log(results.errors)
  throw e
} finally {
  writeFileSync(join(out,'results.json'),JSON.stringify(results,null,2)+'\n')
  await browser.close()
}
