import type {District} from './District'
import { frame, random, white, type Frame,type V } from './Geometry'
import { shore } from './Shore'
import { lightPoles } from './Structures'
import { palm } from './BayPlants'

const steel=0x637388,salt=0xf8f2df,ink=0x1b3545,red=0xee4933,amber=0xffb91e
const sides=[-1,1]

function tower(k:District,o:V,yaw:number,r:number,h:number,seed:number,detailed=false){
  const q=frame(o.x,o.y,o.z,yaw)
  const rand=random(seed)
  const size=rand()>.65?1.26:.89
  const tint=[0xc2e3f0,0x83979e,0x98b9ce,0xd5dcd1,0x78a1bd][Math.floor(rand()*5)]
  const skin=rand()>.48?white:0xe6cfaf
  const n=rand()<.25?12:8
  const edge=(i:number,d:number,y:number,scale=1)=>{
    const a=(i+.5)*Math.PI*2/n
    const x=Math.cos(a),z=Math.sin(a)
    return q(Math.sign(x)*Math.pow(Math.abs(x),.46)*(scale*r+d),y,Math.sign(z)*Math.pow(Math.abs(z),.46)*(scale*r*size+d))
  }
  const crown=rand()>.56
  for(let i=0;i<n;i++){
    const a=(y:number,d=0,scale=1)=>edge(i,d,y,scale)
    const b=(y:number,d=0,scale=1)=>edge(i+1,d,y,scale)
    const repeats=Math.max(.4,Math.round(a(0).distanceTo(b(0))/12*2)/2)
    k.glass.quad(a(-6),b(-6),b(h),a(h),tint,[0,0,repeats,h/42],white)
    k.shell.quad(a(-38),b(-38),b(-6),a(-6),0x9ca295)
    k.shell.quad(a(h),b(h),b(h+2),a(h+2),skin)
    k.shell.tri(a(h+2),b(h+2),q(0,h+2),steel)
    if(crown){
      k.glass.quad(a(h+2,0,.73),b(h+2,0,.73),b(h+11,0,.73),a(h+11,0,.73),tint,[0,0,repeats,.25])
      k.shell.tri(a(h+11,0,.73),b(h+11,0,.73),q(0,h+11),salt)
    }
    if(!detailed)continue
    k.shell.beam(a(-4,.14),a(h+2,.14),.45,.66,skin)
    for(let y=5;y<h;y+=7.8){
      k.shell.quad(a(y),b(y),b(y,.96),a(y,.96),ink)
      k.shell.quad(a(y,.96),b(y,.96),b(y+.52,.96),a(y+.52,.96),skin)
    }
  }
  if(crown&&h>75){
    k.shell.tube(q(0,h+10),q(0,h+24),.64,.08,steel,8)
    k.lit.tube(q(0,h+23),q(0,h+24),.24,.23,red,8)
  }
}

function retail(k:District,p:Frame,j:number,seed:number){
  const x=j*24,f=(u:number,h:number,v:number)=>p(x+j*u,h,v)
  const tint=[red,0x30949f,amber,0x245a8e][seed%4]
  k.shell.beam(f(0,-7,-14.97),f(0,-7,14.97),11,23,salt)
  k.glass.quad(f(-5.57,.2,-14.8),f(-5.57,.2,14.8),f(-5.57,3.8,14.8),f(-5.57,3.8,-14.8),white,[0,0,2.1,.07])
  k.shell.beam(f(-6.6,4,-15),f(-6.6,4,15),4,.34,tint)
  k.shell.beam(f(-8.54,3.74,-15),f(-8.54,3.74,15),.23,.48,tint)
  for(let z=-14;z<15;z+=4)k.shell.beam(f(-5.74,-.2,z),f(-5.74,4,z),.28,.27,salt)
  k.lit.beam(f(-8.57,3.56,-15),f(-8.57,3.56,15),.08,.08,salt)
}

