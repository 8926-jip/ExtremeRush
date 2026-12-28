export type Detail='near'|'far'
export interface Chunk {
  dispose():void
  bytes:number
  draws:number
}
export const CHUNK=200
type Builder<T extends Chunk>=(index:number,detail:Detail,start:number,end:number)=>T

/** Route-station window plus explicit cross-layer neighbours. No geometry in the course book.
 * Load the driving surface synchronously, prefetch other tiers one chunk per display frame. */
export class ChunkWindow<T extends Chunk> {
  readonly active=new Map<number,{detail:Detail;chunk:T}>()
  private last=-1
  private queue:Array<[number,Detail]>=[]
  private count=0
  private evictions=0
  private peak=0
  private loads:number[]=[]
  private totalMs=0
  private maxMs=0
  private readonly size
  constructor(readonly length:number, private build:Builder<T>, private crossings:Map<number,number[]>=new Map(),private compact=false){
    this.size=Math.ceil(length/CHUNK)
  }
  private drop(i:number){
    const old=this.active.get(i)
    if(!old)return
    old.chunk.dispose()
    this.active.delete(i)
    this.evictions++
  }
  update(station:number,immediate=false){
    const index=Math.min(this.size-1,Math.max(0,Math.floor(station/CHUNK)))
    const jump=this.last<0||Math.abs(this.last-index)>1||immediate
    if(index!==this.last||immediate){
      const wanted=new Map<number,Detail>()
      const include=(i:number,detail:Detail)=>{
        if(i>=0&&i<this.size && !wanted.has(i))wanted.set(i,detail)
      }
      // Bias the budget forward. Keep a trailing buffer so reversing works without a reload.
      for(const k of [0,1,-1,2])include(index+k,'near')
      if(!this.compact)include(index+3,'near')
      for(const k of [3,4,-2,5,-3,6])include(index+k,'far')
      for(const i of this.crossings.get(index)??[])include(i,'far')
      for(const i of this.active.keys())if(!wanted.has(i))this.drop(i)
      this.queue=[...wanted].filter(([i,lod])=>this.active.get(i)?.detail!==lod)
      this.last=index
    }
    let budget=jump?this.queue.length:1
    while(budget-->0&&this.queue.length){
      const [i,lod]=this.queue.shift()!
      const start=performance.now()
      const chunk=this.build(i,lod,i*CHUNK,Math.min((i+1)*CHUNK,this.length))
      this.drop(i)
      this.active.set(i,{detail:lod,chunk})
      const dt=performance.now()-start
      this.loads[this.count++%256]=dt
      this.maxMs=Math.max(this.maxMs,dt)
      this.totalMs+=dt
      this.peak=Math.max(this.peak,this.active.size)
    }
  }
  inspect(){
    const values=[...this.active.values()]
    const times=this.loads.slice().sort((a,b)=>a-b)
    return {index:this.last,active:this.active.size,near:values.filter(x=>x.detail==='near').length,
      pending:this.queue.length,peak:this.peak,built:this.count,disposed:this.evictions,
      geometryMiB:+(values.reduce((v,x)=>v+x.chunk.bytes,0)/1048576).toFixed(2),
      drawableBatches:values.reduce((v,x)=>v+x.chunk.draws,0),
      meanBuildMs:+(this.totalMs/Math.max(1,this.count)).toFixed(2),
      p95BuildMs:+(times[Math.floor(.95*(times.length-1))]??0).toFixed(2),peakBuildMs:+this.maxMs.toFixed(2)}
  }
  dispose(){
    for(const i of this.active.keys())this.drop(i)
    this.queue.length=0
    this.last=-1
  }
}
