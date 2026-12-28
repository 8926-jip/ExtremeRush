import { bundle } from './bundle.mjs'
import { folder,session,store,arg } from './browser.mjs'
import { strict as assert } from 'node:assert'

const id=process.argv[2]
const driver=await bundle('driver.ts',true)
const lane=Number(arg('lane','0')),tour=!process.argv.includes('--fast')
const second=Number(arg('second',String(lane)))
assert([0,1].includes(lane)&&[0,1].includes(second))
const quality=arg('quality','high')
const dir=folder(id,arg('folder',lane?'alternate':'drive'))
const summary=items=>{
  const a=items.slice().sort((a,b)=>a-b)
  const q=p=>+(a[Math.floor(p*(a.length-1))]||0).toFixed(2)
  return {min:q(0),p50:q(.5),p95:q(.95),p99:q(.99),max:q(1)}
}
await session(id,dir,async({p,read,test,shot})=>{
  test.method='Real-time keyboard events from a course follower. No warp, forced result, clock change or game state writes.'
  test.pace=tour?'conservative':'fast'
  test.lane=lane
  test.choices=[lane,second]
  const session=await p.context().newCDPSession(p)
  const heap=async()=>{const h=await session.send('Runtime.getHeapUsage')
    return {usedMiB:+(h.usedSize/1048576).toFixed(2),backingMiB:+(h.backingStorageSize/1048576).toFixed(2)}}
  test.heapStart=await heap()
  await p.addScriptTag({content:driver})
  await p.evaluate(([id,l,t,b])=>window.MapTest.start(id,l,t,b),[id,lane,tour,second])
  await shot('start')
  test.shots={}
  let last=-1,flying=false,dead=Date.now(),previous=0
  const special=new Set()
  for(;;){
    await p.waitForTimeout(260)
    const {racing:r,track}=await read()
    const s=r.vehicle.s,w=track.world
    if(s>previous+10){previous=s;dead=Date.now()}
    if(Date.now()-dead>45000)throw Error('No progress at '+s)
    if(r.finished||r.failReason)break
    if(r.phase!=='racing')continue
    const tag=Math.floor((s-32)/1000)
    const isFlight=!r.vehicle.grounded
    const feature=w.region.hint
    let photo=''
    if(tag>last&&s>100){last=tag;photo='km-'+String(tag).padStart(2,'0')}
    if(w.lane&&!special.has(w.passages.length)){special.add(w.passages.length);photo='branch-'+w.passages.length}
    if(isFlight&&!flying)photo='air-'+Math.floor(s)
    flying=isFlight
    if(photo){
      test.shots[photo]={time:r.raceTime,s,zone:w.region.zone,kmh:r.vehicle.speedKmh,hint:feature}
      await shot(photo)
      test.last={racing:r,world:w}
      store(dir,test)
      console.log(photo,r.raceTime,s,r.checkpointPassed,w.region.zone,r.falls)
    }
  }
  await p.waitForFunction(()=>window.driveLog.done)
  const {dt,samples,changes,flights,elapsed}=await p.evaluate(()=>window.driveLog)
  const final=await read()
  await p.waitForTimeout(620)
  await shot('finish')
  store(dir,samples,'telemetry.json')
  delete test.last
  test.final=final
  test.timing={wallSeconds:+elapsed.toFixed(2),frames:dt.length,interval:summary(dt),
    averageFPS:+(dt.length*1000/dt.reduce((a,b)=>a+b,0)).toFixed(2),over50ms:dt.filter(x=>x>50).length}
  test.distributions={}
  for(const k of ['calls','triangles','textures','geometries','programs','active','geometryMiB','heapMiB'])
    test.distributions[k]=summary(samples.map(s=>s[k]))
  test.changes=changes
  test.flights=flights
  test.heapEnd=await heap()
  await session.send('HeapProfiler.collectGarbage')
  test.heapAfterGC=await heap()
  console.log(final.racing.raceTime,final.track.world.passages,test.timing)
  assert(final.racing.finished && !final.racing.failReason)
  assert.equal(final.racing.checkpointPassed,final.racing.checkpointTotal)
  assert.equal(changes.length,final.track.world.region.total)
  assert(!final.racing.resets)
  test.tests.completeRun='PASS'
  assert.equal(final.track.world.passages.length,2)
  assert(final.track.world.passages.every((f,i)=>f.lane===test.choices[i]))
  test.tests.routeChoice='PASS'
  assert.equal(final.display.frames,(await read()).display.frames)
  test.tests.idle='PASS'
},quality)