function crane(k:District,p:Frame,j:number){
  const at=(x:number,h:number,z=0)=>p(j*(x+38),h,z)
  const paint=0xf06932
  for(const a of sides){
    for(const b of sides){
      k.shell.beam(at(a*13,-5,b*8),at(a*8,34,b*4.2),1.35,1.69,paint)
      k.shell.beam(at(a*13,1,b*8),at(a*8,28,-b*4),.77,.96,paint)
      k.shell.beam(at(a*13,1,b*8),at(a*13,1,-b*8),.92,1.4,ink)
      k.shell.beam(at(a*8,34,b*4.2),at(a*3,52,b*3),1.15,1.27,paint)
      k.shell.beam(at(a*3,52,b*3),at(a*3,52,-b*3),.87,.89,paint)
    }
    k.shell.beam(at(-20,32,a*4),at(54,32,a*4),1.1,1.6,paint)
    k.shell.beam(at(-20,35,a*4),at(54,35,a*4),.72,.87,salt)
    for(let i=0;i<18;i++){
      const x=i*4-19
      k.shell.beam(at(x,32,a*4),at(x+4,35,a*4),.36,.4,paint)
    }
    for(const x of [-19,24,47])k.shell.beam(at(0,52,a*3),at(x,35,a*4),.18,.17,ink)
    k.shell.beam(at(14,32,a*1.4),at(14,18,a*1.4),.14,.13,steel)
  }
  k.shell.beam(at(0,32,-5),at(0,32,5),15,2,ink)
  k.shell.beam(at(14,31,-4),at(14,31,4),5,2,amber)
  k.shell.beam(at(14,17,-6),at(14,17,6),2.7,2.61,0x277184)
  k.glass.quad(at(-9,27,-5),at(-4,27,-5),at(-4,32,-5),at(-9,32,-5),white,[0,0,.35,.12])
}

function cargo(k:District,p:Frame,j:number,seed:number){
  const r=random(seed)
  for(let col=0;col<3;col++){
    const rows=1+Math.floor(r()*4)
    for(let row=0;row<rows;row++){
      const color=[0xa74432,0x256991,0x386e67,0xe5e1d1,0xe4a733,0x887e75][Math.floor(r()*6)]
      const x=j*(17.7+col*3.5)
      const y=1.27+row*2.62
      k.shell.beam(p(x,y,-6),p(x,y,6),2.52,2.56,color)
      if(!k.near)continue
      for(const a of sides){
        k.shell.beam(p(x+a*.4,y-1.17,-6.04),p(x+a*.4,y+1.13,-6.04),.073,.08,0xbfc4bf)
        k.shell.beam(p(x+a*1.18,y-1.25,-6.04),p(x+a*1.18,y+1.24,-6.04),.1,.11,ink)
      }
      if(col===0)for(let z=-5.85;z<=6;z+=.74){
        k.shell.beam(p(x-j*1.28,y-1.16,z),p(x-j*1.28,y+1.16,z),.11,.095,color,false)
      }
    }
  }
}

function lighthouse(k:District,o:V,h:number){
  const f=frame(o.x,o.y,o.z)
  k.lathe(o,[[-55,12,steel],[-2,12,steel],[0,9,salt],[2,8,salt],[h*.28,6.5,salt],
    [h*.48,5.9,red],[h*.71,5.45,salt],[h*.94,5.06,red],[h,5,salt],[h+.76,7.5,ink],[h+1.6,7.5,salt],
    [h+1.6,4,ink],[h+7,4,ink],[h+7.6,5,red],[h+11,.3,red]],20)
  k.lit.tube(f(0,h+2.2),f(0,h+6.87),4.06,4.06,0xfff2ae,20,false)
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9,q=(r:number,y:number)=>f(r*Math.cos(a),h+y,r*Math.sin(a))
    k.shell.beam(q(7.42,1.5),q(7.42,3.06),.12,.16,ink)
    k.shell.beam(q(4.1,1.5),q(4.1,7),.21,.23,ink)
  }
  k.shell.tube(f(0,h+3),f(0,h+3.24),7.46,7.46,ink,18,false)
  k.glow.quad(f(-12,h-8,-4.1),f(12,h-8,-4.1),f(12,h+16,-4.1),f(-12,h+16,-4.1),0xffee90)
}
function sail(k:District,o:V,yaw:number,h:number){
  const p=frame(o.x,0,o.z,yaw)
  for(const j of sides){
    const a=p(j*2.55,1.74,-6),b=p(j*2.3,1.08,4)
    k.shell.quad(a,b,p(j*1.46,-.46,4),p(j*1.48,-.46,-6),white)
    k.shell.tri(b,p(0,1.52,9),p(j*1.46,-.46,4),salt)
    k.shell.tri(p(j*1.46,-.46,4),p(0,1.52,9),p(0,-.46,7),white)
    k.shell.tri(p(.2,2.6),p(0,h),p(j*.71,3.4,j*7),j>0?salt:0xef6130)
    k.glow.quad(p(-2,0,-5),p(2,0,-5),p(3.3,.25,-16),p(-3.3,.25,-16),0xaacbcc)
  }
  k.shell.beam(p(0),p(0,h+1),.16,.18,ink)
}

