import { TrackModel } from '../track/TrackModel'
import type { TrackPoint, TrackQueryResult } from '../track/TrackModel'
import { contains, smooth, type Course, type Fork, type Lane } from './Course'
import { isDeck, motion } from './Motion'

export type Section = {
  center:number; slope:number; half:number; y:number; grade:number
  left:boolean; right:boolean; gap:boolean; carry:number
}
const smoothD=(x:number)=>x<=0||x>=1?0:6*x*(1-x)

// TrackModel still supplies the backbone and its station samples. Only the large maps
// project locally, so an elevated crossing can never snap a car to another storey.
export class CoursePath extends TrackModel {
  private active?: Fork
  private branch:Lane=0
  readonly passages:Array<{fork:string;lane:Lane}>=[]
  readonly decks
  private readonly widths:Float32Array

  constructor(readonly course:Course) {
    super(course.spec)
    this.decks=course.devices.filter(isDeck)
    this.widths=new Float32Array(this.samples.length)
    for(const p of this.samples)this.widths[p.index]=this.pieces[p.pieceIndex].halfWidth
    // Ease vertical transitions and lane widths on either side of every design node.
    for(let i=1;i<this.pieces.length;i++){
      const a=this.pieces[i-1], b=this.pieces[i]
      const span=Math.min(24,Math.floor(Math.min(a.length,b.length)/4))
      const ga=(a.spec.rise??0)/a.length, gb=(b.spec.rise??0)/b.length
      for(let j=Math.ceil((b.startS-span)/this.ds);j*this.ds<=b.startS+span;j++){
        const u=(j*this.ds-b.startS+span)/(2*span)
        this.samples[j].y=b.y0+span*((u*2-1)*ga+u*u*(gb-ga))
        this.widths[j]=a.halfWidth+(b.halfWidth-a.halfWidth)*smooth(u)
      }
    }
  }
  get lane(){return this.branch}
  fork(s:number){return this.course.forks.find(f=>contains(f,s))}
  restore(s:number,lane:Lane=0,restart=false){
    this.active=this.fork(s)
    this.branch=this.active?lane:0
    if(restart)this.passages.length=0
  }
  base(s:number,d=0){return super.pointAt(s,d)}
  // A common cross-section makes the fork rims meet exactly at both ends. Positive d
  // remains right of the direction of travel. Both ribbons have genuinely separate decks.
  section(s:number,lane:Lane=0,time=0):Section {
    s=Math.max(0,Math.min(this.totalLength,s))
    const i=Math.min(this.samples.length-2,Math.floor(s/this.ds)), t=s/this.ds-i
    const a=this.samples[i],b=this.samples[i+1]
    let y=a.y+(b.y-a.y)*t, grade=(b.y-a.y)/this.ds
    let half=this.widths[i]+(this.widths[i+1]-this.widths[i])*t
    const guard=this.pieces[a.pieceIndex].spec.guard
    let left=guard==='both'||guard==='left',right=guard==='both'||guard==='right'
    let center=0,slope=0,carry=0,gap=false
    const f=this.fork(s)
    if(f){
      const length=f.end-f.start
      const run=length*.34
      const u=Math.min(s-f.start,f.end-s)/run
      const w=smooth(u), dw=smoothD(u)*(s<(f.start+f.end)/2?1:-1)/run
      const sign=lane?f.side:-f.side
      const extra=lane?f.altOffset:f.mainOffset
      center=sign*((lane?6.5:4.5)+extra*w)
      slope=sign*extra*dw
      half=lane?4.5+.6*w:6.5+.9*w
      if(lane){ y+=w*f.altRise; grade+=dw*f.altRise }
    }
    for(const j of this.course.flights) {
      if(lane!==j.lane || s<j.lip-j.ramp||s>=j.lip+j.gap+156)continue
      const rel=s-j.lip
      if(rel<0){
        const u=(rel+j.ramp)/j.ramp
        // A short toe eases into a constant launch slope.
        const k=j.rise/(.9*j.ramp)
        y+=k*j.ramp*(u<.2?2.5*u*u:u-.1)
        grade+=k*Math.min(1,u*5)
      }else if(rel<j.gap){
        y+=j.rise-rel/j.gap*1.5
        gap=true
        left=right=false
      }else{
        const u=(rel-j.gap)/156
        y+=(j.rise-1.5)*(1-smooth(u))
        grade-=(j.rise-1.5)*smoothD(u)/156
      }
    }
    for(const d of this.decks){
      if(d.lane!==lane || s<d.s-d.length/2 || s>=d.s+d.length/2)continue
      const pose=motion(d,time)
      center+=pose.x
      y+=pose.y
      carry=pose.vx
      half=d.kind==='neck'?2.8:4.5
      left=right=false
    }
    return {center,slope,half,y,grade,left,right,gap,carry}
  }

