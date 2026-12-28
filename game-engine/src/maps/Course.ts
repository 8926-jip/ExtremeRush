import type { TrackSpec, PieceSpec } from '../track/TrackModel'
import type { LevelConfig } from '../gameplay/Levels'

export type Biome = 'sky' | 'mill' | 'bay'
export type District =
  'metropolis' | 'islands' | 'orbit' | 'rift' | 'launch' | 'stadium' |
  'yard' | 'rotors' | 'hammerworks' | 'furnace' | 'transfer' | 'assembly' |
  'marina' | 'express' | 'cliffs' | 'suspension' | 'subsea' | 'docks' | 'summit' | 'promenade'
export type Lane = 0 | 1
export type Span = { start: number; end: number }
export type Zone = Span & { key: District; title: string; code: string }
export type Structure = Span & { kind:'bridge'|'tunnel'|'ring'|'gallery'; name:string; lane:Lane }
export type Fork = Span & {
  label:string; main:string; side:-1|1; mainOffset:number; altOffset:number; altRise:number
}
export type Flight = { lip:number; gap:number; lane:Lane; ramp:number; rise:number }
export type DeviceKind = 'hammer'|'slider'|'piston'|'gate'|'lift'|'shuttle'|'neck'
export interface Device {
  kind:DeviceKind; s:number; length:number; period:number; phase:number; side:1|-1; lane:Lane
}
export interface Convoy extends Span { count:number; lanes:number[]; seed:number }
export interface Course {
  level:LevelConfig
  biome:Biome
  spec:TrackSpec
  zones:Zone[]
  structures:Structure[]
  forks:Fork[]
  flights:Flight[]
  devices:Device[]
  traffic:Convoy[]
}

export const contains=(span:Span,s:number) => s>=span.start && s<span.end
export const clamp01=(x:number) => Math.max(0,Math.min(1,x))
export function smooth(x:number) {
  const u=clamp01(x)
  return u*u*(3-2*u)
}
export function regionAt(c:Course,s:number) {
  return c.zones.find(z=>contains(z,s)) ?? c.zones[s<0?0:c.zones.length-1]
}

// All route coordinates are stations on the horizontal reference line in metres.
// The grid is at 32 m. Both the access apron and the run-out are excluded from surveys.
export class RoadBook {
  readonly data:Course
  private station=0
  private width:number
  constructor(biome:Biome,level:LevelConfig,baseY:number,halfWidth=10) {
    this.width=halfWidth
    this.data={biome,level,zones:[],structures:[],forks:[],flights:[],devices:[],traffic:[],
      spec:{kind:level.kind,baseY,defaultHalfWidth:halfWidth,pieces:[],spawnS:32,startLineS:44,
        finishS:0,fallY:baseY-100,checkpointsS:[],coins:[]}}
  }
  get s(){return this.station}
  zone(key:District,title:string,code:string) {
    this.data.zones.push({key,title,code,start:this.s,end:this.s})
    return this
  }
  road(length:number, degrees=0, rise=0, half=this.width, guard:PieceSpec['guard']='both'){
    if(!(length>0) || length%2 || half<2.5 || !this.data.zones.length) throw Error('Invalid road at '+this.s)
    this.data.spec.pieces.push({length,turn:degrees*Math.PI/180,rise,halfWidth:half,guard,guardInner:half-.26})
    this.station+=length
    this.data.zones[this.data.zones.length-1].end=this.s
    return this
  }
  // Relative placements make editing one district independent of the others.
  cp(ahead=0){
    this.data.spec.checkpointsS.push(this.s+ahead)
    return this
  }
  structure(kind:Structure['kind'],name:string,length:number,ahead=0,lane:Lane=0){
    this.data.structures.push({kind,name,start:this.s+ahead,end:this.s+ahead+length,lane})
    return this
  }
  fork(length:number,side:1|-1,main:string,label:string,mainOffset:number,altOffset:number,altRise:number){
    if(length<500 || length%2) throw Error('Fork needs a straight approach')
    this.data.forks.push({start:this.s+70,end:this.s+70+length,side,main,label,mainOffset,altOffset,altRise})
    return this.road(length+140,0,0,11)
  }
  // Vertical launch profile is applied to only the specified carriageway.
  jump(ahead:number,gap:number,lane:Lane=0,ramp=40,rise=9){
    this.data.flights.push({lip:this.s+ahead,gap,lane,ramp,rise})
    return this
  }
  device(kind:DeviceKind,ahead:number,period=5,phase=0,side:1|-1=1,length=4,lane:Lane=0){
    this.data.devices.push({kind,s:this.s+ahead,length,period,phase,side,lane})
    return this
  }
  cars(ahead:number,length:number,count:number,lanes:number[],seed:number){
    this.data.traffic.push({start:this.s+ahead,end:this.s+ahead+length,count,lanes,seed})
    return this
  }
  finish(){
    const c=this.data
    c.spec.finishS=this.s
    this.road(110)
    const points=c.spec.checkpointsS
    const sorted=(a:{s:number},b:{s:number})=>a.s-b.s
    c.devices.sort(sorted)
    c.flights.sort((a,b)=>a.lip-b.lip)
    c.structures.sort((a,b)=>a.start-b.start)
    for(const [i,s] of points.entries()){
      if(s<=(i?points[i-1]:c.spec.startLineS)||s>=c.spec.finishS||
        c.forks.some(f=>contains(f,s)) || c.devices.some(d=>Math.abs(s-d.s)<d.length/2+15) ||
        c.flights.some(j=>s>j.lip-j.ramp-50 && s<j.lip+j.gap+60))
        throw Error(c.level.id+' unsafe checkpoint at '+s)
    }
    for(const x of [...c.structures,...c.forks,...c.traffic]){
      if(x.start<0 || !(x.start<x.end) || x.end>=this.s)throw Error('Invalid span '+JSON.stringify(x))
    }
    for(const v of c.traffic){
      if(!v.lanes.length || v.lanes.some(n=>Math.abs(n)<2.35) || v.count<1 ||
        (v.end-v.start)/v.count<12)throw Error('Traffic overlaps the central recovery lane')
    }
    for(const j of c.flights){
      const fork=c.forks.find(f=>contains(f,j.lip))
      if((j.lane===1&&!fork)||j.lip-j.ramp<0||j.lip+j.gap+155>=this.s)
        throw Error('Invalid flight '+j.lip)
    }
    for(const d of c.devices){
      if(d.s-d.length/2<0||d.s+d.length/2>=this.s||d.period<=0)throw Error('Invalid device '+d.s)
    }
    // Sparse collectible racing line, clear of gaps and machinery.
    for(let s=162,i=0;s<c.spec.finishS-80;s+=246,i++){
      if(c.forks.some(f=>contains(f,s))||c.devices.some(d=>Math.abs(d.s-s)<d.length/2+18)||
         c.flights.some(j=>Math.abs(j.lip-s)<115))continue
      c.spec.coins!.push({s,d:[0,2.4,-2.4,0][i%4]})
    }
    return c
  }
}