export function bayDistrict(k:District){
  shore(k)
  lightPoles(k,50)
  for(let s=k.start;s<k.end;s+=10){
    const p=k.base(s),yaw=k.path.base(s).heading,zone=k.zone(s)
    const rand=random(s*43+317)
    if(zone==='marina'||zone==='promenade'){
      if(s%60===0){
        const a=p(47+rand()*16,-6)
        if(k.space.free(a,29))tower(k,a,yaw,10+rand()*7,21+rand()*68,s,k.near)
        for(let n=0;n<2;n++){
          const d=p(96+n*69+rand()*43,-14,rand()*48)
          if(k.space.free(d,41))tower(k,d,yaw+rand(),13+rand()*13,41+rand()*143,s+n+71)
        }
      }
      if(s%40===20&&k.near&&s%200!==100)retail(k,p,1,Math.floor(s/40)%4)
      if(s%200===100&&k.near){
        k.shell.beam(p(24,-4,-16),p(24,-4,16),14,8,salt)
        for(let z=-12;z<=12;z+=8){
          k.shell.tube(p(21,0,z),p(21,3.2,z),.061,.056,steel,6)
          k.shell.tube(p(21,2.73,z),p(21,3.71,z),2.54,.06,z>0?0x19adbc:0xe84c3d,9)
          k.shell.tube(p(21,.12,z),p(21,1,z),.18,.18,steel,6)
          k.shell.tube(p(21,1,z),p(21,1.1,z),1.02,1.02,salt,10)
        }
      }
      if(s%100===0)sail(k,p(-69-rand()*86),yaw+rand()*2,12+rand()*9)
    }
    if(zone==='express'&&s%200===0){
      const o=p(-128-rand()*75)
      if(k.space.free(o,18))sail(k,o,rand()*6,14+rand()*14)
    }
    if(zone==='docks'){
      if(s%160===40)crane(k,p,-1)
      if(s%20===0&&s%100!==20)cargo(k,p,1,s)
      if(s%100===0)cargo(k,p,-1,s+1)
      if(s%140===0){
        const o=p(69,0)
        if(k.space.free(o,31))tower(k,o,yaw,16,18+15*rand(),s)
      }
    }
    if(zone==='suspension'&&s%200===0){
      const j=s%400===0?1:-1
      sail(k,p(j*(62+rand()*90)),yaw+1.2*rand(),22+rand()*11)
    }
    if(zone==='subsea'){
      if(s%50===0&&k.inside(s,'tunnel')){
        const w=k.path.section(s).half
        for(const j of sides){
          const X=j*(w+.74)
          k.shell.beam(p(X,.41,-3),p(X,.41,3),.38,.82,0x435662)
          k.lit.beam(p(X,1.94,-3),p(X,1.94,3),.26,.33,s%100?0x33fdd4:0xff9759)
        }
      }
      if(s===7520||s===9180){
        for(const j of sides){
          const x=19*j
          k.shell.tube(p(x,-38),p(x,16),6,4.4,steel,14)
          for(let a=0;a<6;a++)k.shell.tube(p(x,10+a),p(x,10.56+a),4.7,4.7,salt,14,false)
          k.shell.beam(p(x,14),p(j*9.8,14),1.5,1.6,0xeae9d8)
        }
        k.shell.beam(p(-16,14),p(16,14),1.66,1.6,salt)
      }
    }
    if(zone==='promenade'){
      if(s===13860||s===14360)lighthouse(k,p(-36),s===13860?44:69)
      if(s%20===0&&s>14040){
        for(const j of sides){
          const x=13.8*j
          k.shell.beam(p(x,.26),p(x,8),.16,.15,steel)
          k.lit.quad(p(x,2.7),p(x+j*1.2,2.7),p(x+j*1.73,7.92),p(x,7.92),s%40?red:0x1fa6c3)
        }
        if(s%80===0)palm(k,p(-24),s*31,1.4)
      }
    }
  }
}
