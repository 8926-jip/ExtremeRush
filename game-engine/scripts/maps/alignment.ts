import {strict as assert} from 'node:assert'
import {courses} from '../../src/maps/Catalog'
import {CoursePath} from '../../src/maps/CoursePath'
import {motion,isDeck} from '../../src/maps/Motion'
import {neutral} from '../../src/maps/Survey'
import {dimensions} from '../../src/vehicle/GTDimensions'

export function check(id:string){
  const path=new CoursePath(courses.find(c=>c.level.id===id)!)
  const {spec,devices,forks}=path.course
  const tests:Record<string,string>={}
  const sample=(s:number,lane:0|1,t:number,d=0)=>{
    path.restore(s,lane)
    const p=path.pointAt(s,d,lane,t)
    const q=path.query(p.x,p.z,s,t,dimensions.collisionHalfWidth)
    return {p,q}
  }
  let checks=0,deckTests=0,grounded=0,gaps=0,guards=0
  let error=0,minWidth=Infinity
  for(let s=spec.spawnS;s<=spec.finishS;s+=1){
    for(const lane of [0,1] as const){
      if(lane&&!path.fork(s))continue
      const w=path.section(s,lane)
      const {p,q}=sample(s,lane,0)
      checks++
      minWidth=Math.min(minWidth,w.half*2)
      assert(Math.abs(p.y-w.y)<.0001)
      // Projection at exact span boundaries may round to the previous surface by a few ulps.
      if(path.fork(s)!==path.fork(s-.01)||w.gap!==path.section(s-.01,lane).gap||
        devices.some(d=>isDeck(d)&&Math.abs(s-d.s)===d.length/2))continue
      if(w.gap){assert(q.support===null);gaps++;continue}
      grounded++
      const delta=Math.abs(p.y-(q.support??Infinity))
      assert(delta<.11,'Unexpected surface at '+s+' / '+lane+' '+delta)
      error=Math.max(error,delta)
      if(s%31===0)for(const j of [-1,1]){
        if(j<0?!w.left:!w.right)continue
        const probe=sample(s,lane,0,j*(w.half+.7)).q
        assert(probe.wallSide===(j<0?'left':'right'),'Missing guard '+s)
        assert(probe.support!==null)
        guards++
      }
    }
  }
  tests.centerlineAndRails='PASS'
  const decks=[]
  for(const d of devices.filter(isDeck)){
    const origin=neutral(path,d.s,d.lane)
    let maxErr=0,width=[Infinity,0]
    for(let i=0;i<40;i++){
      const t=i*d.period/40,m=motion(d,t),next=motion(d,t+d.period)
      for(const key of ['x','y','vx','deckHalf'] as const)assert(Math.abs(m[key]-next[key])<.00001)
      width=[Math.min(width[0],2*m.deckHalf),Math.max(width[1],2*m.deckHalf)]
      for(const z of [-d.length/2+.25,0,d.length/2-.25]){
        const s=d.s+z
        const {p,q}=sample(s,d.lane,t)
        const cx=origin.x+origin.rightX*m.x+origin.rightZ*z,cz=origin.z+origin.rightZ*m.x-origin.rightX*z
        const delta=Math.hypot(cx-p.x,cz-p.z,origin.y+m.y-p.y)
        assert(delta<.005,'Rig out of alignment '+d.s+' '+delta)
        assert(q.support!==null&&Math.abs(q.support-p.y)<.001)
        assert(Math.abs(q.carryX-p.rightX*m.vx)<.001&&Math.abs(q.carryZ-p.rightZ*m.vx)<.001)
        for(const sign of [-1,1]){
          assert(sample(s,d.lane,t,sign*(m.deckHalf-.1)).q.support!==null)
          assert(sample(s,d.lane,t,sign*(m.deckHalf+.1)).q.support===null)
        }
        maxErr=Math.max(maxErr,delta)
        deckTests++
      }
    }
    decks.push({s:d.s,type:d.kind,lane:d.lane,width,maxErr:+maxErr.toFixed(7)})
  }
  if(decks.length)tests.deckTransformsAndBoundaries='PASS'
  for(const f of forks){
    for(const station of [f.start,f.end]){
      const outside=path.section(station+(station===f.start?-.001:.001))
      const inside=station+(station===f.start?.001:-.001)
      const a=path.section(inside,0),b=path.section(inside,1)
      assert(Math.abs(Math.abs(a.center-b.center)-a.half-b.half)<.001)
      assert(Math.abs(a.half+b.half-outside.half)<.001)
      assert(Math.abs(a.y-outside.y)<.01 && Math.abs(b.y-outside.y)<.01)
    }
  }
  tests.sharedForkRims='PASS'
  for(const s of [spec.spawnS,...spec.checkpointsS,spec.finishS]){
    const {q}=sample(s,0,0)
    assert(q.support!==null&&q.wallSide===null&&!path.fork(s))
    assert(!devices.some(d=>Math.abs(s-d.s)<d.length*.5+14))
    assert(!path.course.traffic.some(c=>s>=c.start-10&&s<=c.end+10&&c.lanes.some(d=>Math.abs(d)<dimensions.collisionHalfWidth+.97+.3)))
  }
  tests.safeSpawnCheckpointsFinish='PASS'
  return {id,checks,grounded,gaps,guards,deckTests,minWidthAtT0:+minWidth.toFixed(3),minDynamicWidth:decks.length?Math.min(...decks.map(i=>i.width[0])):null,maxProjectionError:+error.toFixed(5),decks,tests,android:'NOT TESTED'}
}
