import * as THREE from 'three'
import { frame, Parts, random, type Frame, type V, white } from './Geometry'
import { lightPoles } from './Structures'
import { type District } from './District'

const dark=0x25303a,steel=0x646d74,silver=0xbebfbc,rust=0x91452f,orange=0xe67b15
const gold=0xffad23,fire=0xff4814
const sides=[-1,1]

// Ribbed brick chimneys and cooling vessels have separate stepped silhouettes at skyline distance.
function stack(k:District,o:V,h:number,r:number,cooling:boolean){
  const f=frame(o.x,o.y,o.z)
  const n=k.near?14:9
  if(cooling){
    k.lathe(o,[[0,1.3*r,dark],[h*.14,r,dark],[h*.22,.89*r,steel],[h*.39,.66*r,0xafa99f],
      [h*.62,.56*r,0xbfb9ad],[h*.8,.57*r,0xd1c4b0],[h-.8,.72*r,0xc5bbac],[h,.72*r,rust],[h,.61*r,dark]],n+6)
    k.shell.tube(f(0,h-2),f(0,h-1),r*.66,r*.66,dark,n+6)
  }else{
    k.lathe(o,[[0,r*1.6,dark],[h*.32,1.28*r,steel],[h*.33,r,steel],[h*.63,.79*r,rust],
      [h*.7,.78*r,silver],[h*.78,.76*r,rust],[h*.85,.74*r,silver],[h*.93,.72*r,rust],[h,.71*r,silver]],n)
    k.lit.tube(f(0,h),f(0,h+.52),r*.73,r*.73,fire,n)
    if(k.near)for(const scale of [.32,.59,.92]){
      k.shell.tube(f(0,h*scale),f(0,h*scale+.91),r*1.32,r*1.32,dark,n)
    }
  }
  const scale=cooling?1.6:3
  for(let i=0;i<3;i++){
    const x=i*r*scale*.46,y=h+r*i*scale*.57,w=r*scale*(1+i*.38)
    k.glow.quad(f(x-w,y),f(x+w,y),f(x+w,y+2*w),f(x-w,y+2*w),cooling?0xb6c2cb:0x82695d)
  }
}

function factory(k:District,p:Frame,x:number,h:number,bays:number){
  const j=Math.sign(x),depth=bays*12
  const front=x-14*j
  const y=h-7
  k.shell.beam(p(x,y-66,-depth/2),p(x,y-66,depth/2),28,132,0x625d56)
  for(const a of sides){
    const z=a*depth/2
    k.glass.quad(p(x-14,-16,z+a*.07),p(x+14,-16,z+a*.07),p(x+14,y,z+a*.07),p(x-14,y,z+a*.07),white,[0,0,1.36,(y+16)/45])
    k.shell.beam(p(x-14,y,z),p(x+14,y,z),1,1.6,dark)
  }
  for(let i=0;i<bays;i++){
    const z=i*12-depth*.5
    const P=(a:number,b:number)=>p(front-j*.08,b,z+a)
    const Q=(a:number,b:number)=>p(x+14*j,b,z+a)
    k.shell.quad(P(0,y+5),Q(0,y+5),Q(12,y),P(12,y),i%2?steel:dark)
    k.glass.quad(P(0,y),Q(0,y),Q(0,y+5),P(0,y+5),white,[0,0,1.4,.16])
    k.shell.tri(P(0,y+5),P(0,y),P(12,y),steel)
    if(!k.near)continue
    k.glass.quad(P(.25,y-12),P(11.75,y-12),P(11.75,y-1),P(.25,y-1),white,[0,0,.5,.39])
    k.shell.beam(P(0,-45),P(0,y+5),.71,.55,rust)
    k.lit.beam(P(.3,y-13),P(11.6,y-13),.29,.22,gold)
    k.shell.beam(P(.3,y-14),P(11.6,y-14),2,.51,dark)
  }
}

// High-level conveyors link the two sides of the complex. The cross bracing hangs well above gates.
function conveyor(k:District,p:Frame,h:number,skew:number){
  const q=(x:number,d=0,z=0)=>p(x,h+d+x*.042,z+x*skew)
  for(const j of sides){
    k.shell.beam(q(-74,0,j*2),q(74,0,j*2),.43,1.1,orange)
    k.shell.beam(q(-74,4,j*2),q(74,4,j*2),.43,.54,dark)
    for(let x=-72;x<72;x+=8){
      k.shell.beam(q(x,0,j*2),q(x+4,4,j*2),.36,.33,silver,false)
      k.shell.beam(q(x+4,4,j*2),q(x+8,0,j*2),.36,.33,silver,false)
    }
    for(const col of [19,53])k.shell.beam(q(j*col,-136),q(j*col,0),2,5,dark)
  }
  k.shell.beam(q(-74),q(74),4.2,.4,steel)
  k.shell.tube(q(-74,2),q(74,2),1.15,1.15,rust,10)
  k.lit.beam(q(-64,-.36),q(64,-.36),.65,.23,gold)
}

