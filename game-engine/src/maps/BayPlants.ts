import type {District} from './District'
import { frame,random,type V } from './Geometry'

// The ER008 botanical atlas uses the left half for a frond and two right-hand quadrants for scrub.
export function palm(k:District,o:V,seed:number,scale=1){
  const rand=random(seed)
  const f=frame(o.x,o.y,o.z,rand()*6.28)
  const h=scale*(6.9+3.9*rand()),bow=1.35*rand()+.4
  const sections=k.near?7:3
  for(let i=0;i<sections;i++){
    const u=i/sections,v=(i+1)/sections
    k.shell.tube(f(u*bow*(2-u),u*h),f(v*bow*(2-v),v*h),.25-u*.125,.24-v*.125,
      i%2===0?0x967255:0x695441,6,false)
  }
  const n=k.near&&!k.compact?15:9,N=k.near?4:2
  for(let i=0;i<n;i++){
    const a=i*2.399+rand()*.34
    const q=i/n,L=scale*(2.9+1.56*rand())*(1-.54*q**4),w=scale*(.72+.29*rand())
    const sag=3.55-2.39*q
    const pt=(u:number,j:number)=>{
      const x=u*L,y=h+(1.52+2.37*q)*u-sag*u*u-.23*Math.abs(j)
      return f(bow+x*Math.cos(a)-j*w*Math.sin(a),y,x*Math.sin(a)+j*w*Math.cos(a))
    }
    for(let j=0;j<N;j++){
      const u=j/N,v=(j+1)/N
      for(const d of (k.near&&!k.compact?[-1,0]:[-1])){
        const m=k.near&&!k.compact?d+1:1
        k.plants.quad(pt(u,d),pt(u,m),pt(v,m),pt(v,d),q<.12?0xb49c58:0xacbd73,
          [.25+d*.247,.004+u*.992,.25+m*.247,.004+v*.992],0xeff2b6)
      }
    }
  }
}
export function bush(k:District,o:V,h:number,w:number,yaw:number,tall=false){
  const p=frame(o.x,o.y,o.z,yaw)
  for(let i=0;i<3;i++){
    const a=i*Math.PI/3,dx=Math.cos(a)*w,dz=Math.sin(a)*w
    const y=tall?.003:.504
    const q=(d:number,v:number)=>p(d*dx,(v-.095)*h,d*dz)
    k.plants.quad(q(-1,0),q(1,0),q(1,1),q(-1,1),0x586f49,[.502,y,.997,y+.49],0xf4f5ca)
  }
}
