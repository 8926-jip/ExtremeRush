import { strict as assert } from 'node:assert'
import { RoadBook } from '../../src/maps/Course'
import { CoursePath } from '../../src/maps/CoursePath'
import { ChunkWindow } from '../../src/maps/ChunkWindow'
import { Interactions } from '../../src/maps/Interactions'
import { motion } from '../../src/maps/Motion'
import { recovery,crossed,mayFinish,fell } from '../../src/maps/Rules'
import { VehiclePhysics } from '../../src/vehicle/VehiclePhysics'
import { TrackModel } from '../../src/track/TrackModel'
import { TRACK_SPECS } from '../../src/track/levelSpecs'

// Synthetic fixture only. It has no game id or playable menu entry.
export function verify(){
  const results:Record<string,unknown>={tests:{},android:'NOT TESTED'}
  const pass=(name:string)=>(results.tests as Record<string,string>)[name]='PASS'
  const rb=new RoadBook('sky',{id:'fixture',name:'fixture',index:0,kind:'stunt',tagline:'',rankS:1,rankA:2,rankB:3,timeLimit:40,maxFalls:4},120)
  rb.zone('rift','test','TEST').road(240).cp().fork(820,1,'A','B',82,21,25)
    .cp(30).jump(200,18).road(500).cp().road(800,360,60)
  rb.device('gate',80).device('shuttle',200,4,0,1,38).device('lift',300,4,0,1,48).road(400)
  rb.zone('islands','test2','TEST2').road(10500)
  const c=rb.finish()
  const path=new CoursePath(c)
  const physics=new VehiclePhysics()
  const actions=new Interactions(path)
  const st=physics.state
  const warp=(s:number,d=0,v=0)=>{
    path.restore(s)
    const p=path.pointAt(s,d)
    physics.resetTo(p.x,p.z,p.heading,p.y,s,d,p.grade)
    st.speed=v
  }
  const step=(time:number)=>{const prev=st.s
    physics.step(1/60,{throttle:true,brake:false,steer:0},path,time)
    actions.update(physics,prev,time,1/60)}
  const {start,end}=c.forks[0]
  for(const lane of [0,1] as const){
    path.restore(start-1)
    let h=start-1
    for(let s=start;s<end+5;s++){
      const p=path.guide(s,lane),q=path.query(p.x,p.z,h,0,1.055)
      assert(Math.abs(s-q.s)<.01 && q.support!==null && Math.abs(q.y-p.y)<.01)
      if(s>start+2 && s<end-1)assert.equal(path.lane,lane)
      h=q.s
    }
    assert.equal(path.lane,0)
  }
  results.forks=path.passages.slice()
  pass('distinctRoadsMerge')
  const cp=c.spec.checkpointsS[0]
  assert.equal(recovery(c,1),cp)
  assert(!mayFinish(c,2)&&mayFinish(c,3))
  assert(crossed(cp-.5,cp+.5,cp,true)&&!crossed(cp-1,cp+1,cp,false))
  warp(cp)
  assert(!st.speed&&st.grounded)
  pass('recoveryAndSequence')
  const lip=c.flights[0].lip
  warp(lip-54,0,45)
  let air=0
  for(let i=0;i<170;i++){step(i/60);if(!st.grounded)air++}
  assert(st.s>lip+30&&st.grounded&&air>20)
  results.flightFrames=air
  warp(lip-3,0,4)
  for(let i=0;i<100 && !fell(path,st.s,st.y);i++)step(i/60)
  assert(fell(path,st.s,st.y))
  pass('actualLaunchLandingAndUnderspeedFall')
  const ring=path.pieces.find(x=>x.spec.turn)!
  for(const s of [ring.startS,ring.endS]){
    const p=path.pointAt(s)
    assert(Math.abs(path.query(p.x,p.z,s,0,1.055).s-s)<.01)
  }
  pass('overlappingStoreys')
  const [gate,shuttle,lift]=c.devices
  warp(gate.s-5,0,44)
  for(let i=0;i<24;i++)step(i/60)
  assert(st.s<gate.s&&actions.hits.gate===1)
  for(let i=24;i<165;i++)step(i/60)
  assert(st.s>gate.s+5)
  pass('gateHoldsUntilOpen')
  for(const d of [shuttle,lift]){
    const p=path.pointAt(d.s)
    const q=path.query(p.x,p.z,d.s,0,1.055)
    const m=motion(d,0)
    assert(Math.abs(q.carryX-p.rightX*m.vx)<.001)
    assert.equal(q.support,p.y)
    const rest=path.pointAt(d.s,0,0,d.period*.5)
    if(d===lift)assert(rest.y>p.y+3)
  }
  pass('movingSupports')
  const chunks=new ChunkWindow(path.totalLength,()=>({bytes:16,draws:1,dispose(){}}))
  for(let s=32;s<c.spec.finishS;s+=16){
    chunks.update(s)
    assert.equal(chunks.active.get(Math.floor(s/200))?.detail,'near')
    assert(chunks.active.size<=10)
  }
  chunks.update(cp,true)
  assert(chunks.active.has(1))
  chunks.dispose()
  const memory=chunks.inspect()
  assert(memory.built===memory.disposed&&memory.active===0)
  results.window=memory
  pass('boundedStreamingAndColdReset')
  for(const id of ['coast-straight','stunt-skyway','obstacle-foundry','highway-riviera','physics-canyon']){
    const orig=new TrackModel(TRACK_SPECS[id])
    const p=orig.pointAt(orig.spec.spawnS)
    assert(orig.query(p.x,p.z,orig.spec.spawnS,0,1.055).support!==null)
  }
  pass('legacySpawn')
  return results
}
