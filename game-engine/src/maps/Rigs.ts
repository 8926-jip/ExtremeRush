import * as THREE from 'three'
import type { District } from './District'
import { frame, Parts, type Frame, type Batch } from './Geometry'
import { motion, isDeck } from './Motion'
import type { Device } from './Course'
import type { Interactions } from './Interactions'

const charcoal=0x212a32, iron=0x626a6d, polished=0xcbd0cc, enamel=0xe37b12
const red=0xff3015, green=0x49ffaf, amber=0xffc336
const sides=[-1,1]
const local=frame(0,0,0)

function stripes(b:Batch,p:Frame,start:number,end:number,y:number,h:number,z:number){
  const n=Math.max(2,Math.round((end-start)/.77))
  const step=(end-start)/n
  for(let i=0;i<n;i++){
    const x=start+i*step,dx=step*.48
    b.quad(p(x,y,z),p(x+step,y,z),p(x+step+dx,y+h,z),p(x+dx,y+h,z),i%2?charcoal:amber)
  }
}
function moving(k:District,parent:THREE.Group,draw:(b:Parts)=>void){
  const parts=new Parts(),node=new THREE.Group()
  draw(parts)
  parts.emit(k.bank.mats,node,k.near)
  parent.add(node)
  return node
}
function bridge(k:District,d:Device,g:THREE.Group,p:Frame){
  const half=d.length*.5,neck=d.kind==='neck',lift=d.kind==='lift'
  const w=neck?2.8:4.5
  // The sliding sleeves run beneath the central deck and expose a flush shoulder.
  const slab=moving(k,g,b=>{
    for(let z=-half;z<half;z+=4){
      b.road.quad(local(-w,0,z),local(w,0,z),local(w,0,z+4),local(-w,0,z+4),0xfff7e9,[.28,z/18,.72,(z+4)/18])
      if(!k.near)continue
      for(const j of sides){
        b.lit.quad(local(j*(w-.07),.022,z),local(j*(w-.25),.022,z),local(j*(w-.25),.022,z+3.8),local(j*(w-.07),.022,z+3.8),neck?amber:0xf2fcff)
        b.shell.beam(local(j*w,-1,z),local(j*w,-.2,z+4),.22,.23,enamel)
      }
    }
    b.shell.beam(local(0,-.66,-half),local(0,-.66,half),w*2,1.26,iron)
    for(const j of sides)stripes(b.lit,local,-w,w-.35,-1.1,.98,j*(half+.03))
  })
  const arms=neck?sides.map(j=>moving(k,g,b=>{
    b.shell.beam(local(j*(w-.91),-.31,-half),local(j*(w-.91),-.31,half),1.82,.59,enamel)
    for(let z=-half;z<half;z+=2){
      b.lit.quad(local(j*w,-.01,z),local(j*(w-1.55),-.01,z+.61),local(j*(w-1.55),-.01,z+1.58),local(j*w,-.01,z+.97),charcoal)
    }
    b.lit.beam(local(j*(w-.08),.002,-half),local(j*(w-.08),.002,half),.12,.05,red)
  })):[]
  for(const j of sides){
    const z=(half-4)*j
    k.shell.beam(p(-10,-7,z),p(10,-7,z),2.6,1.8,charcoal)
    for(const h of sides){
      const x=h*(lift?5.4:9.6)
      k.shell.tube(p(x,-24,z),p(x,1,z),.77,.71,iron,8)
      k.lit.tube(p(x,.5,z),p(x,1.3,z),.73,.73,amber,8)
      if(lift){
        k.shell.tube(p(h*3.4,-10,z),p(h*3.4,-1,z),.46,.46,polished,10)
        k.shell.tube(p(h*3.4,-17,z),p(h*3.4,-5.4,z),1,1,enamel,10)
      }else if(!neck)k.shell.beam(p(-10,-1.65,z+h),p(10,-1.65,z+h),.48,.61,polished)
    }
    k.shell.beam(p(-9,-.84,j*(half+.38)),p(9,-.84,j*(half+.38)),.62,1.53,charcoal)
  }
  for(let n=0;n<5;n++){
    const z=-half-6-6*n
    for(const j of sides){
      const x=j*(2+.98*n)
      k.mark.quad(p(x,.04,z),p(x+j*.43,.04,z),p(x-j*.27,.04,z+2),p(x-j*.7,.04,z+2),amber)
    }
  }
  return (m:ReturnType<typeof motion>)=>{
    slab.position.set(m.x,m.y,0)
    arms.forEach((a,i)=>{a.position.x=sides[i]*(m.deckHalf-w)})
  }
}

