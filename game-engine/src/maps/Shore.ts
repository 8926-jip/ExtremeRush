import type { District } from './District'
import { frame,random,type Frame,type V } from './Geometry'
import { bush,palm } from './BayPlants'

const stone=0xc6bc9b,green=0x93ae68,concrete=0xb7bab4,rim=0xf9fbec
const sides=[-1,1]
const wave=(s:number)=>Math.sin(s*.019)+.49*Math.sin(s*.067+2.68)+.17*Math.cos(s*.17)

function bluff(k:District,origin:V,r:number,h:number,seed:number){
  const f=frame(origin.x,-4,origin.z,seed)
  const n=k.near?18:12
  const rng=random(seed)
  const base=rng()*6
  const contour=Array.from({length:n},(_,i)=>{
    const a=i*Math.PI*2/n
    const rough=Math.sin(a*4+base)*.12+.08*rng()+Math.sin(a*7)*.065
    const z=(.67+.32*rng())*Math.sin(a),x=Math.cos(a)
    const y=h*(.82+.14*rng()+.06*Math.sin(a*4))
    return [1,.96,.86,.74,.61,.44,.13,0].map((u,j)=>{
      const d=r*u*(.84+rough+rng()*.09)
      return f(x*d+j*r*.022,[0,6,h*.28,h*.57,y*.87,y,y*1.04,h][j],z*d)
    })
  })
  for(let i=0;i<n;i++){
    const a=contour[i],b=contour[(i+1)%n]
    for(let j=0;j<a.length-1;j++){
      k.stone.quad(a[j],b[j],b[j+1],a[j+1],j<1?0x898877:j>4?0x77865e:stone,
        [i*.83,j*2,(i+1)*.83,j*2+2],j>3?green:0xebdec2)
    }
    if(k.near&&i%2===0)bush(k,a[5],6,5,rng()*6)
  }
}

function outcrop(k:District,v:V,s:number,r:number){
  const q=frame(v.x,v.y,v.z,s*2.4)
  const noise=random(47*s)
  const count=8
  const vertices=Array.from({length:count},(_,i)=>{
    const a=i*Math.PI/4,x=r*Math.cos(a),z=r*Math.sin(a)
    return [q(x*.64,-r*1.6,z*.72),q(x*.95,r*(-.36+.3*noise()),z),q(x*.82,r*(.28+noise()*.28),z*.85),q(x*.52,r*(.62+noise()*.18),z*.62)]
  })
  for(let i=0;i<count;i++){
    const a=vertices[i],b=vertices[(i+1)%count]
    for(let n=0;n<3;n++)k.stone.quad(a[n],b[n],b[n+1],a[n+1],n<1?0x858070:0xb9b79e,[0,n*.5,r*.24,n*.5+.5],0xd1c5ac)
    k.stone.tri(a[3],b[3],q(0,r*.68),stone)
  }
}

