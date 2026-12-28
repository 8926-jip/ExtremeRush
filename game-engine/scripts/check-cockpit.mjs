import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { strict as assert } from 'node:assert'
const save=process.argv.includes('--save')
const dest=fileURLToPath(new URL(save?'../../docs/evidence/er008_codex/cockpit/':'../../.tmp-verify/cockpit/',import.meta.url))
mkdirSync(dest,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',args:['--enable-gpu']})
const res={tests:{},shots:{},errors:[],android:'NOT TESTED'}
try {
  const p=await browser.newPage({viewport:{width:1440,height:810},hasTouch:true})
  p.on('console',m=>{if(m.type()==='error')res.errors.push(m.text().slice(0,200))})
  p.on('pageerror',e=>res.errors.push(e.message))
  const url=new URL('../../hybrid/html/game/index.html?debug=1&level=1&quality=high&sound=0&music=0',import.meta.url)
  await p.goto(url.href)
  const reach=async fn=>p.waitForFunction(fn,null,{timeout:20000})
  const read=()=>p.evaluate(()=>window.__ER_DEBUG__.snapshot())
  const shoot=async(id,delay=50)=>{
    await p.waitForTimeout(delay)
    const {model,racing,display}=await read()
    const {vehicle,camera,fx}=racing
    await p.screenshot({path:join(dest,id+'.jpg'),quality:95})
    res.shots[id]={model,vehicle,camera,fx,display}
    console.log(id,model.gear,vehicle.speedKmh,model.steer,model.rimAngle)
    if(camera==='cockpit'){
      assert.equal(fx.lines,0)
      assert.equal(fx.lineOpacity,0)
      assert.equal(display.post.radialBlur,0)
      assert.equal(model.dashKmh,vehicle.speedKmh)
      assert(!model.exteriorVisible&&!model.wheelsVisible)
      assert(Math.abs(model.steer*4.8-model.rimAngle)<.00001)
    }
    return model
  }
  await reach(()=>window.__ER_DEBUG__?.snapshot().display.frames>3)
  const toggle=()=>p.tap('[data-edge=camera]')
  await toggle()
  await reach(()=>window.__ER_DEBUG__.snapshot().racing.phase==='racing')
  await shoot('ready',1200)
  const down=k=>p.keyboard.down(k)
  const up=k=>p.keyboard.up(k)
  await down('a')
  await reach(()=>window.__ER_DEBUG__.snapshot().model.rimAngle>1.5)
  assert((await shoot('left')).steer>0)
  await up('a')
  await down('d')
  await reach(()=>window.__ER_DEBUG__.snapshot().model.rimAngle< -1.5)
  assert((await shoot('right')).steer<0)
  await up('d')
  await reach(()=>window.__ER_DEBUG__.snapshot().model.rimAngle===0)
  res.tests.steeringAndReturn='PASS'
  await down('s')
  await reach(()=>window.__ER_DEBUG__.snapshot().racing.vehicle.speedKmh>7)
  assert.equal((await shoot('reverse')).gear,'R')
  await up('s')
  await p.tap('[data-edge=reset]')
  await down('w')
  await reach(()=>window.__ER_DEBUG__.snapshot().racing.vehicle.speedKmh>100)
  assert.equal((await shoot('accelerating')).gear,'3')
  await reach(()=>window.__ER_DEBUG__.snapshot().racing.vehicle.speedKmh>182)
  assert.equal((await shoot('coast')).gear,'5')
  res.tests.dynamicDisplay='PASS'
  await p.setViewportSize({width:844,height:390})
  await shoot('wide',380)
  await toggle()
  const chase=await shoot('chase',430)
  assert(!chase.cockpit && chase.exteriorVisible && chase.wheelsVisible)
  await toggle()
  await shoot('resumed',430)
  await up('w')
  res.tests.cameras='PASS'
  assert(res.shots.chase.fx.lines>0 && res.shots.chase.fx.lineOpacity>0)
  assert(res.shots.chase.display.post.radialBlur>0)
  res.tests.speedEffects='PASS'
  url.searchParams.set('level','2')
  await p.goto(url.href)
  await reach(()=>window.__ER_DEBUG__?.snapshot().display.frames>3)
  await toggle()
  await reach(()=>window.__ER_DEBUG__.snapshot().racing.phase==='racing')
  await down('w')
  await reach(()=>window.__ER_DEBUG__.snapshot().racing.vehicle.s>100)
  await shoot('hill')
  await up('w')
  assert(res.shots.hill.vehicle.grade>.1 && res.shots.hill.camera==='cockpit')
  res.tests.climb='PASS'
  assert.deepEqual(res.errors,[])
  res.tests.console='PASS'
} catch(e) {
  res.errors.push(e.message)
  res.tests.suite='FAIL'
  throw e
} finally {
  await browser.close()
  writeFileSync(join(dest,'results.json'),JSON.stringify(res,null,2)+'\n')
}
