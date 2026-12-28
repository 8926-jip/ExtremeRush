import type {CoursePath} from '../../src/maps/CoursePath'
import type {VehicleState} from '../../src/vehicle/VehiclePhysics'
import {motion} from '../../src/maps/Motion'

// Change the test driver's choice only on the shared deck between the two forks.
export function choice(path:CoursePath,s:number,first:0|1,second:0|1):0|1 {
  const [a,b]=path.course.forks
  return a && b && s>(a.end+b.start)/2 ? second : first
}

// Drives exclusively with the four held controls. It does not write the car pose,
// use the debug finish hook or advance simulation time.
export function drive(path:CoursePath,s:Pick<VehicleState,'s'|'x'|'z'|'heading'|'steerAngle'|'speed'|'grounded'>,
                      time:number,lane:0|1,touring:boolean) {
  const v=Math.max(s.speed,0),pos=s.s
  const c=path.course
  const L=10+v*.46
  const target=path.guide(pos+L,lane)
  const A=path.guide(pos,lane),B=path.guide(pos+40,lane),C=path.guide(pos+90,lane)
  const bend=Math.max(Math.abs(A.heading-B.heading)/40,Math.abs(B.heading-C.heading)/50)
  const cap=Math.sqrt(12.5/Math.max(bend,.001))
  const cruise=touring?(c.biome==='mill'?17.2:c.biome==='bay'?22.5:22.9):47
  let wanted=Math.min(cap,cruise)
  let offset=0
  for(const j of c.flights){
    if(j.lane===1&&!lane)continue
    if(pos>j.lip-201&&pos<j.lip+j.gap+50)wanted=48
  }
  // Aim at the arriving shuttle, then let the moving floor carry the car.
  for(const d of c.devices){
    if(d.lane===1&&!lane||Math.abs(d.s-pos)>d.length/2+145)continue
    const entry=d.s-d.length/2, exit=d.s+d.length/2
    if(d.kind==='shuttle'){
      const arrival=time+Math.max(0,entry-pos)/Math.max(12,v)
      const aligned=motion(d,arrival).x
      const planned=motion(d,0).x
      if(pos+L>=entry&&pos+L<exit)offset-=planned
      if(pos<entry-18)offset+=aligned*Math.max(0,1-(entry-18-pos)/65)
      else if(pos<exit)offset+=aligned*Math.min(1,(exit-pos)/18)
      if(pos>exit-15&&pos<exit+10)wanted=Math.min(wanted,21)
    }
    if(d.kind==='lift'||d.kind==='gate'){
      const reach=entry-pos-3
      if(reach>0 && reach<75 && motion(d,time+reach/Math.max(v,5)).open<.96)
        wanted=Math.min(wanted,Math.max(3,Math.sqrt(2*17*reach)))
    }
    if(d.kind==='piston'&&pos>entry-68&&pos<exit+5)
      offset-=d.side*4.3*Math.min(1,(pos-entry+68)/38,Math.max(0,(exit+20-pos)/18))
  }
  const dx=target.x+target.rightX*offset-s.x,dz=target.z+target.rightZ*offset-s.z
  const raw=Math.atan2(-dx,-dz)-s.heading
  const err=Math.atan2(Math.sin(raw),Math.cos(raw))
  const angle=Math.atan2(5.3*Math.sin(err),Math.max(5,Math.hypot(dx,dz)))
  const steer=Math.abs(angle)<.00095?0:Math.abs(s.steerAngle)>.002&&Math.sign(angle)===Math.sign(s.steerAngle)
    &&Math.abs(s.steerAngle)>Math.abs(angle)*1.35?0:Math.sign(angle)
  return {steer:s.grounded?steer:0,throttle:v<wanted-.25,brake:v>wanted+3}
}