function shelf(k:District,s:number,e:number,j:number,up:boolean){
  const zone=k.zone(s),cliff=zone==='cliffs'||zone==='summit'
  const land=zone==='express'||cliff
  const width=cliff?38:zone==='express'?62:zone==='docks'?100:93
  const seeded=(m:number)=>{
    const a=k.path.base(m),f=k.base(m),w=k.path.section(m).half
    const n=wave(m+21*j),v=wave(m+60*j)
    const point=(x:number,y:number)=>f(j*(w+x),y)
    if(land&&up){
      const top=cliff?41+23*n:18+13*n
      return [point(-.04,-.41),point(1.9,-.35),point(3.2+n*.63,.57+.35*v),
        point(5.4+n*1.4,4.87+v*1.23),point(9.4+v*2,Math.max(5.47,top*.51)),point(14+v*4,Math.max(6.64,top*.71)),
        point(21+v*5,top),point(width,top+12*n),point(width+20,top*.72),point(width+32,-a.y-5)]
    }
    if(land){
      const drop=-a.y
      return [point(-.05,-.5),point(1.4,-.62),point(2.35+n*.46,-1.84),
        point(4.34+v*.94,drop*.28),point(8.5+v*3,drop*.68),
        point(16+n*7,drop+1.8),point(23+n*9,drop+1.31),point(34+n*10,drop-1.35)]
    }
    const ledge=up?width:zone==='docks'?76:zone==='promenade'?39:18
    return [point(-.1,-.43),point(.82,-.36),point(1.1,.01),point(4,.04),point(4.4,-.04),
      point(ledge-.71,-.24),point(ledge,-.33),point(ledge+.8,-a.y-3)]
  }
  const a=seeded(s),b=seeded(e)
  for(let i=0;i<a.length-1;i++){
    const t=land?(up?(i>4?green:0xd2c7aa):i>4?0xe9d0a4:stone):
      i===3?0x6e9264:i<2?0x7a8384:i===5?rim:concrete
    const length=Math.max(.08,a[i].distanceTo(a[i+1]))
    const m=land||i===6?k.stone:k.shell
    m.quad(a[i],a[i+1],b[i+1],b[i],t,[0,s/7,length/7,e/7],t)
  }
  if(!land&&k.near){
    k.shell.beam(a[3],b[3],.09,.08,rim,false)
    if(!up){
      const left=a[5],right=b[5]
      const y=left.clone();y.y+=1.2
      const z=right.clone();z.y+=1.2
      k.shell.beam(left,y,.12,.11,0x354555)
      k.shell.beam(y,z,.12,.12,0x5a6874,false)
    }
  }
  if(up&&land&&s%8===0&&k.near){
    const r=random(4711+(s/8)*59738)
    if(r()<.34)outcrop(k,a[2].clone().lerp(a[3],.38),s,.89+1.84*r())
    if(r()>.71)outcrop(k,a[3].clone().lerp(a[4],.25),s+57,1.84+2.21*r())
  }
  if(!up&&land&&s%10===0){
    const p=k.base(s),w=k.path.section(s).half
    k.shell.beam(p(j*(w-.06),-1.14),p(j*(w+1.8),-3.51),.57,.74,concrete)
    k.shell.beam(p(j*(w+1.8),-3.51),p(j*(w+1.8),-27),.8,.62,0x8e8c7f)
  }
  const rand=random(1873*s+247*j)
  if(land&&up&&s%8===0){
    if(k.near&&rand()>.26){
      const base=a[2].clone()
      base.y-=.69
      bush(k,base,1.32+1.64*rand(),1.33+1.74*rand(),s)
      bush(k,base.clone().lerp(a[1],.64),1.3+1.26*rand(),1.57,s+6)
    }
    if(s%20===0){
      a[5].y-=.73
      a[6].y-=1
      bush(k,a[5],6+rand()*8,1.5+rand(),s,true)
      bush(k,a[6],4+rand()*6,3+3*rand(),s)
    }
  }else if(!land&&zone!=='docks'&&s%20===0){
    const o=a[3]
    if(!k.path.fork(s)&&!k.inside(s))palm(k,o,s+13*j,up?.98:.83)
    if(k.near)bush(k,a[3],1.43,1.52,s)
  }
}

