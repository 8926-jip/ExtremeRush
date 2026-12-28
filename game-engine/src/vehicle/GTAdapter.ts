import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { DEFAULT_SPEC, type VehicleState } from './VehiclePhysics'
import { revCounter } from './RevCounter'
import { dimensions } from './GTDimensions'
import { parseGT, paintCode } from './GTAsset'

type GTTemplate = Awaited<ReturnType<typeof parseGT>>
let active: GTTemplate | undefined
let loading: Promise<void> | undefined

// Batch rigid, co-moving surfaces only. Cabin parts, brake lights and each wheel stay independent.
function prepare(template: GTTemplate): void {
  const batches = new Map<string, GTTemplate['meshes']>()
  for (const m of template.meshes) {
    m.castShadow = /^(Body_Enamel|Body_Graphite|Fascia(Front|Rear)_Enamel|Wing_Weave|Roll.*_(Sidewall|Tread))$/.test(m.name)
    if (m.parent?.name !== 'Chassis' || m.material.transparent) continue
    const key = [m.material.uuid, m.castShadow, m.receiveShadow].join('/')
    const group = batches.get(key) ?? []
    group.push(m)
    batches.set(key, group)
  }
  for (const group of batches.values()) {
    if (group.length<2) continue
    const combined = mergeGeometries(group.map(m=>m.geometry))
    if (!combined) continue
    group.forEach((m,i)=>{
      m.geometry.dispose()
      if(i) m.removeFromParent()
    })
    group[0].geometry = combined
    group[0].name = 'Shell_'+group[0].material.name+(group[0].castShadow?'_Caster':'')
  }
  template.meshes = template.meshes.filter(m=>m.parent)
  for(const m of template.meshes) m.geometry.computeBoundingSphere()
}

export function ensureCarTemplate(): Promise<void> {
  if (!loading) loading = parseGT().then(template=>{
    prepare(template)
    active=template
  }).catch(err=>{
    loading=undefined
    throw err
  })
  return loading
}

export function carTemplateStats() {
  return active ? { ...active.stats, batches:active.meshes.length, wheelPivots:4 } : null
}

export interface CarModelApi {
  readonly root: THREE.Group
  readonly cockpitAnchor: THREE.Object3D
  setCockpitView(enabled:boolean):void
  update(state:VehicleState, dt:number, throttle?:boolean):void
  inspect():Record<string,unknown>
  dispose():void
}

function required(model:THREE.Object3D, name:string) {
  const obj=model.getObjectByName(name)
  if(!obj) throw new Error('ER-008 GT 部件缺失 · '+name)
  return obj
}

class GTInstance implements CarModelApi {
  readonly root: THREE.Group
  readonly cockpitAnchor: THREE.Object3D
  private readonly chassis: THREE.Object3D
  private readonly rim: THREE.Object3D
  private readonly fineTrim: THREE.Object3D[]
  private readonly wheels: {steer:THREE.Object3D,spin:THREE.Object3D,front:boolean}[]
  private readonly exterior: THREE.Object3D[]
  private readonly paint:THREE.MeshStandardMaterial
  private readonly brake:THREE.MeshStandardMaterial
  private readonly baseIntensity:number
  private pitch=0
  private lastSpeed=0
  private cockpit=false
  private dash?: { ctx: CanvasRenderingContext2D, texture: THREE.CanvasTexture, material: THREE.MeshBasicMaterial }
  private reading=-1
  private gear=''
  private bars=-1

  constructor(template: GTTemplate, color: number, private readonly maxSpeed: number) {
    this.root=template.scene.clone(true)
    this.root.rotation.order='YXZ'
    this.chassis=required(this.root,'Chassis')
    this.cockpitAnchor=required(this.root,'DriverEye')
    this.rim=required(this.root,'SteeringRim')
    // The rear camera sees the main dash through the glass. At this distance the
    // small controls are occluded by the seats. Keep all of them in both showrooms.
    this.fineTrim=required(this.root,'Cabin').children.filter(o =>
      o.name==='Column' || /^Console_(Dash|Stitch|Graphite|Satin|Louver)$/.test(o.name))
    this.wheels=['FrontL','FrontR','RearL','RearR'].map(s=>({
      steer:required(this.root,'Steer'+s),
      spin:required(this.root,'Spin'+s),front:s.startsWith('Front')
    }))
    this.exterior=this.chassis.children.filter(c=>c.name!=='Cabin')
    const clone = (name:string) => {
      const material = template.meshes.find(m=>m.material.name===name)?.material
      if(!material) throw new Error('ER-008 GT 材质缺失 · '+name)
      return material.clone()
    }
    this.paint=clone(paintCode)
    this.paint.color.setHex(color)
    this.brake=clone('Brake')
    this.baseIntensity=this.brake.emissiveIntensity
    this.root.traverse(o=>{
      if (!(o instanceof THREE.Mesh)) return
      if (o.material.name===paintCode) o.material=this.paint
      else if(o.material.name==='Brake') o.material=this.brake
    })
  }

