import {session,folder,store} from './browser.mjs'
import {strict as assert} from 'node:assert'
const id='iron-inferno'
const dir=folder(id,'mechanisms')
await session(id,dir,async({p,test,read,shot,warp})=>{
  test.method='Special tests use debug placement. Timing, motion, collision, gravity, recovery and keyboard throttle then run in the game loop.'
  await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.phase==='racing')
  const phase=async(kind,a,b)=>p.waitForFunction(([k,a,b])=>{
    const v=window.__ER_DEBUG__.snapshot().track.world.rigs.poses.find(r=>r.kind===k)
    return v&&v.cycle>=a&&v.cycle<=b
  },[kind,a,b],{timeout:12000})
  const wait=s=>p.waitForFunction(s=>window.__ER_DEBUG__.snapshot().racing.vehicle.s>s,s,{timeout:20000})
  const record=async(name,picture=true)=>{
    const q=await read()
    const {vehicle,simTime,falls,resets}=q.racing
    const {hits,poses}=q.track.world.rigs
    test.observations[name]={vehicle,simTime,falls,resets,hits,poses}
    if(picture)await shot(name)
    store(dir,test)
    return test.observations[name]
  }
  test.observations={}
  for(const [k,s,a,b] of [['gate',274,.84,.94],['slider',1418,.425,.459],['piston',5998,.84,.91],['lift',6708,.84,.94]]){
    const edge=k==='lift'?s-28:s
    await warp(edge-22)
    await phase(k,a,b)
    await record(k+'-closed')
    await warp(edge-7,0,76)
    await p.keyboard.down('w')
    await p.waitForFunction(k=>window.__ER_DEBUG__.snapshot().track.world.rigs.hits[k]>=1,k,{timeout:3500})
    const q=await record(k+'-hit')
    assert.equal(q.vehicle.speedKmh,0)
    assert(q.vehicle.s<edge-2)
    await wait(edge+1)
    const pass=await record(k+'-through')
    assert(pass.vehicle.grounded)
    await p.keyboard.up('w')
    test.tests[k]='PASS'
    console.log(k,q.vehicle.s,pass.vehicle.s)
  }
  await warp(4036)
  await phase('hammer',.988,1)
  await record('hammer-across')
  await phase('hammer',.225,.255)
  await record('hammer-window')
  await phase('hammer',.165,.18)
  await warp(4055,5.3,148)
  await p.keyboard.down('w')
  await wait(4081)
  await p.keyboard.up('w')
  const clear=await record('hammer-clean',false)
  assert.equal(clear.hits.hammer,undefined)
  test.tests.hammerWindow='PASS'
  await warp(4051)
  await phase('hammer',.88,.913)
  await warp(4056,0,106)
  await p.keyboard.down('w')
  await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().track.world.rigs.hits.hammer>0,null,{timeout:3200})
  const h=await record('hammer-hit')
  await p.waitForTimeout(280)
  const h2=await record('hammer-push')
  await p.keyboard.up('w')
  assert(h.vehicle.speedKmh<90)
  assert(h2.poses.find(d=>d.kind==='hammer'&&d.s===4068)?.recoil>3)
  assert(Math.abs(h2.vehicle.d)>.15||h2.vehicle.speedKmh<80)
  test.tests.hammerImpact='PASS'
  for(const [k,s] of [['lift',6708],['shuttle',7940]]){
    await warp(s)
    await phase(k,.205,.255)
    const a=await record(k+'-a')
    await phase(k,.724,.764)
    const b=await record(k+'-b')
    assert(a.vehicle.grounded&&b.vehicle.grounded)
    assert(Math.abs(a.vehicle.s-b.vehicle.s)<.05)
    if(k==='lift'){
      await phase(k,.32,.42)
      const high=await record(k+'-up')
      await phase(k,.89,.98)
      const low=await record(k+'-down')
      assert(Math.abs(high.vehicle.y-low.vehicle.y-3.8)<.04)
    }else{
      assert(Math.abs(b.vehicle.d-a.vehicle.d)<.22)
      assert(Math.hypot(b.vehicle.x-a.vehicle.x,b.vehicle.z-a.vehicle.z)>8.05)
    }
    test.tests[k+'Carry']='PASS'
    console.log(k,'carry')
  }
  await warp(8078)
  await phase('neck',.31,.42)
  await record('neck-wide')
  await phase('neck',.83,.94)
  await record('neck-retracted')
  await phase('neck',.37,.56)
  await warp(8125,3.95)
  const balanced=await record('neck-edge')
  assert(balanced.vehicle.grounded)
  await p.waitForFunction(()=>!window.__ER_DEBUG__.snapshot().racing.vehicle.grounded)
  await p.waitForTimeout(360)
  await record('neck-fall')
  await p.waitForFunction(n=>window.__ER_DEBUG__.snapshot().racing.falls>n,balanced.falls)
  const reset=await record('neck-recovered')
  assert.equal(reset.vehicle.s,test.initial.track.spawnS)
  assert(reset.vehicle.grounded)
  test.tests.neck='PASS'
  await warp(7935)
  await p.tap('[data-edge=pause]')
  const before=await record('hold',false)
  await p.waitForTimeout(680)
  const after=await record('held',false)
  assert.deepEqual(before.poses,after.poses)
  assert.deepEqual(before.vehicle,after.vehicle)
  await p.tap('#btn-resume')
  await p.waitForTimeout(320)
  assert.notDeepEqual(before.poses,(await record('resumed',false)).poses)
  test.tests.pauseClock='PASS'
})
