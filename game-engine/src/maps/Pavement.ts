import * as THREE from 'three'
import {contains,type Lane} from './Course'
import { Batch, white,frame } from './Geometry'
import type { District } from './District'
import { rigNames } from './Motion'

const sides=[-1,1] as const
const dark=0x202c39

function section(k:District,s:number,lane:Lane,dir:number) {
  // Read the correct one-sided cross section at exact deck and fork boundaries.
  const r=k.path.section(s+dir*.00001,lane)
  const base=k.path.base(s)
  const p=frame(base.x+base.rightX*r.center,r.y,base.z+base.rightZ*r.center,base.heading)
  return {r,p}
}
type Row=ReturnType<typeof section>

function ribbon(k:District,s:number,e:number,a:Row,b:Row,shade:number,jump:boolean,bridge:boolean) {
  const {edge,base,metal,accent}=k.palette
  const {shell,lit,mark}=k
  const p=a.p,q=b.p,w=a.r.half,t=b.r.half
  const steel=k.c.biome!=='bay'
  const left=w<6.5?.255:0,right=1-left
  k.road.quad(p(-w),p(w),q(t),q(-t),shade,[left,s/18,right,e/18])
  shell.quad(p(-w,-.97),p(w,-.97),q(t,-.97),q(-t,-.97),base)
  for(const h of sides){
    const A=(d:number,y=0)=>p(h*(w+d),y)
    const B=(d:number,y=0)=>q(h*(t+d),y)
    const guarded=h===-1?a.r.left:a.r.right
    const line=jump||!guarded?accent:edge
    shell.quad(A(0),B(0),B(0,-.92),A(0,-.92),base)
    shell.quad(A(0,-.92),B(0,-.92),B(-.8,-1.48),A(-.8,-1.48),metal)
    if(steel || bridge)lit.quad(A(.01,-.53),B(.01,-.53),B(.01,-.42),A(.01,-.42),line)
    if(!k.near){
      if(guarded)shell.quad(A(-.25),B(-.25),B(-.25,.96),A(-.25,.96),metal)
      continue
    }
    if(s%4===0||jump||!guarded){
      const c=s%4===0?(guarded&&!jump?metal:0xffbd26):dark
      mark.quad(A(-.28,.014),A(-.76,.014),B(-.76,.014),B(-.28,.014),c)
    }
    if(!guarded){
      lit.quad(A(-.11,.025),A(-.24,.025),B(-.24,.025),B(-.11,.025),line)
      continue
    }
    if(steel){
      shell.quad(A(-.25),B(-.25),B(-.14,.38),A(-.14,.38),0x576472)
      shell.quad(A(-.14,.38),B(-.14,.38),B(-.14,.87),A(-.14,.87),base)
      shell.quad(A(-.18,.88),B(-.18,.88),B(.26,.88),A(.26,.88),metal)
      lit.quad(A(-.19,.66),B(-.19,.66),B(-.19,.78),A(-.19,.78),line)
      if(s%6===0)shell.beam(A(.05,-.86),A(.05,1.08),.48,.4,metal)
    }else{
      const ys=[.34,.45,.54,.63,.72,.83,.91]
      for(let i=1;i<ys.length;i++){
        const x=i%2?-.16:-.27,z=i%2?-.27:-.16
        shell.quad(A(x,ys[i-1]),B(x,ys[i-1]),B(z,ys[i]),A(z,ys[i]),i%2?0x98a3ac:0xe2e6e9)
      }
      if(s%4===0){
        shell.beam(A(-.03,-.42),A(-.03,1),.15,.18,0x8a9395)
        if(s%12===0)lit.beam(A(-.13,.95),A(-.13,1.06),.14,.14,0xff621e)
      }
    }
  }
}