// Curving cuttings follow the sampled road edge. The roof crosses above the vault bore only.
function cutting(k:District,s:number,e:number){
  const r=k.base(s),q=k.base(e)
  const cross=(p:Frame,t:number,j:number)=>{
    const h=39+16*wave(t)
    return [p(0,h),p(j*9,h+3.5*wave(t+j*11)),p(j*16,h*.83),
      p(j*(19+wave(t)*2.7),8),p(j*(28+wave(t)*8),-31),p(j*39,-175)]
  }
  for(const j of sides){
    const a=cross(r,s,j),b=cross(q,e,j)
    for(let i=0;i<a.length-1;i++){
      k.stone.quad(a[i],a[i+1],b[i+1],b[i],i<2?green:stone,[0,s/10,2,e/10])
    }
  }
}
function mouth(k:District,s:number){
  const q=k.at(s)
  const w=k.path.section(s).half+1
  const h=39+16*wave(s)
  for(const j of sides){
    for(let i=0;i<8;i++){
      const xyz=(v:number)=>{
        const a=v*Math.PI/16
        return [q(j*Math.cos(a)*w,2.4+7*Math.sin(a)),q(j*Math.cos(a)*(w+1),2.4+8*Math.sin(a)),q(j*Math.cos(a)*16,h*(1-.17*Math.cos(a)))]
      }
      const [a,b,c]=xyz(i),[x,y,z]=xyz(i+1)
      k.shell.quad(a,b,y,x,0x999b98)
      k.stone.quad(b,c,z,y,stone,[0,i*.56,3,i*.56+.56],0xe1ddcd)
      if(i===0)k.stone.quad(q(j*w,-14),q(j*23,-14),c,a,stone,[0,0,1.9,5])
    }
  }
}

export function shore(k:District){
  for(let s=k.start;s<k.end;s+=4){
    const e=Math.min(s+4,k.end),zone=k.zone(s),p=k.base(s)
    if(zone==='subsea'||zone==='suspension')continue
    if(k.inside(s,'tunnel')){cutting(k,s,e);continue}
    const fork=k.path.fork(s)
    if(fork&&zone==='summit'){
      for(const lane of [0,1] as const){
        const a=k.path.section(s,lane),b=k.path.section(e-.0001,lane)
        const A=k.base(s),B=k.base(e)
        const drop=a.y-A().y,dropB=b.y-B().y
        const j=lane?-1:1
        const x=a.center+j*(a.half+.15),l=b.center+j*(b.half+.15)
        const spread=lane?8:13
        const foot=(m:number)=>wave(m*.68)*3
        const near=A(x,drop-.54),next=B(l,dropB-.54)
        const u=A(x+j*spread,drop-5+foot(s)),v=B(l+j*spread,dropB-5+foot(e))
        k.stone.quad(near,u,v,next,green,[0,s/8,2,e/8],stone)
        k.stone.quad(u,A(x+j*31,-192),B(l+j*31,-192),v,stone,[0,s/12,18,e/12])
        if(s%20===0)bush(k,u,7,4,s)
        if(lane===0&&s%40===0)bush(k,u,11,2,s,true)
      }
    }
    if(!fork&&!k.path.fork(e)){
      for(const side of sides)shelf(k,s,e,side,side===1)
    }else if(s%40===0){
      for(const lane of [0,1] as const){
        const f=k.at(s,lane)
        k.shell.tube(f(0,-193),f(0,-4),1.8,1.19,concrete,8)
        k.shell.beam(f(-5,-3.9),f(5,-3.9),4,1.3,concrete)
        for(const h of sides)k.shell.beam(f(0,-7),f(h*5,-1.66),1.7,1.6,concrete)
      }
    }
    if(s%200===0){
      const rand=random(s*2797+31)
      if((zone==='cliffs'||zone==='summit')&&rand()<.63){
        const foot=p(-60-rand()*34)
        if(k.space.free(foot,26))bluff(k,foot,22,22+rand()*46,s+1)
      }
      for(const j of sides){
        if(j<0&&rand()<.52)continue
        const r=67+rand()*101
        const o=p(j*(r+92+rand()*95))
        if(k.space.free(o,r+25))bluff(k,o,r,j===1?122+rand()*141:24+rand()*62,s+54*j)
      }
    }
  }
  for(const t of k.c.structures){
    if(t.kind!=='tunnel'||k.zone(t.start)!=='cliffs')continue
    for(const s of [t.start,t.end])if(k.owns(s))mouth(k,s)
  }
}
