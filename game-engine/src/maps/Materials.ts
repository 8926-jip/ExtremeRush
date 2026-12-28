import * as THREE from 'three'
import { coastMap } from '../track/CoastMaps'
import { createLampPoolTexture } from '../core/ProceduralTextures'
import { random, type Library,type UV } from './Geometry'
import type { Biome,Course } from './Course'
import { rigNames } from './Motion'

function canvas(w:number,h:number){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const ctx=c.getContext('2d')
  if(!ctx)throw Error('无法生成赛道贴图')
  return ctx
}
function map(ctx:CanvasRenderingContext2D){
  const t=new THREE.CanvasTexture(ctx.canvas)
  t.colorSpace=THREE.SRGBColorSpace
  t.wrapS=t.wrapT=THREE.RepeatWrapping
  return t
}
function deck(b:Biome){
  const g=canvas(1024,1024),mill=b==='mill',rng=random(31)
  const band=(x:number,y:number,w:number,h:number,col:string)=>{g.fillStyle=col;g.fillRect(x,y,w,h)}
  const gradient=g.createLinearGradient(0,0,1024,0)
  const cols=mill?['#414851','#736f68','#575452','#656059','#414851']:['#475562','#788493','#556575','#788493','#475562']
  cols.forEach((s,i)=>gradient.addColorStop(i/4,s))
  g.fillStyle=gradient;g.fillRect(0,0,1024,1024)
  for(let y=0;y<1024;y+=256){
    for(let i=0;i<8;i++){
      const x=i*128
      band(x,y,127,256,'rgba(0,8,17,'+rng()*.085+')')
      band(x,y,1,256,'#323941')
      band(x+2,y,1,256,'#929ca2')
      for(const a of [8,120])for(const b of [8,248])band(x+a,y+b,3,3,'#363d47')
    }
    band(0,y,1024,3,'#2d363f')
    band(0,y+3,1024,1,'#98a6ac')
    for(let j=0;j<4;j++){
      band(j*256+94,y+10,70,3,'#87919b')
      for(let i=0;i<10;i++)band(j*256+94+i*7,y+15,4,4,'#2f3e50')
    }
  }
  for(const x of [6,1018,50,974])band(x-4,0,8,1024,mill?'#ffac26':'#e5f8ff')
  for(const x of [266,512,758])for(let y=36;y<1024;y+=512)band(x-3,y,6,210,'#eaf3ed')
  for(const x of [28,996]){
    band(x-12,0,24,1024,'#222d36')
    for(let y=0;y<1024;y+=32){
      g.beginPath();g.moveTo(x-12,y);g.lineTo(x+12,y+13);g.lineTo(x+12,y+29);g.lineTo(x-12,y+16)
      g.fillStyle=mill?'#ffac26':'#39dbf6';g.fill()
    }
  }
  for(const x of [117,204,350,424,596,674,819,906]){
    const w=33,grad=g.createLinearGradient(x-w,0,x+w,0)
    grad.addColorStop(0,'#060a1000');grad.addColorStop(.5,'#060a1055');grad.addColorStop(1,'#060a1000')
    g.fillStyle=grad;g.fillRect(x-w,0,w*2,1024)
  }
  const data=g.getImageData(0,0,1024,1024)
  for(let i=0;i<data.data.length;i+=4){
    const k=(rng()-.5)*22
    data.data[i]+=k;data.data[i+1]+=k;data.data[i+2]+=k
  }
  g.putImageData(data,0,0)
  return map(g)
}
function curtain(b:Biome){
  const g=canvas(256,512),r=random(108)
  for(let y=0;y<512;y+=32){
    const k=r()
    for(let x=0;x<256;x+=32){
      const grd=g.createLinearGradient(0,y,0,y+30)
      const lit=b==='mill'?r()<.42:r()<.085
      grd.addColorStop(0,lit?'#ffdd99':k>.5?'#4f7a90':'#75919f')
      grd.addColorStop(1,lit?'#ce7b42':'#233b51')
      g.fillStyle='#152431';g.fillRect(x,y,32,32)
      g.fillStyle=grd;g.fillRect(x+1,y+1,30,27)
      g.fillStyle='rgba(15,25,36,'+r()*.38+')';g.fillRect(x,y,32,32)
      g.fillStyle='#97b2c1';g.fillRect(x,y,32,1)
    }
  }
  return map(g)
}
// Small procedural grandstand texture. Each row has its own seating and flag pattern.
function grandstand(){
  const g=canvas(1024,256),rand=random(663)
  for(let row=0;row<4;row++){
    const top=row*64
    for(let i=0;i<46;i++){
      const x=i*23,y=top+18+rand()*10
      const hue=['#247ea4','#e5dfc9','#eaa553','#b67543','#1a354a','#3c5767','#acbdce','#6592bd'][Math.floor(rand()*8)]
      g.fillStyle='#142736'
      g.fillRect(x,top+41,20,23)
      if(rand()<.08)continue
      g.fillStyle=hue;g.beginPath()
      g.fillRect(x+2,y+6,18,top+63-y-6)
      g.fillStyle=rand()>.5?'#855340':'#d5a687'
      g.beginPath();g.arc(x+11,y+3,5.5,0,Math.PI*2);g.fill()
      g.fillStyle='#222b36';g.fillRect(x+5,y-3,12,4)
      if(rand()>.72){
        g.strokeStyle=hue;g.lineWidth=4
        g.beginPath();g.moveTo(x+10,y+19);g.lineTo(x+1,y-8);g.stroke()
      }
      if(rand()<.08){
        g.fillStyle='#f05829';g.fillRect(x+3,top+5,26,12)
        g.fillStyle='#fff';g.fillRect(x+3,top+9,26,3)
      }
    }
  }
  return map(g)
}
export const colors={
  sky:{metal:0xe1edf1,edge:0x2cdcff,accent:0xff641c,base:0x25354c,label:'#1ddef3',fog:0xaecbe1},
  mill:{metal:0xb3aca0,edge:0xffab29,accent:0xfa3815,base:0x333943,label:'#feae32',fog:0x80736e},
  bay:{metal:0xe6eff2,edge:0x51f2cf,accent:0xff4931,base:0x34495b,label:'#53f1c7',fog:0xb6d7eb}
}