  override pointAt(s:number,d=0,lane:Lane=0,time=0):TrackPoint{
    const r=this.section(s,lane,time)
    const p=super.pointAt(s,r.center+d)
    p.y=r.y
    p.heading-=Math.atan(r.slope)
    p.grade=r.grade/Math.hypot(1,r.slope)
    return p
  }

  // Smooth centre-line for route surveying, pace notes and the input-only regression driver.
  guide(s:number,lane:Lane=0) {
    const p=this.pointAt(s,0,lane)
    for(const f of this.course.forks){
      const delta=s<f.start?f.start-s:s>=f.end?s-f.end:-1
      if(delta<0||delta>=64)continue
      const center=f.side*(lane?6.5:-4.5)
      const u=1-delta/64
      p.x+=p.rightX*center*smooth(u)
      p.z+=p.rightZ*center*smooth(u)
      p.heading-=Math.atan(center*smoothD(u)*(s<f.start?1:-1)/64)
    }
    return p
  }

  override query(x:number,z:number,hint:number,time:number,bodyHalf:number):TrackQueryResult {
    const mid=Math.round(hint/this.ds)
    let s=hint,best=Infinity
    // At most 0.1 s per frame, including maximum upgrades and hammer impulses.
    for(let i=Math.max(0,mid-10),hi=Math.min(mid+10,this.samples.length-2);i<=hi;i++){
      const a=this.samples[i], b=this.samples[i+1]
      const vx=b.x-a.x,vz=b.z-a.z
      const t=Math.max(0,Math.min(1,((x-a.x)*vx+(z-a.z)*vz)/(vx*vx+vz*vz)))
      const dist=(x-a.x-vx*t)**2+(z-a.z-vz*t)**2
      if(dist<best){best=dist;s=a.s+(b.s-a.s)*t}
    }
    const p=super.pointAt(s)
    const offset=(x-p.x)*p.rightX+(z-p.z)*p.rightZ
    const f=this.fork(s)
    if(this.active!==f){
      this.active=f
      this.branch=f && offset*f.side>2?1:0
      if(f)this.passages.push({fork:f.label,lane:this.branch})
    }
    const r=this.section(s,this.branch,time)
    let d=offset-r.center
    const limit=r.half-.26-bodyHalf
    let wallSide:TrackQueryResult['wallSide']=null
    if(r.left&&d< -limit){d=-limit;wallSide='left'}
    if(r.right&&d> limit){d=limit;wallSide='right'}
    const support=!r.gap&&Math.abs(d)<=r.half?r.y:null
    const carry=support===null?0:r.carry
    return {s,d,y:r.y,support,wallSide,grade:r.grade/Math.hypot(1,r.slope),
      clampedX:wallSide?p.x+p.rightX*(r.center+d):x,
      clampedZ:wallSide?p.z+p.rightZ*(r.center+d):z,
      heading:p.heading-Math.atan(r.slope),carryX:p.rightX*carry,carryZ:p.rightZ*carry}
  }
}
