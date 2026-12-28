// Development only. Use the production scene, car and lights to photograph each event.
// No DOM overlays, image synthesis, replacement assets or exported mockups.
import * as T from 'three'
import { ensureCarTemplate } from '../src/vehicle/GTAdapter'
import { RacingScene } from '../src/gameplay/RacingScene'
import { LEVELS } from '../src/gameplay/Levels'
import { InputManager } from '../src/input/InputManager'
import { prepareCoast, releaseCoastImages } from '../src/track/CoastMaps'

const W=1600, H=900
const renderer = new T.WebGLRenderer({ antialias:true, powerPreference:'high-performance',preserveDrawingBuffer:true })
renderer.setSize(W,H)
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1.02
document.body.style.margin='0'
document.body.appendChild(renderer.domElement)
const input=new InputManager()
const scene = new T.Scene()
let race:RacingScene | undefined
let last=0

window.frameEvent = async ([event,s,lateral,yaw,distance,h,fov,tx,ty,shift])=>{
  if(event!==last) {
    if(race) throw new Error('Use a new document for each course')
    await ensureCarTemplate()
    if (event===1||event>=6) await prepareCoast('high')
    race = new RacingScene(scene,renderer,{input,level:LEVELS[event-1],shadowMapSize:2048,fxQuality:'high'})
    race.resize(W,H)
    releaseCoastImages()
    last=event
  }
  race!.debugTeleport(s,lateral)
  race!.update(0,0)
  const v=race!.getSnapshot().vehicle
  const az=v.heading+yaw*Math.PI/180
  const c = race!.camera
  c.position.set(v.x+Math.sin(az)*distance,v.y+h,v.z+Math.cos(az)*distance)
  c.fov=fov
  c.lookAt(v.x+tx,v.y+ty,v.z)
  c.setViewOffset(W,H,W*shift,0,W,H)
  c.updateProjectionMatrix()
  if(event>=6)race!['track'].updateDynamic(0,c)
  renderer.info.reset()
  renderer.render(scene,c)
  return {v,eye:c.position.toArray(), model:race!.getCarSnapshot(), triangles:renderer.info.render.triangles}
}
declare global {
  interface Window { frameEvent:(input:number[]) => Promise<unknown> }
}