  setCockpitView(on:boolean) {
    this.cockpit=on
    for(const part of this.exterior) part.visible=!on
    for(const part of this.fineTrim) part.visible=on
    for(const w of this.wheels) w.steer.visible=!on
    if(on && !this.dash) {
      const canvas=document.createElement('canvas')
      canvas.width=512
      canvas.height=128
      const ctx=canvas.getContext('2d')
      if(!ctx) return
      const texture=new THREE.CanvasTexture(canvas)
      texture.flipY=false
      texture.colorSpace=THREE.SRGBColorSpace
      texture.generateMipmaps=false
      texture.minFilter=THREE.LinearFilter
      const material=new THREE.MeshBasicMaterial({map:texture,toneMapped:false})
      const screen=required(this.root,'Console_Dash') as THREE.Mesh
      screen.material=material
      this.dash={ctx,texture,material}
    }
  }

  private drawDash(s:VehicleState) {
    if(!this.dash) return
    const speed=Math.round(Math.abs(s.speed)*3.6)
    const rev=revCounter(Math.abs(s.speed)/this.maxSpeed)
    const gear=s.speed<-.3?'R':String(rev.gear)
    const bars=Math.round(36*rev.rpm)
    if (this.reading===speed && this.gear===gear && this.bars===bars) return
    this.reading=speed
    this.gear=gear
    this.bars=bars
    const {ctx,texture}=this.dash
    ctx.fillStyle='#050b13'
    ctx.fillRect(0,0,512,128)
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillStyle='#f4f8ff'
    ctx.font='italic 900 79px Arial'
    ctx.fillText(String(speed),236,79)
    ctx.fillStyle='#ff692c'
    ctx.font='italic 900 55px Arial'
    ctx.fillText(gear,72,80)
    ctx.font='bold 14px Arial'
    ctx.fillStyle='#bbcee5'
    ctx.fillText('KM/H',344,94)
    ctx.fillText('GEAR',117,86)
    ctx.fillRect(144,42,2,68)
    ctx.fillRect(379,42,2,68)
    ctx.font='italic 900 21px Arial'
    ctx.fillStyle='#f1f6fa'
    ctx.fillText('ER 008',441,67)
    ctx.fillStyle='#ff7842'
    ctx.font='bold 13px Arial'
    ctx.fillText('G T   /   R A C E',441,93)
    for(let j=0;j<36;j++){
      const x=14+13.5*j, y=15-6*Math.sin(j*Math.PI/35)
      ctx.fillStyle=j<bars?(j<28?'#97ffe2':'#ff5626'):j<28?'#263340':'#602410'
      ctx.beginPath()
      ctx.moveTo(x+3,y)
      ctx.lineTo(x+13,y)
      ctx.lineTo(x+10,y+13)
      ctx.lineTo(x,y+13)
      ctx.fill()
    }
    texture.needsUpdate=true
  }

  update(s:VehicleState, dt:number) {
    const { clamp }=THREE.MathUtils
    const reset=dt<=0 || this.root.position.distanceToSquared(s)>64
    const ease=reset?1:1-Math.exp(-10*dt)
    const grade=s.grounded?Math.atan(s.grade):clamp(Math.atan2(s.verticalVelocity,Math.max(5,s.speed))*.74,-.45,.45)
    this.pitch+=(grade-this.pitch)*ease
    this.root.position.set(s.x,s.y,s.z)
    this.root.rotation.set(this.pitch,s.heading,0,'YXZ')
    // The suspension moves the chassis. The four tyre contact patches stay on the road.
    const accel=reset?0:(s.speed-this.lastSpeed)/dt
    this.lastSpeed=s.speed
    const roll=clamp(-s.yawRate*s.speed*.0012,-.023,.023)
    this.chassis.rotation.x+=(clamp(accel*.00064,-.014,.012)-this.chassis.rotation.x)*ease
    this.chassis.rotation.z+=(roll-this.chassis.rotation.z)*ease
    // Convert the handling model's steering angle to the visible wheelbase.
    const steer=clamp(Math.atan(Math.tan(s.steerAngle)*dimensions.wheelbase/DEFAULT_SPEC.wheelbase),-.39,.39)
    this.rim.rotation.z=steer*4.8
    for(const w of this.wheels) {
      if(w.front) w.steer.rotation.y=steer
      w.spin.rotation.x=-s.wheelSpin
    }
    this.brake.emissiveIntensity=this.baseIntensity*(s.braking?3.3:1)
    if(this.cockpit) this.drawDash(s)
  }

  inspect() {
    const w=this.wheels[0]
    return {
      ...carTemplateStats(), cockpit:this.cockpit, paint:this.paint.color.getHexString(),
      steer:w.steer.rotation.y, spin:w.spin.rotation.x, brakeIntensity:this.brake.emissiveIntensity,
      rimAngle:this.rim.rotation.z, gear:this.cockpit?this.gear:null,
      eye:this.cockpitAnchor.position.toArray(), dashKmh:this.cockpit?this.reading:null, exteriorVisible:this.exterior.some(o=>o.visible),
      wheelsVisible:this.wheels.every(w=>w.steer.visible)
    }
  }
  dispose() {
    this.paint.dispose()
    this.brake.dispose()
    this.dash?.texture.dispose()
    this.dash?.material.dispose()
    this.root.removeFromParent()
  }
}

export function createCarModel(color:number, maxSpeed=DEFAULT_SPEC.maxSpeed):CarModelApi {
  if(!active) throw new Error('ER-008 GT 尚未载入')
  return new GTInstance(active,color,maxSpeed)
}
