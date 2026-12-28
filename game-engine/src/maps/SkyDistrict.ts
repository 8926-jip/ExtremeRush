import { frame,vec, type V, random, white } from './Geometry'
import type { District } from './District'
import { lightPoles } from './Structures'

// A tower skin folds around a tapered, leaning core. Terraces, rails and lift shafts
// are separate runs so the skyline retains the same outlines in both streaming tiers.
function spire(k:District,o:V,r:number,height:number,seed:number,detail:boolean){
  const rng=random(seed)
  const {shell,lit,glass}=k
  const angle=rng()*2,deviation=r*(rng()*.86-.43)
  const inlay=rng()>.55?0x07ddfb:0xff703a
  const steel=rng()>.25?0xd6e1e7:0x627b93
  const n=detail?14:8
  const p=frame(o.x,o.y,o.z,angle)
  const center=(h:number)=>p(deviation*h,h*height)
  const pt=(h:number,i:number,rad:number)=>{
    const t=i*2*Math.PI/n
    return p(Math.cos(t)*r*rad+deviation*h,height*h,Math.sin(t)*r*.72*rad)
  }
  const top=.51+rng()*.39
  shell.tube(center(-.14),center(.02),.07*r,r*.79,0x345069,n)
  lit.tube(center(-.081),center(-.072),.366*r,.41*r,inlay,n,false)
  const rings=[[0,.82],[.11,1],[.66,top+.16],[.976,top],[1,top*.78]]
  for(let h=1;h<rings.length;h++){
    const [lo,w]=rings[h-1],[hi,z]=rings[h]
    for(let j=0;j<n;j++){
      const cladding=h===4||j%5===0||j%7===0
      const mat=cladding?shell:glass
      const a=pt(lo,j,w),b=pt(lo,j+1,w),c=pt(hi,j+1,z),d=pt(hi,j,z)
      mat.quad(a,b,c,d,cladding?steel:0xebfcff,[0,0,Math.max(.5,r/22),(hi-lo)*height/47])
      if(detail&&h>1&&h<4&&j%4===0){
        shell.beam(a,d,.76,.71,steel)
        lit.beam(pt(lo,j,w+.034),pt(hi,j,z+.034),.27,.27,inlay,false)
      }
      if(h===4)shell.tri(c,d,center(1),steel)
    }
  }
  if(!detail)return
  for(const a of [.114,.644,.86,.974]){
    const rad=r*(a<.66?1-(1-top-.16)*(a-.11)/.55:top+.16*(.976-a)/.316)*.92
    shell.tube(center(a-.012),center(a+.004),rad*1.08,rad*1.1,steel,n)
    lit.tube(center(a+.004),center(a+.008),rad*1.101,rad*1.1,inlay,n,false)
  }
  shell.tube(center(.99),center(1.17),.95,.09,0x384b62,6)
  lit.tube(center(1.17),center(1.18),.29,.29,0xff4528,5)
}

function island(k:District,o:V,r:number,seed:number){
  const rng=random(seed),n=k.near?28:14
  const radius=Array.from({length:n},(_,i)=>.79+.09*Math.cos(i*11/n)+rng()*.17)
  const pt=(i:number,ring:number,h:number)=>{
    const u=i*Math.PI*2/n
    const b=radius[i%n]*r*ring
    return vec(o.x+Math.cos(u)*b,o.y+h*r+Math.sin(u*5)*r*.034,o.z+Math.sin(u)*b*.85)
  }
  const levels=[[.083,-1.32],[.49,-.65],[.68,-.56],[.81,-.3],[1,-.16],[.95,-.05],[.81,.04],[.51,.1],[.01,.12]]
  for(let i=0;i<n;i++){
    for(let j=1;j<levels.length;j++){
      const [a,h]=levels[j-1],[b,y]=levels[j]
      const col=j>5?0x79a457:j===3?0x748392:0x8e96a3
      const end=j>5?0xadd979:0xc4c1c3
      k.stone.quad(pt(i,a,h),pt(i+1,a,h),pt(i+1,b,y),pt(i,b,y),col,[i*.5,h*r/20,(i+1)*.5,y*r/20],end)
    }
  }
  for(let i=0;i<6;i++){
    const p=pt(Math.floor(rng()*n),.49,-.39)
    k.stone.tube(p.clone().add(vec(0,-r*(.39+rng()*.64),0)),p,r*.016,r*(.08+rng()*.16),0x777a7e,7,true,0xbfc1c3)
  }
  if(seed%3===0)spire(k,vec(o.x,o.y+r*.084,o.z),r*.17,r*1.42,seed,k.near)
  else {
    for(let j=0;j<(k.near?13:4);j++){
      const i=Math.floor(rng()*n),p=pt(i,rng()*.65,.05)
      const h=r*(.11+rng()*.25)
      const f=frame(p.x,p.y,p.z,rng()*6)
      for(let a=0;a<2;a++){
        const w=h*.3
        k.plants.quad(f(-w*(1-a),0,-w*a),f(w*(1-a),0,w*a),f(w*(1-a),h,w*a),f(-w*(1-a),h,-w*a),0xa6d39d,[.5,.01,.995,.51])
      }
    }
  }
}