function turbine(k:District,o:V,r:number,yaw:number,j:number){
  const c=frame(o.x,o.y,o.z,yaw)
  const n=k.near?40:20
  for(const a of sides)k.shell.beam(c(a*r*.64,-140,5),c(0,r*.62,5),r*.18,6,dark)
  k.shell.tube(c(0,0,2),c(0,0,9),r*.33,r*.42,steel,12)
  k.halo(c,0,0,r,1,gold,n)
  const disk=new THREE.Group(),b=new Parts()
  const point=(a:number,d:number,z=0)=>frame(0,0,0)(Math.cos(a)*r*d,Math.sin(a)*r*d,z)
  const teeth=k.near?16:8
  for(let i=0;i<teeth;i++){
    const a=i*2*Math.PI/teeth
    b.shell.quad(point(a,.16,-1),point(a+.12,.16,1),point(a+.4,.87,1.5),point(a+.2,.91,-1.5),i%2?steel:silver)
    b.shell.beam(point(a+.22,.84),point(a+.22,.972),r*.139,3.9,rust)
    b.lit.beam(point(a+.22,.89,-2.1),point(a+.22,.95,-2.1),.63,.72,fire)
  }
  const q=frame(0,0,0)
  b.shell.tube(q(0,0,-4),q(0,0,2),r*.18,r*.24,orange,14)
  b.shell.tube(q(0,0,-4.8),q(0,0,-4),r*.108,r*.155,dark,12)
  b.emit(k.bank.mats,disk,k.near)
  disk.position.copy(o)
  disk.rotation.order='YXZ'
  disk.rotation.y=yaw
  k.root.add(disk)
  k.onFrame.push(t=>{disk.rotation.z=t*.46*j})
}

function smelter(k:District,s:number,j:number){
  const p=k.base(s),x=j*33,o=p(x,-36)
  if(!k.space.free(o,15))return
  k.lathe(o,[[0,9,dark],[24,9,dark],[28,13,rust],[47,13,steel],[54,10,dark],
    [67,8,rust],[76,6,steel],[79,6,dark],[82,2,steel]],k.near?16:10)
  for(const y of [-10,4,11,21,30]){
    const r=y>20?10:13.24
    k.lit.tube(p(x,y),p(x,y+1.1),r,r,y>16?gold:fire,14,false)
  }
  for(const a of sides){
    k.shell.tube(p(x+j*6,-51,a*11),p(x+j*6,41,a*11),1.7,1.7,silver,8)
    k.shell.tube(p(x+j*6,41,a*11),p(x,37),1.7,1.7,steel,8)
    k.shell.beam(p(x-j*9,6,a*3),p(x-j*18,4.1,a*3),1.25,1.43,rust)
  }
  const q=(v:number,h:number,z:number)=>p(x-j*v,h,z)
  k.lit.quad(q(12,6,-3),q(12,6,3),q(18,4.3,3),q(18,4.3,-3),0xffcd42)
  for(let a=-3;a<3;a+=.5){
    const l=19+k.rand()
    k.lit.quad(q(l,-30,a),q(l,-30,a+.54),q(18,4.32,a+.54),q(18,4.32,a),0xf7360a,undefined,k.rand()>.5?0xffca36:0xff8317)
  }
  k.glow.quad(q(18,-18,-19),q(18,-18,19),q(18,21,19),q(18,21,-19),0xff4507)
  if(k.near)for(let a=0;a<12;a++){
    const t=a*Math.PI/6
    k.shell.beam(p(x+13.6*Math.cos(t),-15,13.6*Math.sin(t)),p(x+13.6*Math.cos(t),14,13.6*Math.sin(t)),.57,.54,dark)
  }
}

