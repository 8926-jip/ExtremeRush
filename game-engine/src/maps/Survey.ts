import type { CoursePath } from './CoursePath'
import type { Lane } from './Course'
import { motion } from './Motion'
import { CHUNK } from './ChunkWindow'

const mm=(v:number)=>Math.round(v*1000)/1000
export function neutral(path:CoursePath,s:number,lane:Lane){
  const p=path.guide(s,lane)
  for(const d of path.decks){
    if(d.lane!==lane||s<d.s-d.length/2||s>=d.s+d.length/2)continue
    const {x,y}=motion(d,0)
    p.x-=x*p.rightX
    p.z-=x*p.rightZ
    p.y-=y
  }
  return p
}
// One metre chords of the actual road path. Include the gap in the flight span but
// never in the conservative paved figure. Moving bridges measured at their neutral pose.
export function survey(path:CoursePath,alternate=-1){
  const {spec,forks,zones}=path.course
  const laneAt=(s:number):Lane=>alternate>=0 && s>=forks[alternate].start-64 && s<forks[alternate].end+64?1:0
  const nodes=new Set([spec.spawnS,spec.startLineS,spec.finishS,...path.pieces.map(x=>x.startS),
    ...spec.checkpointsS,...forks.flatMap(f=>[f.start,f.end]),...path.course.flights.flatMap(j=>[j.lip,j.lip+j.gap])])
  const legs=zones.map(z=>({name:z.title,start:Math.max(spec.spawnS,z.start),end:Math.min(z.end,spec.finishS),paved:0}))
  const points=[]
  let paved=0,air=0,climb=0,descent=0,minY=Infinity,maxY=-Infinity,zone=0
  let prev=neutral(path,spec.spawnS,laneAt(spec.spawnS))
  for(let s=spec.spawnS;s<=spec.finishS;s++){
    const p=neutral(path,s,laneAt(s))
    if(nodes.has(s))points.push({s,x:mm(p.x),y:mm(p.y),z:mm(p.z),heading:mm(p.heading)})
    const dy=p.y-prev.y
    const dist=Math.hypot(p.x-prev.x,p.z-prev.z,dy)
    if(s>legs[zone].end)zone++
    if(path.section(s-.5,laneAt(s-.5)).gap)air+=dist
    else {paved+=dist;legs[zone].paved+=dist}
    if(dy>0)climb+=dy
    else descent-=dy
    minY=Math.min(minY,p.y)
    maxY=Math.max(maxY,p.y)
    prev=p
  }
  return {paved:mm(paved),air:mm(air),span:mm(paved+air),minY:mm(minY),maxY:mm(maxY),
    climb:mm(climb),descent:mm(descent),legs:legs.map(l=>({...l,paved:mm(l.paved)})),nodes:points}
}

// Coarse spatial index for streamed views of a different layer or neighbouring turn.
export function neighbours(path:CoursePath){
  const bins=new Map<string,{i:number;x:number;z:number}[]>()
  const pairs=new Map<number,Set<number>>()
  for(let s=0;s<path.totalLength;s+=40){
    const {x,z}=path.guide(s)
    const i=Math.floor(s/CHUNK), bx=Math.floor(x/400),bz=Math.floor(z/400)
    const add=(a:number,b:number)=>{
      let set=pairs.get(a)
      if(!set){set=new Set();pairs.set(a,set)}
      set.add(b)
    }
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      for(const p of bins.get((bx+dx)+','+(bz+dz))??[]){
        if(i-p.i>=3 && (x-p.x)**2+(z-p.z)**2<400**2){
          add(i,p.i);add(p.i,i)
        }
      }
    }
    const key=bx+','+bz
    const list=bins.get(key)??[]
    list.push({i,x,z})
    bins.set(key,list)
  }
  return new Map([...pairs.entries()].map(([i,set])=>[i,[...set]]))
}
