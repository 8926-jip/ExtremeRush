import {drive,choice} from './pilot'
import { CoursePath } from '../../src/maps/CoursePath'
import { courses } from '../../src/maps/Catalog'
import {VehiclePhysics} from '../../src/vehicle/VehiclePhysics'
import {CARS} from '../../src/vehicle/Vehicles'
import {Interactions} from '../../src/maps/Interactions'
import {crossed,fell,mayFinish} from '../../src/maps/Rules'
import {DEFAULT_SPEC} from '../../src/vehicle/VehiclePhysics'

export function simulate(id:string,index:number,lane:0|1,hz:number,tour:boolean,second:0|1=lane){
  const c=courses.find(v=>v.level.id===id)!
  const path=new CoursePath(c)
  const act=new Interactions(path)
  const vehicle=new VehiclePhysics({...DEFAULT_SPEC,...CARS[index].base})
  const {spawnS,finishS,checkpointsS}=c.spec
  const p=path.pointAt(spawnS),dt=1/hz
  vehicle.resetTo(p.x,p.z,p.heading,p.y,spawnS,0,p.grade)
  const st=vehicle.state
  const regions=new Set()
  let cp=0,wallFrames=0,flights=0,top=0,time=0,stalled=0,maxOffset=0
  for(;time<c.level.timeLimit;time+=dt){
    const prev=st.s,ground=st.grounded
    const input=drive(path,st,time+3,choice(path,st.s,lane,second),tour)
    vehicle.step(dt,input,path,time+3)
    act.update(vehicle,prev,time+3,dt)
    if(st.wallContact)wallFrames++
    if(ground&&!st.grounded)flights++
    if(crossed(prev,st.s,checkpointsS[cp],st.grounded))cp++
    top=Math.max(top,st.speed)
    maxOffset=Math.max(maxOffset,Math.abs(st.d))
    regions.add(c.zones.find(z=>z.start<=st.s&&z.end>st.s)?.title)
    if(st.s-prev<.001)stalled+=dt
    else stalled=0
    if(stalled>14||fell(path,st.s,st.y)||st.s>=finishS)break
  }
  const passed=st.s>=finishS&&st.grounded&&mayFinish(c,cp)&&path.passages.length===c.forks.length&&path.passages.every((p,i)=>p.lane===(i===0?lane:second))
  return {car:CARS[index].id,hz,lane,tour,simSeconds:+time.toFixed(2),s:+st.s.toFixed(2),cp,regions:regions.size,
    maxOffset:+maxOffset.toFixed(2),wallFrames,flights,topKmh:Math.round(top*3.6),forks:path.passages.map(f=>f.lane).join('/'),
    hits:act.hits,d:+st.d.toFixed(2),result:passed?'PASS':'FAIL'}
}
