import {session,folder,store} from './browser.mjs'
import {strict as assert} from 'node:assert'
const id='coast-rush',dir=folder(id,'traffic')
await session(id,dir,async({p,shot,read,test,warp})=>{
  test.method='Special test. Debug placement behind a moving car, then normal throttle, steering and contact. Separate portal inspection at 2 m intervals.'
  const visible=()=>p.evaluate(()=>window.__ER_DEBUG__.snapshot().track.world.fleet.visible)
  await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.phase==='racing')
  const events=test.events={}
  const capture=async(tag,car)=>{
    const q=await read(),v=q.racing.vehicle,f=q.track.world.fleet,other=f.visible.find(x=>x.id===car.id)
    assert(other)
    const o=events[tag]={vehicle:v,car:other,hits:q.track.world.rigs.hits.traffic||0,dt:f.time,ds:+(v.s-other.s).toFixed(3)}
    await shot(tag)
    store(dir,test)
    return o
  }
  await warp(5930)
  await p.waitForTimeout(270)
  const car=(await visible()).find(v=>v.s>6000&&v.s<6290&&v.d>0)||(await visible()).find(v=>v.s>6000&&v.s<6330)
  assert(car)
  await warp(car.s-31,car.d,145)
  await p.keyboard.down('w')
  await capture('closing',car)
  await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().track.world.rigs.hits.traffic>0,null,{timeout:6500})
  const hit=await capture('bumper',car)
  assert(Math.abs(hit.ds+4.65)<.13)
  assert(Math.abs(hit.vehicle.speedKmh-car.kph)<1.3)
  await p.waitForTimeout(930)
  const hold=await capture('following',car)
  assert.equal(hold.hits,hit.hits)
  assert(Math.abs(hold.ds+4.65)<.15)
  test.tests.followAndLimit='PASS'
  // Keep the standard steering feedback active. The controller sends keyboard events only.
  await p.evaluate(()=>{
    const pressed={}
    const key=(code,down)=>{
      if(!!pressed[code]===down)return
      pressed[code]=down
      window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}))
    }
    window.passing=true
    function move(){
      const {vehicle:v}=window.__ER_DEBUG__.snapshot().racing
      const delta=v.d-v.heading*16-v.steerAngle*3.1
      key('KeyA',window.passing&&delta>.09)
      key('KeyD',window.passing&&delta<-.09)
      if(window.passing)requestAnimationFrame(move)
    }
    requestAnimationFrame(move)
  })
  await p.waitForFunction(id=>{
    const q=window.__ER_DEBUG__.snapshot(),c=q.track.world.fleet.visible.find(v=>v.id===id)
    return c&&q.racing.vehicle.s>c.s+8
  },car.id,{timeout:13000})
  const pass=await capture('pass',car)
  await p.evaluate(()=>{window.passing=false})
  await p.keyboard.up('w')
  assert(pass.ds>8&&!pass.vehicle.wallContact&&pass.vehicle.grounded)
  assert.equal(pass.hits,hit.hits)
  test.tests.steerAndOvertake='PASS'
  await warp(6710)
  await p.waitForTimeout(110)
  await p.tap('[data-edge=pause]')
  const still=await visible()
  await p.waitForTimeout(480)
  assert.deepEqual(await visible(),still)
  await p.tap('#btn-resume')
  await p.waitForTimeout(350)
  assert.notDeepEqual(await visible(),still)
  test.tests.pauseResume='PASS'
  test.bore=await p.evaluate(async()=>{
    const api=window.__ER_DEBUG__,rows=[]
    for(const [a,b] of [[4516,4540],[4880,4904],[7524,7648],[9060,9168]]){
      for(let s=a;s<=b;s+=2){
        api.teleport(s,0,0)
        await new Promise(requestAnimationFrame)
        const q=api.snapshot()
        rows.push([s,q.racing.vehicle.y,q.racing.vehicle.grounded,q.racing.vehicle.d])
      }
    }
    return rows
  })
  assert(test.bore.every(row=>row[2]&&Math.abs(row[3])<.2))
  assert(test.bore.filter(row=>[7540,9152].includes(row[0])).every(row=>row[1]>4))
  test.tests.portalSupport='PASS'
  for(const s of [7510,7542,7618,8444,9088,9148,9170]){
    await warp(s)
    await p.waitForTimeout(200)
    await shot('tube-'+s)
  }
  await p.tap('[data-edge=reset]')
  await p.waitForTimeout(370)
  const end=await read()
  assert(end.racing.vehicle.s===32&&end.racing.vehicle.grounded)
  test.tests.recovery='PASS'
})
