import type { District } from './District'

export function structures(k:District) {
  const {c,path,shell,lit,palette}=k
  const {metal,edge,base,accent}=palette
  const mill=c.biome==='mill'
  for(const a of c.structures){
    if(a.end<k.start||a.start>=k.end)continue
    if(a.kind==='tunnel'){
      for(const at of [a.start,a.end]){
        if(!k.owns(at))continue
        const p=k.at(at),w=path.section(at).half
        k.halo(p,0,2.4,w+1.05,7/(w+1),edge,44,-.25)
        for(const h of [-1,1]){
          shell.beam(p(h*(w+.75),-.4),p(h*(w+.75),4.4),.82,2.3,base)
          lit.beam(p(h*(w+.64),.4,-1.17),p(h*(w+.64),4.26,-1.17),.24,.23,edge)
        }
      }
    }
    if(a.kind!=='bridge')continue
    const length=a.end-a.start
    const tall=c.biome==='bay'
    const H=tall?96:mill?24:51
    const bays=Math.max(1,Math.round(length/(tall?410:200)))
    const stride=length/bays
    const arch=(s:number)=>6+(H-6)*Math.pow(Math.cos((s-a.start)/stride*Math.PI),2)
    for(let i=0;i<=bays;i++){
      const s=a.start+stride*i
      if(!k.owns(s))continue
      const p=k.at(s,a.lane),w=path.section(s,a.lane).half
      for(const sign of [-1,1]){
        const j=sign
        const tint=tall?0xf7f1de:mill?0xd56219:metal
        shell.beam(p(j*(w+2),-22),p(j*(w+3.5),H+5),2.45,3.5,tint)
        shell.beam(p(j*(w+3),H+5),p(j*1.5,H*.54),1.4,2,tint)
        shell.beam(p(j*(w+3),H*.43),p(j*1.5,H*.54),1.32,2,tint)
        lit.beam(p(j*(w+2),.4,-1.78),p(j*(w+3.46),H,-1.78),.39,.35,edge)
        shell.tube(p(j*(w+2),-116),p(j*(w+2),-6),3.5,2,tint,8)
        lit.tube(p(j*(w+3.5),H+5),p(j*(w+3.5),H+6),.65,.62,accent,8)
        if(k.near)for(let z=-1;z<=1;z+=2){
          shell.beam(p(j*(w+2),-5),p(j*(w+1),-1,z*16),.62,.68,base)
        }
      }
      shell.beam(p(-w-4,-3),p(w+4,-3),4,3,tintConcrete)
      shell.beam(p(-3,H*.54),p(3,H*.54),2,2,metal)
      if(tall)k.halo(p,0,H*.73,6,1.18,accent,24)
    }
    for(let s=a.start;s<a.end;s+=10){
      if(!k.owns(s))continue
      const e=Math.min(s+10,a.end)
      const p=k.at(s,a.lane),q=k.at(e,a.lane)
      const w=path.section(s,a.lane).half,l=path.section(e,a.lane).half
      for(const j of [-1,1]){
        const A=p(j*(w+3.4),arch(s)),B=q(j*(l+3.4),arch(e))
        shell.beam(A,B,.53,.49,tall?0xe8503a:metal,false)
        if(!k.near)continue
        shell.beam(p(j*(w+.45),-.24),A,.105,.105,tall?0xd35439:0x87bacc,false)
        shell.beam(p(j*w,-3),q(j*l,-3),.33,.56,base,false)
        shell.beam(p(j*w,-3),q(j*l,-.41),.24,.24,metal,false)
        if(mill)shell.beam(p(j*w,-.41),q(j*l,-3),.24,.24,metal,false)
      }
    }
  }
}
const tintConcrete=0x87929c

// Repeatable city and road fixtures. Shared by the three art sets.
export function lightPoles(k:District,spacing:number,side:'both'|'right'='both'){
  if(!k.near)return
  for(let s=Math.ceil(k.start/spacing)*spacing;s<k.end;s+=spacing){
    if(k.inside(s)||k.path.fork(s)||k.c.devices.some(d=>Math.abs(d.s-s)<d.length*.5+9))continue
    const r=k.path.section(s),p=k.at(s)
    if(r.gap||!r.left||!r.right||k.c.flights.some(j=>Math.abs(j.lip-s)<95))continue
    for(const j of (side==='both'?[-1,1]:[1])){
      const f=(x:number,y:number)=>p(j*(r.half+x),y)
      k.shell.tube(f(.36,-1),f(.35,6),.145,.085,0x555e69,6)
      k.shell.beam(f(.35,6),f(-.17,6.68),.12,.18,0x8f9dab)
      k.shell.beam(f(-.17,6.68),f(-2.6,7.15),.16,.17,0x8f9dab)
      k.shell.beam(f(-2.38,7.12),f(-3.7,7.12),.35,.23,0x364458)
      k.lit.beam(f(-2.5,7),f(-3.62,7),.36,.064,0xffebce)
    }
  }
}