export class MaterialBank {
  readonly mats:Library
  readonly palette
  private readonly labels=new Map<string,UV>()
  private readonly maps=new Set<THREE.Texture>()
  private readonly signMap:THREE.CanvasTexture
  private readonly signs=canvas(1536,1280)
  readonly textureMiB:number
  constructor(readonly course:Course,aniso:number,compact:boolean){
    const b=course.biome
    this.palette=colors[b]
    const pavement=b==='bay'?coastMap('road'):deck(b)
    pavement.anisotropy=Math.min(8,aniso)
    const n=coastMap('roadNormal',Math.min(4,aniso))
    n.repeat.set(3,4)
    const r=coastMap('roughness')
    this.signMap=map(this.signs)
    this.signMap.anisotropy=Math.min(4,aniso)
    const shared={vertexColors:true,side:THREE.DoubleSide}
    this.mats={
      shell:new THREE.MeshStandardMaterial({...shared,roughness:.58,metalness:.26}),
      lit:new THREE.MeshBasicMaterial({...shared,toneMapped:false}),
      glass:new THREE.MeshStandardMaterial({...shared,map:curtain(b),metalness:.52,roughness:.21,envMapIntensity:1.45}),
      signs:new THREE.MeshBasicMaterial({...shared,map:this.signMap,toneMapped:false}),
      road:new THREE.MeshStandardMaterial({...shared,map:pavement,normalMap:compact?null:n,
        normalScale:new THREE.Vector2(.52,.52),roughnessMap:r,roughness:b==='bay'?.98:.92,metalness:b==='bay'?.03:.13}),
      stone:new THREE.MeshStandardMaterial({...shared,map:coastMap('stone',2),roughness:1,
        normalMap:compact?null:coastMap('stoneNormal',2),normalScale:new THREE.Vector2(.81,.81)}),
      crowd:new THREE.MeshLambertMaterial({...shared,map:grandstand(),alphaTest:.43}),
      plants:new THREE.MeshLambertMaterial({...shared,map:coastMap('leaves'),alphaTest:.48}),
      mark:new THREE.MeshStandardMaterial({...shared,metalness:.12,roughness:.73,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),
      glow:new THREE.MeshBasicMaterial({...shared,map:createLampPoolTexture(),transparent:true,
        depthWrite:false,blending:THREE.AdditiveBlending,opacity:.42})
    }
    this.maps.add(n)
    for(const m of Object.values(this.mats))for(const v of Object.values(m))if(v instanceof THREE.Texture)this.maps.add(v)
    this.textureMiB=+([...this.maps].reduce((n,t)=>n+(t.image as HTMLCanvasElement).width*(t.image as HTMLCanvasElement).height*4*(t.generateMipmaps?4/3:1),0)/1048576).toFixed(2)
    // Reserve every panel before first upload. Streaming never creates an extra text texture.
    if(b==='sky'){
      this.panel('轨道城','ORBITAL    /    01')
      this.panel('空港快线','SKYPORT    /    07')
    }
    this.panel(course.level.name,'EXTREME RUSH    /    START')
    this.panel('终点','FINISH    /    EXTREME RUSH')
    for(const z of course.zones)this.panel(z.title,z.code)
    for(const f of course.forks){
      this.panel(f.main,'MAIN LINE',-f.side)
      this.panel(f.label,'ALTERNATE',f.side)
    }
    for(const a of course.structures)this.panel(a.name,a.kind.toUpperCase())
    for(const d of course.devices)this.panel(rigNames[d.kind],'CAUTION    /    '+d.kind.toUpperCase())
    this.panel('断桥飞跃','JUMP    /    135 KM/H +')
    this.panel('急弯','BRAKE')
  }
  panel(text:string,small:string,dir=0):UV{
    const id=text+'|'+small+dir
    const old=this.labels.get(id)
    if(old)return old
    const i=this.labels.size,x=(i%3)*512,y=Math.floor(i/3)*128
    if(i>=30)throw Error('Road sign atlas full')
    const g=this.signs
    g.save();g.translate(x,y)
    g.fillStyle='#0a1a29';g.fillRect(0,0,512,128)
    const col=small.startsWith('CAUTION')||small.startsWith('JUMP')?'#ffb030':this.palette.label
    g.fillStyle=col;g.fillRect(0,0,8,128)
    g.fillRect(17,96,65,4)
    g.font='italic 900 49px "Microsoft YaHei", sans-serif'
    g.fillStyle='#f5ffff';g.fillText(text,22,66,dir?359:450)
    g.font='bold 19px Arial';g.fillStyle=col;g.fillText(small,95,106,314)
    for(let j=0;j<2;j++){
      g.save()
      g.translate(423+j*36,64);if(dir<0)g.scale(-1,1)
      if(dir===0)g.rotate(-Math.PI/2)
      g.beginPath();g.moveTo(-12,-21);g.lineTo(8,0);g.lineTo(-12,21)
      g.strokeStyle=col;g.lineWidth=8;g.stroke();g.restore()
    }
    g.restore()
    const uv:UV=[(x+1)/1536,1-(y+127)/1280,(x+511)/1536,1-(y+1)/1280]
    this.labels.set(id,uv)
    this.signMap.needsUpdate=true
    return uv
  }
  dispose(){for(const m of Object.values(this.mats))m.dispose();for(const t of this.maps)t.dispose()}
}