function press(k:District,d:Device,g:THREE.Group,p:Frame,w:number){
  const hammer=d.kind==='hammer',slider=d.kind==='slider',gate=d.kind==='gate'
  const half=d.length*.5,span=hammer?Math.max(w+2.9,11.8):slider?Math.max(8.3,w+.72):w+.72
  const H=hammer?8.2:gate?9.4:6.7
  if(d.kind!=='piston'){
    for(const j of sides){
      k.shell.beam(p(j*span,-1),p(j*span,H+.42),.91,2.15,iron)
      k.shell.beam(p(j*(span+.56),1),p(j*(span+.56),H),.28,2.67,enamel)
      k.shell.beam(p(j*span,H-3.8),p(j*(span-3.5),H),.39,.49,iron)
      k.lit.beam(p(j*span,.3,-1.12),p(j*span,H-1,-1.12),.22,.15,amber)
    }
    k.shell.beam(p(-span,H),p(span,H),2.4,1.35,charcoal)
    stripes(k.shell,p,-span+.22,span-.6,H-.32,.71,-1.21)
  }
  if(hammer){
    k.shell.tube(p(0,3.8),p(0,H),.53,.68,iron,14)
    for(const y of [3.4,4,6.2,7.4])k.shell.tube(p(0,y),p(0,y+.42),.89,.89,iron,12)
    const drum=moving(k,g,b=>{
      b.shell.tube(local(0,2.63),local(0,4.2),.31,.31,polished,12)
      b.shell.tube(local(0,.12),local(0,2.82),.87,.77,enamel,16)
      b.lit.tube(local(0,2.2),local(0,2.52),.89,.89,red,16)
      for(const j of sides){
        const P=(x:number,h:number,z=0)=>local(x*j,h,z)
        b.shell.tube(P(.68,.99),P(8.2,.99),.27,.22,polished,10)
        b.shell.tube(P(1.25,.99),P(3.7,.99),.41,.37,charcoal,10)
        b.lit.tube(P(2.15,.99),P(3.34,.99),.425,.425,amber,10)
        b.shell.beam(P(6.75,1.08),P(9.65,1.08),2,1.89,enamel)
        for(const h of sides){
          b.shell.beam(P(6.64,1.09,h*.75),P(9.75,1.09,h*.75),.48,2.15,charcoal)
          b.lit.beam(P(6.83,1.77,h*1.02),P(9.55,1.77,h*1.02),.08,.22,red)
          b.shell.tube(P(8.2,.83,h*.87),P(8.2,.83,h*1.04),.61,.58,polished,10)
        }
        for(let i=0;i<4;i++)b.shell.beam(P(7+i*.76,2.11,-1),P(7+i*.76,2.11,1),.26,.19,iron)
      }
    })
    for(let i=0;i<48;i++){
      const phi=i*Math.PI/24
      const q=(a:number,r:number)=>p(Math.cos(a)*r,.033,Math.sin(a)*r)
      k.mark.quad(q(phi,7.1),q(phi,8.34),q(phi+.127,8.34),q(phi+.127,7.1),i%2?charcoal:amber)
    }
    return (m:ReturnType<typeof motion>,recoil:number)=>{
      drum.rotation.y=m.angle
      drum.position.y=recoil
    }
  }
  if(slider||gate){
    const a=slider?2.3:w
    const barrier=moving(k,g,b=>{
      b.shell.beam(local(-a,1.29),local(a,1.29),d.length,2.58,iron)
      for(const y of [.18,2.36])b.shell.beam(local(-a,y),local(a,y),d.length+.15,.36,charcoal)
      for(const j of sides){
        stripes(b.lit,local,-a+.16,a-.52,.42,.85,j*(half+.033))
        b.lit.beam(local(-a+.12,1.65,j*(half+.051)),local(a-.12,1.65,j*(half+.051)),.08,.29,red)
        if(slider){
          b.shell.tube(local(j*1.6,2.5),local(j*1.6,H-.41),.29,.29,polished,8)
          b.shell.beam(local(j*1.6,H-.65,-1.32),local(j*1.6,H-.65,1.32),.89,.62,enamel)
        }
      }
    })
    if(gate)for(const j of sides)k.shell.tube(p(j*(w+.24),.5),p(j*(w+.24),H),.24,.24,polished,8)
    return (m:ReturnType<typeof motion>)=>{barrier.position.set(m.x,m.y,0)}
  }
  const j=d.side
  k.shell.tube(p(j*w,1.6),p(j*(w+12),1.6),1.65,1.96,iron,14)
  for(const x of [1,3,4,9,11])k.shell.tube(p(j*(w+x),1.6),p(j*(w+x+.45),1.6),1.98,1.98,enamel,14)
  const rod=moving(k,g,b=>{
    b.shell.tube(local(0,1.42),local(j*11.3,1.42),.64,.67,polished,12)
    b.shell.beam(local(j*.8,1.32,-half),local(j*.8,1.32,half),1.6,2.61,charcoal)
    for(const h of sides){
      b.lit.beam(local(0,.55,h*(half-.29)),local(0,2.24,h*(half-.29)),.16,.24,red)
      b.shell.beam(local(j*.86,1.2,h*half),local(j*.86,1.2,h*(half-.51)),1.66,1.33,enamel)
    }
    for(const z of [-1.5,-.5,.5,1.5])b.lit.beam(local(0,.3,z),local(0,2.49,z+.52),.12,.36,amber)
  })
  return (m:ReturnType<typeof motion>)=>{rod.position.x=j*(w-m.extension)}
}