function vault(k:District,a:Row,b:Row,s:number,e:number,partial:boolean,entry:boolean){
  const {metal,edge,base}=k.palette
  const arch=(row:Row,angle:number,delta=0)=>row.p(Math.cos(angle)*(row.r.half+1+delta),2.4+Math.sin(angle)*(7+delta))
  const n=12
  const band=entry||s%20===0
  for(let j=0;j<n;j++){
    if(partial&&j>7)continue
    const u=j/n*Math.PI,v=(j+1)/n*Math.PI
    k.shell.quad(arch(a,u),arch(a,v),arch(b,v),arch(b,u),band?0x344251:j>3&&j<9?base:0x6a7477)
    if(k.near&&band)k.shell.quad(arch(a,u),arch(a,v),arch(a,v,entry?2:.4),arch(a,u,entry?2:.4),metal)
    if(k.near&&(j===3||j===8)&&s%12<8){
      const mid=(u+v)*.5
      k.lit.quad(arch(a,mid-.026,-.07),arch(a,mid+.026,-.07),arch(b,mid+.026,-.07),arch(b,mid-.026,-.07),0xfff7d8)
    }
  }
  for(const h of sides){
    const P=(d:number,y:number)=>a.p(h*(a.r.half+d),y),Q=(d:number,y:number)=>b.p(h*(b.r.half+d),y)
    if(partial&&h===-1){
      if(s%12===0)k.shell.beam(P(.26,-.6),arch(a,8*Math.PI/n),.42,.57,metal)
      continue
    }
    k.shell.quad(P(1,-1),Q(1,-1),Q(1,2.42),P(1,2.42),band?base:metal)
    k.lit.quad(P(.97,1.38),Q(.97,1.38),Q(.97,1.57),P(.97,1.57),edge)
    if(k.c.biome!=='bay'&&k.near&&s%12===0)k.glow.quad(P(-.3,.042),P(-a.r.half,.042),Q(-b.r.half,.042),Q(-.3,.042),0xffe5c3)
    if(k.c.biome==='bay'&&k.near && s%12<8){
      k.glow.quad(P(-.3,.035),P(-a.r.half,.035),Q(-b.r.half,.035),Q(-.3,.035),
        0xb8ddfc,[0,(s%12)/8,1,(s%12+e-s)/8])
    }
    if(k.c.biome==='bay'&&k.near){
      k.shell.quad(P(.9,.04),Q(.9,.04),Q(.9,.64),P(.9,.64),0x263945)
      if(s%8===0){
        k.shell.beam(P(.94,.63),P(.94,2.41),.058,.14,0x354559)
        k.lit.beam(P(.85,1.9),P(.85,2.19),.14,.08,0xd9f8ff)
      }
    }
  }
}

export function pave(k:District){
  const {path,c}=k
  for(let s=k.start;s<k.end;){
    const f=path.fork(s)
    const e=Math.min(k.end,s+2)
    for(let n=0;n<(f?2:1);n++){
      const lane=n as Lane
      const deck=path.decks.find(d=>d.lane===lane&&s>=d.s-d.length/2&&s<d.s+d.length/2)
      if(deck)continue
      const a=section(k,s,lane,1),b=section(k,e,lane,-1)
      if(a.r.gap)continue
      const structure=c.structures.find(r=>r.lane===lane&&contains(r,s))
      const tunnel=structure?.kind==='tunnel',arcade=structure?.kind==='gallery'
      const ramp=c.flights.find(j=>j.lane===lane&&s>=j.lip-j.ramp&&s<j.lip)
      const shade=tunnel?(c.biome==='bay'?0xc2d2e2:0x929496):arcade?0xc6cbcf:white
      ribbon(k,s,e,a,b,shade,!!ramp,structure?.kind==='bridge')
      if(tunnel||arcade)vault(k,a,b,s,e,arcade,s===structure.start||e===structure.end)
      for(const j of c.flights){
        if(j.lane!==lane)continue
        const r=s===j.lip+j.gap?a:e===j.lip?b:null
        if(r){
          const w=r.r.half
          k.shell.quad(r.p(-w,-1.3),r.p(w,-1.3),r.p(w),r.p(-w),0x202f3b)
          k.lit.beam(r.p(-w,.025),r.p(w,.025),.23,.09,k.palette.edge)
        }
      }
      if(ramp&&s%8===0&&k.near)for(const h of sides){
        const w=a.r.half*.67
        const edge=(x:number,sec:Row)=>sec.p(h*x*w,.045)
        k.lit.quad(edge(1,a),edge(.77,a),edge(.38,b),edge(.61,b),0xffbf22)
      }
    }
    s=e
  }
}

