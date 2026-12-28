import * as THREE from 'three'

export const vec=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
export type V=THREE.Vector3
export const UP=vec(0,1,0)
export type Surface='shell'|'lit'|'glass'|'signs'|'road'|'stone'|'plants'|'crowd'|'mark'|'glow'
export type Library=Record<Surface,THREE.Material>
export type UV=[number,number,number,number]
export const white=0xffffff
export function random(seed:number){
  let v=(seed^0x998f12)>>>0
  return ()=>((v=Math.imul(v,1664525)+1013904223>>>0) / 4294967296)
}

// Cross sections are specified in local right/up/forward metres. No scene nodes per prop.
export function frame(x:number,y:number,z:number,h=0,grade=0){
  const c=Math.cos(h),s=Math.sin(h)
  return (d=0,up=0,along=0)=>vec(x+c*d-s*along,y+up+grade*along,z-s*d-c*along)
}
export type Frame=ReturnType<typeof frame>
const colors=new Map<number,THREE.Color>()
function rgb(color:number){
  let c=colors.get(color)
  if(!c){c=new THREE.Color(color);colors.set(color,c)}
  return c
}
const unit:UV=[0,0,1,1]

/** One vertex-coloured draw per surface and chunk. Corners on adjacent panels split for crisp normals. */
export class Batch {
  private pos:number[]=[]
  private color:number[]=[]
  private tex:number[]=[]
  private index:number[]=[]
  quad(a:V,b:V,c:V,d:V,tint:number,uv:UV=unit,top=tint){
    const i=this.pos.length/3,k=rgb(tint),m=rgb(top)
    this.pos.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,d.x,d.y,d.z)
    this.color.push(k.r,k.g,k.b,k.r,k.g,k.b,m.r,m.g,m.b,m.r,m.g,m.b)
    this.tex.push(uv[0],uv[1],uv[2],uv[1],uv[2],uv[3],uv[0],uv[3])
    this.index.push(i,i+1,i+2,i,i+2,i+3)
  }
  tri(a:V,b:V,c:V,tint:number){
    const i=this.pos.length/3,k=rgb(tint)
    this.pos.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z)
    this.color.push(k.r,k.g,k.b,k.r,k.g,k.b,k.r,k.g,k.b)
    this.tex.push(0,0,1,0,1,1)
    this.index.push(i,i+1,i+2)
  }
  // Extrude a rectangular structural profile between arbitrary anchors.
  beam(a:V,b:V,w:number,h:number,tint:number,cap=true){
    const axis=b.clone().sub(a).normalize()
    const right=vec().crossVectors(axis,Math.abs(axis.y)>.997?vec(0,0,1):UP).normalize().multiplyScalar(w*.5)
    const up=vec().crossVectors(right,axis).normalize().multiplyScalar(h*.5)
    const a0=a.clone().sub(right).sub(up),a1=a.clone().add(right).sub(up)
    const a2=a.clone().add(right).add(up),a3=a.clone().sub(right).add(up)
    const b0=b.clone().sub(right).sub(up),b1=b.clone().add(right).sub(up)
    const b2=b.clone().add(right).add(up),b3=b.clone().sub(right).add(up)
    this.quad(a0,a1,b1,b0,tint)
    this.quad(a1,a2,b2,b1,tint)
    this.quad(a2,a3,b3,b2,tint)
    this.quad(a3,a0,b0,b3,tint)
    if(cap){this.quad(a3,a2,a1,a0,tint);this.quad(b0,b1,b2,b3,tint)}
  }
  tube(a:V,b:V,r:number,r2:number,color:number,n=10,cap=true,top=color,tiles=1,rows=1){
    const axis=b.clone().sub(a).normalize()
    const right=vec().crossVectors(axis,Math.abs(axis.y)>.997?vec(0,0,1):UP).normalize()
    const up=vec().crossVectors(right,axis).normalize()
    let lo=a.clone().addScaledVector(right,r),hi=b.clone().addScaledVector(right,r2)
    for(let i=1;i<=n;i++){
      const angle=i*2*Math.PI/n
      const v=right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up,Math.sin(angle))
      const l=a.clone().addScaledVector(v,r),h=b.clone().addScaledVector(v,r2)
      this.quad(lo,l,h,hi,color,[(i-1)/n*tiles,0,i/n*tiles,rows],top)
      if(cap){this.tri(lo,l,a,color);this.tri(hi,h,b,top)}
      lo=l;hi=h
    }
  }
  // A swept band. Sections may change radius, orientation and taper independently.
  strip(pairs:[V,V][],color:number){
    for(let i=1;i<pairs.length;i++)
      this.quad(pairs[i-1][0],pairs[i-1][1],pairs[i][1],pairs[i][0],color)
  }
  geometry(){
    if(!this.index.length)return
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.color,3))
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.tex,2))
    g.setIndex(this.index)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    this.pos=[];this.tex=[];this.color=[];this.index=[]
    return g
  }
}

export class Parts {
  readonly shell=new Batch()
  readonly lit=new Batch()
  readonly glass=new Batch()
  readonly signs=new Batch()
  readonly road=new Batch()
  readonly stone=new Batch()
  readonly plants=new Batch()
  readonly crowd=new Batch()
  readonly mark=new Batch()
  readonly glow=new Batch()
  emit(materials:Library,group:THREE.Group,near:boolean) {
    for(const key of Object.keys(materials) as Surface[]){
      const g=this[key].geometry()
      if(!g)continue
      const m=new THREE.Mesh(g,materials[key])
      m.name=key
      m.receiveShadow=near && (key==='shell'||key==='road'||key==='stone')
      m.castShadow=near&&key==='shell'
      group.add(m)
    }
  }
}

export function sizeOf(g:THREE.BufferGeometry){
  return Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index?.array.byteLength??0)
}
export function measure(group:THREE.Group){
  let bytes=0,draws=0
  group.traverse(o=>{
    if(o instanceof THREE.Mesh){
      draws++
      if(o instanceof THREE.InstancedMesh)bytes+=o.instanceMatrix.array.byteLength
      if(!o.userData.shared)bytes+=sizeOf(o.geometry)
    }
  })
  return {bytes,draws}
}
export function release(group:THREE.Group){
  group.removeFromParent()
  group.traverse(o=>{
    if(o instanceof THREE.InstancedMesh)o.dispose()
    if(o instanceof THREE.Mesh&&!o.userData.shared)o.geometry.dispose()
  })
  group.clear()
}
