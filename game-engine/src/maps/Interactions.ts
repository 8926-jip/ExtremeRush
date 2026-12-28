import type { VehiclePhysics,VehicleState } from '../vehicle/VehiclePhysics'
import { dimensions } from '../vehicle/GTDimensions'
import type { CoursePath } from './CoursePath'
import {smooth, type Device, type DeviceKind} from './Course'
import { motion } from './Motion'

const half=dimensions.length*.5
const width=dimensions.collisionHalfWidth
export interface TrafficCar { s:number; d:number; speed:number; id:number; onRoad:boolean }
export type Contact = DeviceKind | 'traffic'

/** Scene-side movable colliders. VehiclePhysics and its integration constants are unchanged. */
export class Interactions {
  readonly hits:Partial<Record<Contact,number>>={}
  readonly traffic:TrafficCar[]=[]
  private touching?:Device|TrafficCar
  private struck=-10
  private impactHammer?:Device
  // Hydraulic return after contact. The whole head clears the car during the existing cooldown.
  recoil(device:Device,t:number){
    if(device!==this.impactHammer)return 0
    const dt=t-this.struck
    return 3.48*smooth(dt/.065)*smooth((1.05-dt)/.25)
  }
  private readonly fleet
  private recent?:Contact
  private lastCar?:TrafficCar
  private latched?:Device
  private readonly nearby:Device[]=[]
  private centre=Infinity
  private elapsed=0
  private samples=0
  private slowest=0
  constructor(readonly path:CoursePath){
    this.fleet=path.course.traffic.flatMap((v,i)=>
      Array.from({length:v.count},(_,n)=>{
        const seed=((v.seed+13*n)*48271%2147)/2147
        const lane=n%v.lanes.length
        const car:TrafficCar={s:0,d:v.lanes[lane],speed:[23.5,17.1,20.4,15.9][lane%4],id:i*1000+n,onRoad:false}
        this.traffic.push(car)
        return {v,car,initial:(n+.18+seed*.45)/v.count}
      }))
  }
  reset(){
    this.touching=undefined
    this.lastCar=undefined
    this.struck=-10
    this.impactHammer=undefined
    this.recent=undefined
    this.latched=undefined
    this.centre=Infinity
    for(const k of Object.keys(this.hits))delete this.hits[k as Contact]
  }
  positionCars(time:number){
    for(const {v,car,initial} of this.fleet) {
      const span=v.end-v.start
      car.s=v.start+(initial*span+time*car.speed)%span
      car.onRoad=car.s>v.start+3 && car.s<v.end-3
    }
  }
  private stop(st:VehicleState,limit:number,time:number,velocity=0) {
    const p=this.path.pointAt(limit,st.d,this.path.lane,time)
    st.s=limit
    st.x=p.x
    st.z=p.z
    st.y=p.y
    st.grade=p.grade
    st.speed=velocity
    st.verticalVelocity=0
    st.grounded=true
  }
  private impact(object:Device|TrafficCar,kind:Contact){
    if(this.touching===object || object===this.latched||object===this.lastCar)return
    if(!('kind' in object))this.lastCar=object
    if('kind' in object && kind!=='hammer')this.latched=object
    this.touching=object
    this.hits[kind]=(this.hits[kind]??0)+1
    this.recent=kind
    return kind
  }
  update(physics:VehiclePhysics,prev:number,time:number,dt:number):Contact|undefined {
    const start=performance.now()
    this.positionCars(time)
    const result=this.resolve(physics,prev,time,dt)
    const ms=performance.now()-start
    this.elapsed+=ms
    this.slowest=Math.max(ms,this.slowest)
    this.samples++
    return result
  }
  private resolve(physics:VehiclePhysics,prev:number,time:number,dt:number):Contact|undefined{
    const st=physics.state
    if(this.latched && Math.abs(st.s-this.latched.s)>this.latched.length/2+6)this.latched=undefined
    if(Math.abs(this.centre-st.s)>32){
      this.centre=st.s
      this.nearby.length=0
      for(const d of this.path.course.devices)if(Math.abs(d.s-st.s)<80+d.length/2)this.nearby.push(d)
    }
    for(const d of this.nearby){
      if(d.lane!==this.path.lane||Math.abs(st.s-d.s)>d.length/2+19)continue
      const pos=motion(d,time)
      if(d.kind==='lift'){
        // Never allow the standard road snap to step through a raised deck lip.
        if(Math.abs(pos.y)<.16)continue
        for(const edge of [d.s-d.length/2,d.s+d.length/2]){
          const forward=prev<edge
          const stop=edge+(forward?-half:half)
          if(forward?st.s>stop && st.s>prev:st.s<stop && st.s<prev){
            this.stop(st,stop,time)
            return this.impact(d,'lift')
          }
        }
        continue
      }
      if(d.kind==='neck'||d.kind==='shuttle'||!st.grounded)continue
      if(d.kind==='hammer'){
        // Sweep a full steel shaft and each weighted head in the same local axes as the rig.
        if(this.impactHammer===d&&time-this.struck<1.05)continue
        const steps=Math.max(1,Math.ceil(Math.abs(st.s-prev)+dt*70))
        for(let i=0;i<=steps;i++){
          const u=i/steps
          const angle=pos.angle-(1-u)*dt*2*Math.PI/d.period*d.side
          const x=st.d, z=d.s-(prev+(st.s-prev)*u)
          const c=Math.cos(angle),sn=Math.sin(angle)
          const along=Math.abs(c*x-sn*z), cross=Math.abs(sn*x+c*z)
          const clear=Math.abs(sn)*width+Math.abs(c)*half
          if((Math.hypot(x,z)<half+1) || (along<8.4 && cross<clear+.23) || (Math.abs(along-8.2)<2.5 && cross<clear+1)){
            const p=this.path.pointAt(st.s,0,d.lane)
            const sign=(c*x-sn*z<0?-1:1)*d.side
            const pushD=-sn*sign*21,pushS=c*sign*21
            physics.applyKnock(p.rightX*pushD+p.rightZ*pushS,p.rightZ*pushD-p.rightX*pushS)
            st.speed*=.62
            this.impactHammer=d
            this.struck=time
            return this.impact(d,'hammer')
          }
        }
        continue
      }
      const margin=d.length/2+half
      if(Math.min(prev,st.s)>d.s+margin||Math.max(prev,st.s)<d.s-margin)continue
      const blocked=d.kind==='gate'?pos.y<dimensions.height:
        d.kind==='piston'?d.side*st.d+width>this.path.section(d.s,d.lane).half-pos.extension:
        Math.abs(st.d-pos.x)<width+2.3
      if(!blocked)continue
      const back=prev<=d.s
      if((back&&st.s<prev)||(!back&&st.s>prev))continue
      this.stop(st,d.s+(back?-1:1)*(margin+.001),time)
      return this.impact(d,d.kind)
    }
    if(this.lastCar&&(Math.abs(st.s-this.lastCar.s)>half+4||this.path.lane))this.lastCar=undefined
    if(st.grounded && !this.path.lane && this.traffic.length){
      const alignment=this.path.pointAt(st.s)
      const guide=this.path.guide(st.s)
      const shift=(guide.x-alignment.x)*alignment.rightX+(guide.z-alignment.z)*alignment.rightZ
      if(this.lastCar&&Math.abs(st.d-this.lastCar.d-shift)>width+1.45)this.lastCar=undefined
      for(const car of this.traffic){
        if(!car.onRoad)continue
        const delta=st.s-car.s
        if(Math.abs(delta)>half+2.26||Math.abs(st.d-car.d-shift)>width+.97)continue
        const behind=prev<=car.s-car.speed*dt
        if(behind && st.speed<=car.speed || !behind && st.speed>=car.speed)continue
        this.stop(st,car.s+(behind?-1:1)*(half+2.27),time,car.speed)
        return this.impact(car,'traffic')
      }
    }
    this.touching=undefined
  }
  inspect(){
    return {hits:{...this.hits},last:this.recent,nearby:this.nearby.length,
      meanUpdateUs:this.samples?Math.round(this.elapsed*1000/this.samples):0,peakUpdateMs:+this.slowest.toFixed(2)}
  }
}
