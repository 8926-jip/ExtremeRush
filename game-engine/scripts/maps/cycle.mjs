import { session,folder } from './browser.mjs'
import {strict as assert} from 'node:assert'

const id=process.argv[2]
await session(id,folder(id,'cycle'),async({p,test,read,shot,warp})=>{
  test.method='Repeated position stress. Two rendered frames per station. GC only at equal start positions after a pass.'
  const dev=await p.context().newCDPSession(p)
  const collect=async()=>{
    await dev.send('HeapProfiler.collectGarbage')
    const heap=await dev.send('Runtime.getHeapUsage')
    const mem=(await read())
    return {heapMiB:+(heap.usedSize/1048576).toFixed(2),bufferMiB:+(heap.backingStorageSize/1048576).toFixed(2),
      webgl:mem.resources,world:mem.track.world.stream}
  }
  const {spawnS,finishS}=test.initial.track
  await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.phase==='racing')
  test.before=await collect()
  test.cycles=[]
  // Keep positions off moving decks and breaks. Cross every cache window in both directions.
  for(let i=0;i<4;i++){
    const at=await p.evaluate(async({spawnS,finishS,reverse})=>{
      const api=window.__ER_DEBUG__
      const indices=[]
      for(let s=spawnS;s<finishS;s+=490)indices.push(s)
      if(reverse)indices.reverse()
      const samples=[]
      for(let pos of [...indices,spawnS]){
        let probe=api.probe(pos)
        if(!probe.hasSurface)pos+=50
        api.teleport(pos,0,0)
        for(let k=0;k<3;k++)await new Promise(requestAnimationFrame)
        const {track,resources,racing}=api.snapshot()
        const w=track.world.stream
        samples.push({s:racing.vehicle.s,...resources,index:w.index,active:w.active,built:w.built,disposed:w.disposed,bytesMiB:w.geometryMiB})
      }
      return samples
    },{spawnS,finishS,reverse:!!(i%2)})
    assert(at.every(a=>a.built-a.disposed===a.active && a.active<25))
    await p.waitForTimeout(320)
    test.cycles.push({samples:at,...await collect()})
    console.log(i,test.cycles.at(-1).webgl,test.cycles.at(-1).heapMiB)
  }
  await shot('returned')
  const warm=test.cycles[0],end=test.cycles.at(-1)
  assert.equal(warm.webgl.textures,end.webgl.textures)
  assert.equal(warm.webgl.geometries,end.webgl.geometries)
  assert.equal(warm.webgl.programs,end.webgl.programs)
  assert(end.bufferMiB<warm.bufferMiB+1.5 && end.heapMiB<warm.heapMiB+2)
  test.tests.fourWindowSweeps='PASS'
},'medium')
