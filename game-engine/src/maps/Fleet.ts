import * as THREE from 'three'
import { Batch, frame, release, white, type Library } from './Geometry'
import { createLampPoolTexture } from '../core/ProceduralTextures'
import type { CoursePath } from './CoursePath'
import type { TrafficCar } from './Interactions'

const side=[-1,1]
const p=frame(0,0,0)
const trim=0x152336,bright=0xcad5db
const swatches=[0xd5e1ee,0x296498,0x647783,0x9c2039,0x22635c,0xffc15d,0x52658a,0xf2ede5,0xc04b26]

// Metres. Each station lofts a sill, shoulder, window and a crowned roof.
// Colours and model variants never affect the common 4.52 × 1.94 m contact envelope.
function coach(wagon:boolean){
  const paint=new Batch(),detail=new Batch(),lights=new Batch()
  const sections=[
    [-2.26,.76,.83,.88,.66],[-2.16,.93,.89,.96,.81],[-1.9,.96,.95,1.01,.86],
    [-1.57,.97,.98,wagon?1.49:1.15,.78],[-1.01,.95,.97,wagon?1.59:1.38,.74],
    [-.48,.94,.96,wagon?1.62:1.45,.72],[.28,.94,.94,wagon?1.58:1.43,.7],
    [1.04,.97,.89,.98,.84],[1.42,.97,.86,.92,.88],[1.91,.91,.77,.85,.81],
    [2.19,.82,.71,.76,.73],[2.26,.68,.58,.63,.64]
  ]
  const ribs=sections.map(([z,w,h,y,r])=>{
    const row=[[0,.16],[w*.86,.18],[w*.98,.33],[w,.68],[w-.05,h-.08],[w-.1,h],
      [r,y-.048],[r*.88,y],[0,y+.023]]
    return (j:number,i:number)=>p(j*row[i][0],row[i][1],z)
  })
  for(const j of side){
    for(let i=1;i<ribs.length;i++){
      const a=ribs[i-1],b=ribs[i]
      const screen=i===7||i===(wagon?3:4)
      const window=i>=(wagon?3:4)&&i<=7
      for(let r=0;r<8;r++){
        const glass=(r===5&&window)||(r>5&&screen)
        const m=glass||r<1?detail:paint
        m.quad(a(j,r),a(j,r+1),b(j,r+1),b(j,r),glass?0x102638:r<1?trim:r<3?0x93a0b3:white,
          undefined,glass?0x47718b:r===0?trim:white)
      }
      if(i===5||i===7)detail.beam(a(j,5),a(j,6),.069,.073,trim)
      if(i===5||i===6)detail.beam(p(j*.948,.808,sections[i][0]-.4),p(j*.948,.811,sections[i][0]-.18),.056,.037,bright)
    }
    for(const a of [ribs[0],ribs[ribs.length-1]]){
      for(let r=0;r<8;r++)paint.tri(a(j,r),a(j,r+1),a(0,3),white)
    }
    detail.beam(p(j*.86,.91,.69),p(j*1.05,.97,.52),.145,.094,trim)
    paint.beam(p(j*.93,1,.52),p(j*1.07,1,.52),.16,.09,white)
    for(const z of [-1.48,1.43]){
      for(let i=0;i<16;i++){
        const q=(n:number)=>p(j*.961,.348+.379*Math.sin(n*Math.PI/16),z+.389*Math.cos(n*Math.PI/16))
        detail.beam(q(i),q(i+1),.082,.058,trim,false)
      }
    }
    const front=(x:number,y:number,z:number)=>p(j*x,y,z)
    lights.quad(front(.38,.53,2.277),front(.76,.58,2.252),front(.83,.72,2.139),front(.36,.654,2.274),0xf4fbff)
    detail.beam(front(.13,.74,-2.269),front(.78,.74,-2.255),.04,.19,trim)
    lights.beam(front(.22,.762,-2.3),front(.78,.762,-2.289),.038,.079,0xff351d)
    lights.beam(front(.75,.75,-2.288),front(.92,.78,-2.136),.049,.111,0xff4327)
    detail.tube(front(.58,.24,-2.18),front(.58,.24,-2.28),.066,.061,bright,8)
    if(wagon)detail.beam(front(.6,1.63,-1.32),front(.6,1.62,.22),.042,.08,bright)
  }
  detail.beam(p(-.64,.42,2.268),p(.64,.42,2.268),.039,.225,trim)
  detail.beam(p(-.77,.26,-2.26),p(.77,.26,-2.26),.043,.123,trim)
  detail.beam(p(-.22,.58,-2.273),p(.22,.58,-2.273),.052,.11,0xe8e9d6)
  lights.beam(p(-.22,wagon?1.47:1.26,wagon?-1.622:-1.35),p(.22,wagon?1.47:1.26,wagon?-1.622:-1.35),.075,.038,0xfc3d2d)
  return [paint,detail,lights]
}

