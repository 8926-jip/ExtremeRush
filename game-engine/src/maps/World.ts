import * as THREE from 'three'
import { TrackEntities } from '../track/Entities'
import type { VehiclePhysics } from '../vehicle/VehiclePhysics'
import { regionAt, type Course, type Lane } from './Course'
import { CoursePath } from './CoursePath'
import { Interactions } from './Interactions'
import { ChunkWindow, type Chunk } from './ChunkWindow'
import { MaterialBank } from './Materials'
import { District } from './District'
import { directions,pave } from './Pavement'
import { structures } from './Structures'
import { measure,release } from './Geometry'
import { Atmosphere } from './Atmosphere'
import { skyDistrict } from './SkyDistrict'
import { neighbours } from './Survey'
import { Clearance } from './Clearance'
import { rigNames, motion } from './Motion'
import { rigs } from './Rigs'
import { millDistrict } from './MillDistrict'
import { bayDistrict } from './BayDistrict'
import { Fleet } from './Fleet'

interface RenderChunk extends Chunk { callbacks:District['onFrame'] }
export class World {
  readonly group=new THREE.Group()
  readonly model:CoursePath
  readonly actions:Interactions
  readonly entities:TrackEntities
  readonly stream:ChunkWindow<RenderChunk>
  private readonly fleet?:Fleet
  private fleetGeometryMiB=0
  private readonly bank
  private readonly atmosphere
  private readonly space
  private readonly setupMs
  private passed=0
  private station=0
  private clock=0
  private animationFrames=0
  private animationMs=0
  private animationPeak=0
  private forks=0
  constructor(readonly course:Course,anisotropy:number,private compact=false){
    const before=performance.now()
    this.group.name=course.level.id
    this.model=new CoursePath(course)
    this.space=new Clearance(this.model)
    this.actions=new Interactions(this.model)
    this.entities=new TrackEntities(this.model)
    this.bank=new MaterialBank(course,anisotropy,compact)
    this.atmosphere=new Atmosphere(course.biome)
    const subsea=course.structures.find(a=>a.kind==='tunnel'&&this.model.base((a.start+a.end)/2).y<0)
    if(subsea){
      const crossings=this.model.samples.filter((p,i,a)=>i>0&&(p.y<0)!==(a[i-1].y<0))
      if(crossings.length===2){
        const [entry,exit]=crossings.map(p=>new THREE.Vector3(p.x,p.y,p.z))
        this.atmosphere.cutSea(entry,exit)
      }
    }
    this.group.add(this.entities.group,this.atmosphere.group)
    if(this.actions.traffic.length){
      this.fleet=new Fleet(this.model,this.actions.traffic,this.bank.mats)
      this.group.add(this.fleet.root)
      this.fleetGeometryMiB=+(measure(this.fleet.root).bytes/1048576).toFixed(3)
    }
    this.stream=new ChunkWindow(this.model.totalLength,(_,tier,start,end)=>{
      const district=new District(this.model,this.bank,start,end,tier==='near',this.compact,this.space)
      pave(district)
      structures(district)
      directions(district)
      if(this.course.biome==='sky')skyDistrict(district)
      if(this.course.biome==='mill')millDistrict(district)
      if(this.course.biome==='bay')bayDistrict(district)
      rigs(district,this.actions)
      const group=district.root
      district.emit(this.bank.mats,group,district.near)
      this.group.add(group)
      return {...measure(group),callbacks:district.onFrame,dispose:()=>release(group)}
    },neighbours(this.model),this.compact)
    this.restore(course.spec.spawnS)
    this.setupMs=+(performance.now()-before).toFixed(1)
  }
  applySceneAtmosphere(scene:THREE.Scene){this.atmosphere.apply(scene)}
  createSceneEnvironment(renderer:THREE.WebGLRenderer){return this.atmosphere.env(renderer)}
  markCheckpointPassed(index:number){this.passed=index+1}
  resetCheckpoints(){
    this.passed=0
    this.forks=0
    this.actions.reset()
    this.model.restore(this.course.spec.spawnS,0,true)
  }
  restore(s:number,lane:Lane=0){
    this.station=s
    this.model.restore(s,lane)
    this.stream.update(s,true)
  }
  step(physics:VehiclePhysics,prev:number,t:number,dt:number,notice:(s:string)=>void){
    const hit=this.actions.update(physics,prev,t,dt)
    this.station=physics.state.s
    if(this.model.passages.length>this.forks){
      const i=this.model.fork(this.station)
      if(i)notice(this.model.lane?'支线 · '+i.label:'主线 · '+i.main)
      this.forks=this.model.passages.length
    }
    if(hit)notice(hit==='traffic'?'前方有车，变道超越':hit==='hammer'?'巨锤击中':rigNames[hit]+' · 注意通行窗口')
    return hit
  }
  updateDynamic(t:number,camera?:THREE.Camera){
    this.clock=t
    this.stream.update(this.station)
    this.atmosphere.update(t,camera)
    this.entities.updateDynamic(t,camera,this.station)
    const mark=performance.now()
    if(this.fleet){
      this.actions.positionCars(t)
      this.fleet.update(this.station,t)
    }
    for(const {chunk} of this.stream.active.values())for(const cb of chunk.callbacks)cb(t,this.passed)
    const ms=performance.now()-mark
    this.animationFrames++
    this.animationMs+=ms
    this.animationPeak=Math.max(ms,this.animationPeak)
  }
  note(s:number){
    const c=this.course
    const z=regionAt(c,s)
    const fork=c.forks.find(f=>s>f.start-220&&s<f.start)
    const jump=c.flights.find(a=>a.lane===this.model.lane&&s>a.lip-215&&s<a.lip)
    const obstacle=c.devices.find(d=>d.lane===this.model.lane&&s>d.s-160&&s<d.s+d.length/2)
    const here=this.model.fork(s)
    const turn=this.model.guide(s+98,this.model.lane).heading-this.model.guide(s,this.model.lane).heading
    const hint=fork?(fork.side===1?fork.main+'  ↖    ↗  '+fork.label:fork.label+'  ↖    ↗  '+fork.main):
      jump?'飞跃 '+Math.round(jump.lip-s)+' m   ·   135 km/h +':
      obstacle?rigNames[obstacle.kind]+'    '+Math.max(0,Math.round(obstacle.s-s))+' m':
      here?(this.model.lane?here.label:here.main):Math.abs(turn)>.43?(turn>0?'↖  左弯':'右弯  ↗'):''
    return {zone:z.title,index:c.zones.indexOf(z)+1,total:c.zones.length,hint}
  }
  stats(){
    return {id:this.course.level.id,setupMs:this.setupMs,region:this.note(this.station),
      lane:this.model.lane,passages:this.model.passages.slice(-8),stream:this.stream.inspect(),
      rigs:{...this.actions.inspect(),meanAnimationUs:Math.round(1000*this.animationMs/Math.max(1,this.animationFrames)),
        peakAnimationMs:+this.animationPeak.toFixed(2),poses:this.course.devices.filter(d=>Math.abs(d.s-this.station)<120)
          .map(d=>({...d,...motion(d,this.clock),recoil:this.actions.recoil(d,this.clock)}))},
      fleet:this.fleet?.stats(),fleetGeometryMiB:this.fleetGeometryMiB,
      mapTexturesMiB:+(this.bank.textureMiB+this.atmosphere.textureMiB+(this.fleet?1/12:0)).toFixed(2),
      materials:Object.keys(this.bank.mats).length+(this.fleet?4:3)}
  }
  dispose(){
    this.stream.dispose()
    this.atmosphere.dispose()
    this.entities.dispose()
    this.fleet?.dispose()
    this.bank.dispose()
    this.group.removeFromParent()
    this.group.clear()
  }
}
