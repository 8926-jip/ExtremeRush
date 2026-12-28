import * as THREE from 'three'
import { Parts,frame,random,type Frame,type UV,white,vec,type V } from './Geometry'
import type { Clearance } from './Clearance'
import type { CoursePath } from './CoursePath'
import type { MaterialBank } from './Materials'
import { contains,regionAt,type Lane } from './Course'

export class District extends Parts {
  readonly root=new THREE.Group()
  readonly c
  readonly palette
  readonly rand
  readonly onFrame:Array<(t:number,passed:number)=>void>=[]
  constructor(readonly path:CoursePath,readonly bank:MaterialBank,readonly start:number,readonly end:number,
              readonly near:boolean,readonly compact:boolean,readonly space:Clearance){
    super()
    this.c=path.course
    this.palette=bank.palette
    this.rand=random(start*47+31)
    this.root.name='Road '+start+' '+(near?'near':'far')
  }
  owns(s:number){return s>=this.start && s<this.end}
  at(s:number,lane:Lane=0,tilt=false){
    const p=this.path.pointAt(s,0,lane)
    return frame(p.x,p.y,p.z,p.heading,tilt?p.grade:0)
  }
  base(s:number){
    const p=this.path.base(s)
    return frame(p.x,p.y,p.z,p.heading)
  }
  zone(s:number){return regionAt(this.c,s).key}
  inside(s:number,kind?:string){
    return this.c.structures.some(a=>(!kind||a.kind===kind)&&contains(a,s))
  }
  // Avoid placing structures through another carriageway, including the second orbital deck.
  clear(s:number,d:number,margin=0){
    const f=this.path.fork(s)
    if(f){
      for(const l of [0,1] as const){
        const r=this.path.section(s,l)
        if(Math.abs(d-r.center)<r.half+margin)return false
      }
    }
    return true
  }
  sign(p:Frame,uv:UV,x:number,h:number,z:number,width:number){
    const a=width*.5,b=width*.125
    this.shell.beam(p(x-a-.12,h,z+.11),p(x+a+.12,h,z+.11),.18,b*2+.18,0x23313b)
    this.signs.quad(p(x-a,h-b,z),p(x+a,h-b,z),p(x+a,h+b,z),p(x-a,h+b,z),white,uv)
  }
  // Lit metallic loop normal to the road, with segmented running lights.
  halo(p:Frame,x:number,y:number,r:number,aspect:number,color:number,steps=36,cut=0){
    const hoop=(t:number,k:number,z:number)=>p(x+Math.cos(t)*k,y+Math.sin(t)*k*aspect,z)
    const w=Math.max(.18,r*.05)
    for(let i=0;i<steps;i++){
      const a=i*Math.PI*2/steps,b=(i+1)*Math.PI*2/steps
      if(cut&&Math.sin(a)<cut)continue
      this.shell.quad(hoop(a,r,0),hoop(b,r,0),hoop(b,r+w,0),hoop(a,r+w,0),i%4===0?this.palette.base:this.palette.metal)
      this.shell.quad(hoop(a,r,0),hoop(a,r,w*1.35),hoop(b,r,w*1.35),hoop(b,r,0),this.palette.base)
      this.shell.quad(hoop(a,r+w,0),hoop(a,r+w,w*1.35),hoop(b,r+w,w*1.35),hoop(b,r+w,0),this.palette.metal)
      if(i%6!==0)this.lit.quad(hoop(a,r,.05),hoop(a,r,w*.45),hoop(b,r,w*.45),hoop(b,r,.05),color)
      if(i%3)this.lit.quad(hoop(a,r+.18*w,-.014),hoop(b,r+.18*w,-.014),hoop(b,r+.45*w,-.014),hoop(a,r+.45*w,-.014),color)
    }
  }
  // Lathed spire, terraces and shell. 'h' is relative to base, radii are in metres.
  lathe(center:V,rings:[number,number,number][],steps=16){
    for(let i=1;i<rings.length;i++){
      const [a,b]=rings[i-1], [y,r,tint]=rings[i]
      this.shell.tube(vec(center.x,center.y+a,center.z),vec(center.x,center.y+y,center.z),b,r,tint,steps,false)
    }
  }
}
