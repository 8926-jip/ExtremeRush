import {arg,folder,session} from './browser.mjs'
import {strict as assert} from 'node:assert'

const id=process.argv[2]
const scenarios={
 'coast-rush':{grid:32,city:240,marina:824,express:1742,highway:2276,split:2642,fork:3046,cliffs:3958,
  headland:4164,rock:4484,tunnel:4636,turns:5162,sea:5614,bridge:5954,spire:6518,bay:7272,
  mouth:7468,down:7602,deep:8232,up:9062,exit:9124,quay:9274,crane:9676,port:10082,
  ridge:10832,climb:11162,choice:11522,summit:11998,dive:12760,promenade:13690,square:14030,finish:14352},
 'iron-inferno':{grid:32,yard:165,gate:250,tunnel:978,slider:1384,bridge:1898,rotor:2102,
  fork:2467,hammer:4033,line:4130,forge:5892,piston:5978,gallery:6576,lift:6656,heat:7200,
  shuttle:7894,neck:8075,rail:8410,split:8696,arena:9912,press:10204,combo:10939,finish:11562},
 'sky-ring':{grid:32,city:187,flyover:485,islands:2180,fork:2944,highway:3488,ring:4788,apex:5410,
 rift:7100,tunnel:7510,canyon:8052,bridge:8324,ramp:9770,landing:9898,split:10504,stadium:12974,finish:14380}
}
const params=arg('at','')
const views=params?Object.fromEntries(params.split(',').map(v=>['s'+v,+v])):scenarios[id]
const dir=folder(id,arg('folder','views'))
await session(id,dir,async({p,shot,read,warp,test})=>{
  test.method='Stationed via debug position. Independent of the continuous drive.'
  test.views={}
  await p.waitForFunction(()=>window.__ER_DEBUG__.snapshot().racing.phase==='racing')
  for (const [key,s] of Object.entries(views)){
    await warp(s)
    await p.waitForTimeout(490)
    const {display,track,racing,resources}=await read()
    assert(Math.abs(racing.vehicle.s-s)<.2,'Unexpected station at '+s)
    assert(racing.vehicle.grounded,'Unstable support '+s)
    test.views[key]={s,display,resources,world:track.world,vehicle:racing.vehicle}
    await shot(key)
    console.log(key,display.drawCalls,display.triangles,track.world.stream.active)
  }
  test.tests.stationaryViews='PASS'
},arg('quality','high'))