function wheel(){
  const b=new Batch()
  b.tube(p(-.12),p(.12),.347,.347,0x171b22,16)
  for(const j of side){
    b.tube(p(.124*j),p(.153*j),.245,.227,0x43505b,14)
    for(let i=0;i<6;i++){
      const a=i*Math.PI/3
      b.beam(p(.162*j),p(.162*j,Math.sin(a)*.227,Math.cos(a)*.227),.05,.052,bright)
    }
  }
  return b
}

export class Fleet {
  readonly root=new THREE.Group()
  private models:THREE.InstancedMesh[][]
  private tire:THREE.InstancedMesh
  private shade:THREE.InstancedMesh
  private shadow=new THREE.MeshBasicMaterial({color:0x07090f,map:createLampPoolTexture(),transparent:true,
    side:THREE.DoubleSide,opacity:.95,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
  private sample:TrafficCar[]=[]
  private lastTime=-1
  private obj=new THREE.Object3D()
  private hub=new THREE.Object3D()
  private mat=new THREE.Matrix4()
  private color=new THREE.Color()
  constructor(private path:CoursePath,private traffic:TrafficCar[],m:Library){
    const batch=(b:Batch,surface:THREE.Material,name:string,max=traffic.length)=>{
      const g=new THREE.InstancedMesh(b.geometry()!,surface,max)
      g.name=name
      // Only matrices for cars in the player's streaming range are submitted.
      g.frustumCulled=false
      g.receiveShadow=true
      g.castShadow=false
      g.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      this.root.add(g)
      return g
    }
    this.models=[0,1].map(i=>coach(i===1).map((b,n)=>batch(b,n===2?m.lit:m.shell,'Traffic '+i+' / '+n)))
    this.tire=batch(wheel(),m.shell,'Fleet wheels',4*traffic.length)
    const oval=new Batch()
    oval.quad(p(-1.9,.013,-3.7),p(1.9,.013,-3.7),p(1.9,.013,3.7),p(-1.9,.013,3.7),white)
    oval.quad(p(-1.62,.014,-3.3),p(1.62,.014,-3.3),p(1.62,.014,3.3),p(-1.62,.014,3.3),white)
    this.shade=batch(oval,this.shadow,'Traffic contact')
    this.shade.receiveShadow=false
    this.obj.rotation.order='YXZ'
  }
  update(s:number,t:number){
    this.lastTime=t
    const counts=[0,0]
    this.sample.length=0
    this.tire.count=0
    this.shade.count=0
    const {path,obj,hub,mat}=this
    for(const c of this.traffic){
      if(c.s<s-145||c.s>s+680||!c.onRoad)continue
      this.sample.push(c)
      const pt=path.guide(c.s,0)
      obj.position.set(pt.x+pt.rightX*c.d,pt.y+.015,pt.z+pt.rightZ*c.d)
      obj.rotation.set(Math.atan(pt.grade),pt.heading,0,'YXZ')
      obj.updateMatrix()
      this.shade.setMatrixAt(this.shade.count++,obj.matrix)
      const family=c.id%5<2?1:0,models=this.models[family],idx=counts[family]++
      for(const model of models)model.setMatrixAt(idx,obj.matrix)
      models[0].setColorAt(idx,this.color.setHex(swatches[c.id%swatches.length]))
      for(const z of [-1.43,1.48])for(const j of side){
        hub.position.set(.853*j,.348,z)
        hub.rotation.x=-t*c.speed/.347
        hub.updateMatrix()
        mat.multiplyMatrices(obj.matrix,hub.matrix)
        this.tire.setMatrixAt(this.tire.count++,mat)
      }
    }
    this.tire.instanceMatrix.needsUpdate=true
    this.shade.instanceMatrix.needsUpdate=true
    this.models.forEach((models,i)=>{
      for(const model of models){
        model.count=counts[i]
        model.instanceMatrix.needsUpdate=true
        if(model.instanceColor)model.instanceColor.needsUpdate=true
      }
    })
  }
  stats(){return {time:+this.lastTime.toFixed(3),total:this.traffic.length,visible:this.sample.map(c=>({
    id:c.id,s:+c.s.toFixed(3),d:c.d,kph:c.speed*3.6
  }))}}
  dispose(){release(this.root);this.shadow.map?.dispose();this.shadow.dispose()}
}