// Banded blade-shaped grandstand following the centre line and real road grade.
function stadium(k:District,s:number,e:number){
  for(const sign of [-1,1]){
    const p=k.at(s),q=k.at(e)
    const width=k.path.section(s).half+6
    const P=(d:number,h:number)=>p(sign*(width+d),h)
    const Q=(d:number,h:number)=>q(sign*(width+d),h)
    k.shell.quad(P(0,-12),Q(0,-12),Q(0,2),P(0,2),0x374b60)
    k.lit.quad(P(-.05,.41),Q(-.05,.41),Q(-.05,1.37),P(-.05,1.37),s%40===0?0xff592c:0x13cfff)
    for(let j=0;j<6;j++){
      const d=j*3,h=j*2.1+2
      k.shell.quad(P(d,h),Q(d,h),Q(d+3,h+2.1),P(d+3,h+2.1),(s+j*20)%60===0?0x2b789b:0x28415a)
      if(k.near){
        k.shell.beam(P(d,h),Q(d,h),.18,.29,white,false)
        const u=(j%4)*.25
        k.crowd.quad(P(d+.5,h+.33),Q(d+.5,h+.33),Q(d+.5,h+2.42),P(d+.5,h+2.42),
          white,[s/33,u+.002,e/33,u+.248])
        k.crowd.quad(P(d+1.8,h+1.22),Q(d+1.8,h+1.22),Q(d+1.8,h+3.46),P(d+1.8,h+3.46),
          0xc9d7df,[s/29,u+.002,e/29,u+.248])
      }
    }
    k.shell.quad(P(18,14.5),Q(18,14.5),Q(18,22),P(18,22),0x324452)
    k.shell.quad(P(-1,19),Q(-1,19),Q(22,23),P(22,23),0xf2f8ff)
    k.shell.beam(P(-1,19),Q(-1,19),.94,1.2,0x18232f)
    k.lit.beam(P(-1.48,18.72),Q(-1.48,18.72),.34,.16,0xfff1c9)
    k.shell.beam(P(18,2),P(19,30),.7,.86,white)
    k.shell.beam(P(19,30),P(1,19),.14,.14,0x9cbbc8)
  }
}

function canyon(k:District,s:number,e:number){
  // Jagged walls in several strata. Leave a continuous tunnel cut-out within the road envelope.
  const width=(v:number)=>24+6*Math.sin(v*.023)+3*Math.sin(v*.039)
  const seam=(v:number)=>21+Math.sin(v*.03)*17+Math.sin(v*.061)*6
  for(const j of [-1,1]){
    const f=(v:number,h:number,d:number)=>{
      const p=k.base(v)
      return p(j*(d+width(v)+8*(1+Math.sin(v*.071+j+h*.1))),h)
    }
    const profile=(v:number)=>[[-215,39],[-40,4],[-20,1],[2,0],[seam(v),6],[seam(v)+5,13],[seam(v)+35,15],[seam(v)+42,32],[seam(v)+37,66]]
    const a=profile(s),b=profile(e)
    const P=(i:number)=>f(s,a[i][0],a[i][1]),Q=(i:number)=>f(e,b[i][0],b[i][1])
    for(let i=1;i<a.length;i++){
      const grass=i===5||i>6
      k.stone.quad(P(i-1),Q(i-1),Q(i),P(i),grass?0x658b59:0x828e97,[s/28,a[i-1][0]/23,e/28,a[i][0]/23],grass?0xa3cd86:0xadb8c4)
    }
    if(k.inside(s,'tunnel')){
      const p=k.base(s),q=k.base(e)
      k.stone.quad(P(5),Q(5),q(0,32),p(0,32),0x819573,[0,s/20,2,e/20])
    }
  }
}