export function rigs(k:District,actions:Interactions){
  for(const d of k.c.devices){
    if(!k.owns(d.s))continue
    const center=k.path.pointAt(d.s,0,d.lane)
    const m=motion(d,0)
    const deck=isDeck(d)
    const x=center.x-(deck?center.rightX*m.x:0),y=center.y-(deck?m.y:0),z=center.z-(deck?center.rightZ*m.x:0)
    const p=frame(x,y,z,center.heading)
    const w=k.path.section(d.s-d.length*.5-1,d.lane).half
    const g=new THREE.Group()
    g.name=d.kind+' '+d.s
    g.position.set(x,y,z)
    g.rotation.y=center.heading
    k.root.add(g)
    const animate=deck?bridge(k,d,g,p):press(k,d,g,p,w)
    // One consistently resident signal mesh. Changing phase only updates the vertex colours.
    const signal=moving(k,g,b=>{
      for(const h of sides){
        const z=-d.length*.5-3,x=(w-.07)*h
        b.lit.tube(local(x,1.5,z),local(x,2.68,z),.24,.24,red,8)
      }
    })
    const signalColor=(signal.children[0] as THREE.Mesh).geometry.getAttribute('color')
    let previous=false
    const color=new THREE.Color()
    for(const h of sides){
      const z=-d.length*.5-3,x=(w-.07)*h
      k.shell.beam(p(x,0,z),p(x,1.5,z),.31,.31,charcoal)
      k.shell.beam(p(x,2.67,z),p(x,2.8,z),.55,.55,charcoal)
    }
    k.onFrame.push(t=>{
      const pose=motion(d,t)
      animate(pose,actions.recoil(d,t))
      const open=d.kind==='lift'?pose.y>-.16:d.kind==='shuttle'?Math.abs(pose.x)<3.15:
        d.kind==='neck'?pose.open>.82:d.kind==='piston'?pose.extension<w-1.1:d.kind==='slider'?Math.abs(pose.x)>3.38:
        d.kind==='hammer'?Math.abs(Math.cos(pose.angle))<.37:pose.y>1.34
      if(previous!==open){
        color.setHex(open?green:red)
        for(let i=0;i<signalColor.count;i++)signalColor.setXYZ(i,color.r,color.g,color.b)
        signalColor.needsUpdate=true
        previous=open
      }
    })
  }
}
