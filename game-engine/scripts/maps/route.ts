import { CoursePath } from '../../src/maps/CoursePath'
import { courses } from '../../src/maps/Catalog'
import { survey, neighbours, neutral } from '../../src/maps/Survey'
import { contains } from '../../src/maps/Course'
import {strict as assert} from 'node:assert'

export function route(id:string){
  const c=courses.find(c=>c.level.id===id)!
  const path=new CoursePath(c)
  const main=survey(path)
  const alternatives=c.forks.map((f,i)=>{
    const alt=survey(path,i)
    return {...f,paved:alt.paved,span:alt.span,air:alt.air,delta:+(alt.span-main.span).toFixed(2)}
  })
  const samples:number[][]=[]
  const grid=new Map<string,number[][]>()
  let minClearance=Infinity
  const issues=[]
  for(let s=c.spec.spawnS;s<=c.spec.finishS;s+=2){
    for(const lane of [0,1] as const){
      if(lane && !c.forks.some(f=>contains(f,s)))continue
      const p=neutral(path,s,lane)
      const w=path.section(s,lane)
      if(s%10===0)samples.push([s,lane,...[p.x,p.y,p.z,w.half].map(x=>+x.toFixed(2)),+w.gap])
      if(s%4)continue
      const ix=Math.floor(p.x/34),iz=Math.floor(p.z/34)
      for(let x=ix-1;x<=ix+1;x++)for(let z=iz-1;z<=iz+1;z++){
        for(const a of grid.get(x+','+z)??[]){
          if(Math.abs(s-a[0])<70)continue
          const horiz=Math.hypot(p.x-a[1],p.z-a[3])
          if(horiz>w.half+a[4]+3)continue
          const height=Math.abs(p.y-a[2])
          minClearance=Math.min(height,minClearance)
          if(height<10)issues.push([s,a[0],horiz,height])
        }
      }
      const key=ix+','+iz,arr=grid.get(key)??[]
      arr.push([s,p.x,p.y,p.z,w.half]);grid.set(key,arr)
    }
  }
  assert(!issues.length,JSON.stringify(issues.slice(0,4)))
  const km=main.paved/1000
  assert(km>=({sky:10,mill:8,bay:12})[c.biome]&&km<=(c.biome==='mill'?12:15),'length '+km)
  assert(c.forks.length>=2&&c.zones.length>=5)
  return {id,name:c.level.name,main,alternatives,zones:c.zones,checkpoints:c.spec.checkpointsS,
    structures:c.structures,flights:c.flights,devices:c.devices,convoys:c.traffic,
    minCrossingClearance:Number.isFinite(minClearance)?+minClearance.toFixed(2):null,
    neighbouringChunks:neighbours(path).size,samples,
    tests:{size:'PASS',nonAdjacentRoadClearance4mSampling:'PASS'},android:'NOT TESTED'}
}