function orbit(k:District,s:number){
  const f=k.at(s)
  const ring=k.c.structures.find(a=>a.kind==='ring')!
  if(s>=ring.start+90 && s<ring.end-115){
    // Radial suspension members make the scale of the spiral legible even in chase view.
    const from=k.at(ring.start)(-1440/(2*Math.PI),155)
    k.shell.beam(from,f(-16,-2),.63,.61,0xb8d1e0)
    if(s%160===0){
      const o=f(109,-120)
      if(k.space.free(o,40)){
        spire(k,o,26,180+(s%480)*.21,s,k.near)
        k.shell.beam(f(109,22),f(17,29),4.5,2,0x637e8a)
        k.shell.beam(f(17,29),from,1.36,1.65,white)
        k.lit.beam(f(109,20.96),f(17,27.96),1.1,.42,0x2fddff)
        k.shell.beam(f(17,29),f(16,-2),.61,.88,white)
      }
    }
  }
  if(s%160===0){
    k.halo(f,0,6,19,1,k.palette.edge,36,-.85)
    k.halo(f,0,6,21,.998,0xff9364,36,-.85)
  }
  for(const j of [-1,1]){
    k.shell.beam(f(j*9,-1),f(j*18,-6),.67,1.35,white)
    k.shell.beam(f(j*18,-6),f(j*21,1),.56,.85,0x5c7381)
    k.lit.beam(f(j*21,1),f(j*21,5),.34,.28,0x36e8ff)
  }
}
function axis(k:District){
  const ring=k.c.structures.find(v=>v.kind==='ring')!
  // One owner per view, even when the upper and lower decks are resident at the same time.
  if(!k.owns(ring.start+720))return
  const center=k.at(ring.start)(-1440/(2*Math.PI),-198)
  spire(k,center,62,430,67,true)
  const p=frame(center.x,center.y,center.z)
  for(let z=0;z<4;z++){
    const y=144+z*61,r=58+z%2*23
    for(let i=0;i<64;i++){
      const pt=(n:number,t:number,h:number)=>p(Math.cos(n*Math.PI/32)*t,y+h,Math.sin(n*Math.PI/32)*t)
      k.shell.quad(pt(i,r,0),pt(i+1,r,0),pt(i+1,r,8),pt(i,r,8),i%4===0?0x344456:0xe2eff4)
      k.shell.quad(pt(i,r,0),pt(i+1,r,0),pt(i+1,r-31,0),pt(i,r-31,0),0x8394a3)
      if(i%6!==0)k.lit.quad(pt(i,r+.1,1),pt(i+1,r+.1,1),pt(i+1,r+.1,3),pt(i,r+.1,3),0x52e9ff)
    }
  }
}

export function skyDistrict(k:District){
  axis(k)
  const zone=k.zone(k.start+20)
  if(zone==='metropolis'||zone==='stadium')lightPoles(k,50)
  for(let s=k.start;s<k.end;s+=10){
    // The stage boundaries are independent of the streaming cells.
    const z=k.zone(s),p=k.base(s)
    if(z==='metropolis'){
      if(s%50===0){
        for(const side of [-1,1]){
          const rng=random(s*31+side*73)
          const h=55+rng()*131,r=11+rng()*12
          const lo=p(side*(36+r+rng()*27),-30-rng()*62)
          if(k.space.free(lo,r*1.5))spire(k,lo,r,h,s+side,k.near)
          for(let j=1;j<=2;j++){
            const center=p(side*(j*124+109*rng()),-100-rng()*96,rng()*50)
            if(k.space.free(center,37))spire(k,center,13+12*rng(),110+rng()*235,s+j,false)
          }
        }
      }
      if(s%200===140){
        const side=s%400===140?-1:1
        const p=k.at(s),x=side*24
        k.shell.beam(p(x,-16),p(x,13),1,1,0x31475b)
        k.sign(p,side<0?k.bank.panel('轨道城','ORBITAL    /    01'):k.bank.panel('空港快线','SKYPORT    /    07'),x,11,-1,21)
      }
      if(s===100||s===270||s===980||s===1680){
        k.halo(p,0,3,17,1.06,0x29deff,48,-.91)
        k.halo(p,0,3,18.5,1.06,0xff6a34,48,-.91)
      }
      if(s%300===220){
        k.shell.beam(p(-126,27,-33),p(126,24,36),11,1.6,0x34465d)
        k.lit.beam(p(-126,26,-33),p(126,23,36),10.5,.3,0x28d6ff)
      }
    }
    if(z==='islands'||z==='launch'||z==='rift'){
      if(s%100===0){
        const rng=random(s*217)
        for(const side of [-1,1]){
          const radius=28+rng()*61
          const center=p(side*(radius+31+rng()*112),rng()*88-47)
          if(k.space.free(center,radius+7))island(k,center,radius,s+side*31)
        }
      }
      if(z==='rift')canyon(k,s,Math.min(s+10,k.end))
    }
    if(z==='orbit'&&s%40===0)orbit(k,s)
    if(z==='stadium'&&s%20===0){
      stadium(k,s,Math.min(k.end,s+20))
      if(s%100===0){
        for(const j of [-1,1]){
          const o=p(j*(100+85*k.rand()),-55)
          if(k.space.free(o,43))spire(k,o,22,120+k.rand()*94,s+j,false)
        }
      }
    }
  }
  for(const j of k.c.flights){
    if(!k.owns(j.lip+j.gap+14))continue
    const p=k.at(j.lip+j.gap+14,j.lane)
    k.halo(p,0,5,j.lane?8:13,1.23,0x40ffbe,32,-.66)
  }
}
