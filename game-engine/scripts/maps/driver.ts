import {drive,choice} from './pilot'
import {CoursePath} from '../../src/maps/CoursePath'
import {courses} from '../../src/maps/Catalog'

declare const window:any
export function start(id:string,lane:0|1,tour:boolean,second:0|1=lane) {
  const c=courses.find(v=>v.level.id===id)!
  const path=new CoursePath(c)
  const api=window.__ER_DEBUG__
  const pressed:Record<string,boolean>={}
  const key=(code:string,down:boolean)=>{
    if(!!pressed[code]===down)return
    pressed[code]=down
    window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}))
  }
  const log:any=window.driveLog={dt:[],samples:[],flights:[],changes:[],started:0,done:false}
  let before=0,last=0,flying=false,previous=''
  const frame=(t:number)=>{
    const snap=api.snapshot(),r=snap.racing,v=r.vehicle
    if(r.phase==='countdown'){requestAnimationFrame(frame);return}
    if(!log.started)log.started=performance.now()
    if(r.phase!=='racing'){
      for(const a of Object.keys(pressed))key(a,false)
      log.elapsed=(performance.now()-log.started)/1000
      log.done=true
      return
    }
    if(before)log.dt.push(t-before)
    before=t
    const cmd=drive(path,{...v,speed:v.speedKmh/3.6},r.simTime,choice(path,v.s,lane,second),tour)
    key('KeyW',cmd.throttle);key('KeyS',cmd.brake);key('KeyA',cmd.steer>0);key('KeyD',cmd.steer<0)
    const world=snap.track.world
    if(flying===v.grounded){
      log.flights.push([r.raceTime,v.s,v.y,v.speedKmh,v.grounded?'ground':'air'])
      flying=!v.grounded
    }
    if(world.region.zone!==previous){
      previous=world.region.zone
      log.changes.push([r.raceTime,v.s,previous])
    }
    if(t-last>=1000){
      last=t
      log.samples.push({t:r.raceTime,s:v.s,y:v.y,kmh:v.speedKmh,cp:r.checkpointPassed,
        calls:snap.display.drawCalls,triangles:snap.display.triangles,post:snap.display.post?.quality,
        ...snap.resources,active:world.stream.active,geometryMiB:world.stream.geometryMiB,heapMiB:Math.round((performance as any).memory?.usedJSHeapSize/104857.6)/10})
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
