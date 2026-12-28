import type {CoursePath} from './CoursePath'

// Cheap plan-view exclusion for large scenery. Include both branches and the lower deck.
export class Clearance {
  private bins=new Map<number,{x:number;z:number;r:number}[]>()
  constructor(path:CoursePath){
    for(let s=0;s<=path.totalLength;s+=10){
      const lanes=path.fork(s)?2:1
      for(let lane=0;lane<lanes;lane++){
        const p=path.pointAt(s,0,lane as 0|1)
        const key=Math.floor(p.x/100)*4096+Math.floor(p.z/100)
        let cell=this.bins.get(key)
        if(!cell)this.bins.set(key,cell=[])
        cell.push({x:p.x,z:p.z,r:path.section(s,lane as 0|1).half+4})
      }
    }
  }
  free(p:{x:number;z:number},radius:number){
    const span=Math.ceil((radius+18)/100),u=Math.floor(p.x/100),v=Math.floor(p.z/100)
    for(let i=-span;i<=span;i++)for(let j=-span;j<=span;j++){
      const cell=this.bins.get((i+u)*4096+j+v)
      if(cell)for(const q of cell)if((p.x-q.x)**2+(p.z-q.z)**2<(q.r+radius)**2)return false
    }
    return true
  }
}