function spine(k:District,s:number,e:number,j:number){
  const p=k.base(s),q=k.base(e)
  const mill=k.zone(s),rail=mill==='transfer'
  const x=(rail?17:14)*j
  // Interrupted galleries leave room for the two physically distinct ramps at a fork.
  if(k.path.fork(s)||k.path.fork(e)||k.inside(s,'tunnel'))return
  if(k.inside(s,'bridge'))return
  const y=rail?4:-3.7
  k.shell.beam(p(x,y),q(x,y),4.7,.73,dark,false)
  for(const a of sides){
    const d=x+a*1.45
    if(rail)k.shell.beam(p(d,y+.51),q(d,y+.51),.26,.42,silver,false)
    else k.shell.tube(p(d,y+1.63),q(d,y+1.63),1,1,a===j?rust:steel,7,false)
    if(!k.near)continue
    k.shell.beam(p(d,y-2.6),q(d,y-2.6),.36,.46,steel,false)
    k.shell.beam(p(d,y-2.6),q(d,y),.39,.42,orange,false)
  }
  if(s%40===0)k.shell.beam(p(x,-135),p(x,y),2.1,4.3,steel)
  if(rail&&s%100===0&&k.near){
    for(const z of [-6,-2,2,6])k.shell.tube(p(x-2,y+1.24,z),p(x+2,y+1.24,z),.58,.58,dark,8)
    k.shell.beam(p(x,y+2,-7),p(x,y+2,7),4,.58,orange)
    k.shell.tube(p(x,y+4,-6),p(x,y+4,6),1.82,1.82,j>0?rust:silver,12)
    for(const z of [-5,0,5])k.shell.tube(p(x,y+4,z),p(x,y+4,z+.4),1.9,1.9,dark,12)
  }
  if(mill==='furnace'){
    k.lit.quad(p(j*10,-8),p(j*22,-8),q(j*22,-8),q(j*10,-8),0xfe691c,undefined,0xff941b)
  }
  if(mill==='assembly'){
    for(let a=0;a<3;a++){
      const d=(20+a*7)*j,h=a*4-3
      k.crowd.quad(p(d,h),q(d,h),q(d+7*j,h+4),p(d+7*j,h+4),white,[s/36,0,e/36,1])
      k.shell.beam(p(d,h),q(d,h),.54,.97,steel)
    }
    k.shell.quad(p(j*44,17),q(j*44,17),q(j*19,20),p(j*19,20),steel)
    k.lit.beam(p(j*19,20),q(j*19,20),.49,.47,gold)
    if(s%40===0)k.shell.beam(p(j*43,-60),p(j*43,17),1.4,2,dark)
  }
}

export function millDistrict(k:District){
  lightPoles(k,60,'right')
  for(let s=k.start;s<k.end;s+=10){
    const p=k.base(s),zone=k.zone(s),rng=random(s*73+531)
    const fork=k.path.fork(s)
    const rotor=zone==='rotors'||zone==='hammerworks',final=zone==='assembly'
    for(const j of sides){
      spine(k,s,Math.min(s+10,k.end),j)
      if(s%100===0){
        const center=p(j*(135+139*rng()),-130)
        const cooler=rng()>.56
        if(k.space.free(center,49))stack(k,center,150+90*rng(),cooler?27+rng()*13:8+rng()*5,cooler)
      }
      if(zone==='furnace'&&s%100===(j===1?40:0))smelter(k,s,j)
      if(s%100===50&&zone!=='furnace'){
        const d=j*((final?85:51)+38*rng())
        if(k.space.free(p(d),44))factory(k,p,d,18+rng()*34,4+Math.floor(rng()*3))
      }
      if(zone==='yard'&&s%100===(j===1?20:70)){
        const o=p(j*(29+14*rng()),-72)
        if(k.space.free(o,10))stack(k,o,111+rng()*66,5+rng()*2,false)
      }
    }
    if(!fork&&!k.inside(s)&&s%200===(rotor?60:120))conveyor(k,p,19+rng()*16,rng()*.37-.18)
    if((rotor||final)&&s%200===20){
      const j=s%400===20?1:-1
      const r=15+12*rng()
      const center=p(j*(r+(final?47:21)),8+r*.35)
      if(k.space.free(center,r+3))turbine(k,center,r,k.path.base(s).heading-j*.72,j)
    }
    if(zone==='hammerworks'&&s%50===0){
      for(const j of sides){
        k.shell.beam(p(j*18,-14),p(j*17,20),1.8,2,rust)
        k.shell.beam(p(j*17,20),p(j*4,23),1.2,1.45,steel)
        k.lit.beam(p(j*16,19),p(j*5,21.5),.64,.4,fire)
        k.shell.tube(p(j*17,-17),p(j*17,8),2,2,dark,10)
      }
      k.shell.beam(p(-5,23),p(5,23),2,1.42,orange)
    }
    if(final&&s>11420&&s%40===0){
      k.halo(p,0,1,20,1.09,s%80?fire:gold,32,-.14)
      for(const j of sides)k.shell.beam(p(j*20,-14),p(j*20,2),2,2,dark)
    }
  }
}