function panel(k:District,s:number,text:string,en:string,lane:Lane=0,width=10){
  if(!k.owns(s))return
  const p=k.at(s,lane),w=k.path.section(s,lane).half
  const h=7.8,x=(w*.46)
  k.shell.beam(p(w,-.45),p(w,h+.3),.26,.34,0x4c5663)
  k.shell.beam(p(w,h),p(x-width*.52,h),.24,.34,k.palette.metal)
  k.sign(p,k.bank.panel(text,en),x,h,-.29,width)
}
function gate(k:District,s:number,id:number){
  if(!k.owns(s))return
  const p=k.at(s),w=k.path.section(s).half
  const cp=id>=0,finish=id===-2
  const {edge,accent,metal,base}=k.palette
  const h=cp?7.8:10.6
  for(const j of sides){
    const P=(x:number,y:number,z=0)=>p(j*(w+x),y,z)
    k.shell.beam(P(.07,-1.24),P(1.34,h),.78,1.15,base)
    k.shell.beam(P(1.48,-1.3,2),P(1.34,h),.65,.87,metal)
    k.shell.beam(P(1.34,h),P(-2,h+1),.85,1.32,metal)
    k.lit.beam(P(.08,.4,-.64),P(1.28,h,-.64),.29,.35,cp?edge:accent)
    if(!cp){
      k.shell.beam(P(1,-1,-3),P(1,h-1),.64,.78,metal)
      for(let l=0;l<4;l++)k.lit.beam(P(-1-l*.4,h-.24,-.96),P(-.6-l*.4,h+.6,-.96),.16,.24,accent)
    }
  }
  k.shell.beam(p(-w-1,h),p(w+1,h),1.3,1.1,base)
  if(cp){
    const marker=new Batch()
    marker.beam(p(-w,h-.62),p(w,h-.62),.89,.18,edge)
    const g=marker.geometry()!
    const mat=k.bank.mats.lit
    const item=new THREE.Mesh(g,mat)
    k.root.add(item)
    k.onFrame.push((_,passed)=>{item.visible=passed<=id})
  }else {
    k.sign(p,k.bank.panel(finish?'终点':k.c.level.name,finish?'FINISH    /    EXTREME RUSH':'EXTREME RUSH    /    START'),0,h,-.83,14)
    for(let i=0;i<32;i++)for(let j=0;j<3;j++){
      const x=-w+w*2*i/32,z=j*.6
      k.mark.quad(p(x,.029,z),p(x+w/16,.029,z),p(x+w/16,.029,z+.6),p(x,.029,z+.6),(i+j)%2?white:dark)
    }
  }
}

export function directions(k:District){
  const {c}=k
  gate(k,c.spec.startLineS,-1)
  gate(k,c.spec.finishS,-2)
  c.spec.checkpointsS.forEach((s,i)=>gate(k,s,i))
  for(const zone of c.zones)panel(k,zone.start+104,zone.title,zone.code)
  for(const s of c.structures)panel(k,s.start-52,s.name,s.kind.toUpperCase(),s.lane)
  for(const d of c.devices)panel(k,d.s-d.length/2-85,rigNames[d.kind],'CAUTION    /    '+d.kind.toUpperCase(),d.lane)
  for(const j of c.flights)panel(k,j.lip-133,'断桥飞跃','JUMP    /    135 KM/H +',j.lane)
  for(const f of c.forks){
    const s=f.start-44
    if(k.owns(s)){
      const p=k.at(s)
      for(const j of sides){
        const x=j*10.9
        k.shell.beam(p(x,-1),p(x,9),.5,.45,k.palette.base)
        k.sign(p,j===f.side?k.bank.panel(f.label,'ALTERNATE',j):k.bank.panel(f.main,'MAIN LINE',j),j*5.4,8,-.35,10)
      }
      k.shell.beam(p(-11,8),p(11,8),.34,.8,k.palette.base)
    }
    if(k.owns(f.start)){
      const p=k.base(f.start),x=2*f.side
      k.shell.beam(p(x,.1),p(x,2.3),.36,.46,dark)
      for(let j=0;j<3;j++)k.lit.beam(p(x-.16,.4+j*.55,-.26),p(x+.16,.6+j*.55,-.26),.12,.15,0xffc42e)
    }
  }
  if(!k.near)return
  // Outer shoulder chevrons are attached to the moving tangent, not the global axes.
  for(let s=k.start+10;s<k.end;s+=20){
    const n=k.path.fork(s)?2:1
    for(let i=0;i<n;i++){
      const lane=i as Lane,p=k.path.pointAt(s,0,lane),r=k.path.section(s,lane)
      const turn=k.path.pointAt(s+16,0,lane).heading-p.heading
      if(Math.abs(turn)<.044||r.gap||k.inside(s,'tunnel'))continue
      const j=Math.sign(turn),h=p.heading+j*.41
      const anchor=k.at(s,lane)(j*(r.half+.35))
      const a=frame(anchor.x,anchor.y,anchor.z,h)
      k.shell.beam(a(0),a(0,2.46),.095,.12,0x737b80)
      k.shell.quad(a(-1.1,1.18),a(1.1,1.18),a(1.1,2.42),a(-1.1,2.42),dark)
      for(const x of [-.52,.46])for(const side of sides){
        k.lit.quad(a(x+j*.34,1.8+side*.5,-.024),a(x,1.8+side*.5,-.024),
          a(x-j*.41,1.8,-.024),a(x-j*.05,1.8,-.024),0xffcc4d)
      }
    }
  }
}
