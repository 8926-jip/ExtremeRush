import {strict as assert} from 'node:assert'
import {InstancedMesh,Matrix4} from 'three'
import {TrackEntities} from '../../src/track/Entities'
import {courses} from '../../src/maps/Catalog'
import {CoursePath} from '../../src/maps/CoursePath'

export function verify(){
  const tests: Record<string,string>={}
  const runs=courses.map(c=>{
    const model=new CoursePath(c)
    const entities=new TrackEntities(model)
    const mesh=entities.group.getObjectByName('Coins') as InstancedMesh
    const coins=c.spec.coins!
    const matrix=new Matrix4()
    let maxInstances=0
    function inspect(station:number){
      entities.updateDynamic(1,undefined,station)
      const expected=coins.filter(e=>e.s-station>.6&&e.s-station<540)
      assert.equal(mesh.count,expected.length)
      maxInstances=Math.max(mesh.count,maxInstances)
      for(const [i,coin] of expected.entries()){
        mesh.getMatrixAt(i,matrix)
        const p=model.pointAt(coin.s,coin.d)
        assert(Math.hypot(p.x-matrix.elements[12],p.z-matrix.elements[14])<.002)
      }
    }
    for(const coin of coins)for(const s of [coin.s-10,coin.s-.4,coin.s+3])inspect(s)
    inspect(165)
    for(const coin of coins){
      const p=model.pointAt(coin.s,coin.d)
      entities.updateDynamic(1,undefined,coin.s)
      assert.equal(entities.collectCoins(p.x,p.y+.9,p.z),1)
      assert.equal(entities.collectCoins(p.x,p.y+.9,p.z),0)
    }
    const collected=entities.coinsCollected
    assert.equal(collected,coins.length)
    entities.reset()
    assert.equal(entities.coinsCollected,0)
    inspect(c.spec.spawnS)
    entities.dispose()
    tests[c.level.id]='PASS'
    return {id:c.level.id,checked:coins.length*3+2,collected,maxInstances}
  })
  return {tests,runs,android:'NOT TESTED'}
}
