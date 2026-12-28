import * as THREE from 'three'
import { coastMap,COAST_LIGHT } from '../track/CoastMaps'
import type { Biome } from './Course'
import { colors } from './Materials'
import { Batch,random,vec,white } from './Geometry'

// Shared panorama and parallax ridge layers. No remote assets or per-chunk environment targets.
export class Atmosphere {
  readonly group=new THREE.Group()
  private readonly sky:THREE.Mesh
  private readonly ground:THREE.Mesh<THREE.PlaneGeometry,THREE.ShaderMaterial>
  private readonly layers:THREE.Mesh[]=[]
  private readonly map=coastMap('sky')
  private readonly domeMaterial
  private readonly horizon
  readonly textureMiB:number
  constructor(readonly biome:Biome){
    const sky=biome==='sky',mill=biome==='mill'
    const image=this.map.image as HTMLImageElement
    this.textureMiB=+(image.width*image.height*4/1048576).toFixed(2)
    const sun=COAST_LIGHT.clone().normalize()
    const phi=Math.atan2(sun.z,-sun.x)+2*Math.PI*(1-.59497)
    const dome=new THREE.SphereGeometry(1220,64,36,phi,Math.PI*2,0,Math.PI*.57)
    const uv=dome.attributes.uv
    const elevation=Math.asin(sun.y)*2/Math.PI
    for(let i=0;i<uv.count;i++){
      const v=1-(1-uv.getY(i))*1.14
      uv.setY(i,Math.max(.002,v<=elevation?v*.532/elevation:.532+(v-elevation)*.468/(1-elevation)))
    }
    this.domeMaterial=new THREE.MeshBasicMaterial({side:THREE.BackSide,map:this.map,color:mill?0xb89079:sky?0xd9f1ff:white,depthWrite:false,fog:false})
    this.sky=new THREE.Mesh(dome,this.domeMaterial)
    this.sky.renderOrder=12
    this.group.add(this.sky)
    this.horizon=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false})
    const rng=random(723)
    for(let l=0;l<3;l++){
      const mesh=new Batch()
      const radius=1100-122*l
      const count=512
      const crest=(i:number)=>{
        const a=i*2*Math.PI/count
        const wave=Math.sin(a*6+l*4)*.34+Math.sin(a*15+4*l)*.17+Math.sin(a*35+l)*.09+Math.sin(a*88+l)*.041
        return (sky?43:mill?84:42)+(wave+(rng()-.5)*.055)*(mill?144:124)-l*(sky?30:17)
      }
      const height=Array.from({length:count},(_,i)=>crest(i))
      const color=(mill?[0xb09283,0x796559,0x554b4a]:sky?[0xcadcea,0xa3c1d7,0x83a6c1]:[0xb5cdda,0x85a9bc,0x527e8e])[l]
      const baseColor=new THREE.Color(color)
      const optical=new THREE.Color(colors[biome].fog)
      const rows=[0,4,12,23,42,75,124,210,450]
      const rings=rows.map((depth,j)=>height.map((h,i)=>{
        const rough=Math.sin(i*.24+l+j*.43)*3+(rng()-.5)*6
        const angle=(i+j*.62)*2*Math.PI/count
        const r=radius-depth*.34+Math.min(depth*.38,rough)
        return vec(Math.cos(angle)*r,h-depth+Math.min(depth*.31,rough*1.7),Math.sin(angle)*r)
      }))
      for(let i=0;i<count;i++)for(let j=1;j<rows.length;j++){
        const n=(i+1)%count
        const delta=(height[n]-height[i])*.009
        const snow=sky?Math.max(0,(height[i]-rows[j]-54)*.009):0
        const tint=baseColor.clone().multiplyScalar(.95+delta+rng()*.068).lerp(new THREE.Color(0xf5fbff),Math.min(.8,snow))
        const a=tint.clone().lerp(optical,Math.min(1,rows[j]/192)).getHex()
        const b=tint.clone().lerp(optical,Math.min(1,rows[j-1]/192)).getHex()
        mesh.quad(rings[j][i],rings[j][n],rings[j-1][n],rings[j-1][i],a,undefined,b)
      }
      const g=new THREE.Mesh(mesh.geometry()!,this.horizon)
      this.group.add(g);this.layers.push(g)
    }
    // Local-space wave coordinates preserve precision 15 km down the course.
    const surface=new THREE.ShaderMaterial({
      uniforms:{tick:{value:0},origin:{value:new THREE.Vector2()},haze:{value:new THREE.Color(colors[biome].fog)},
        mouthA:{value:vec()},mouthB:{value:vec()}},
      defines:{[sky?'CLOUD':mill?'SLAG':'SEA']:1},
      vertexShader:`
        varying vec3 local;
        void main(){local=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
      `,
      fragmentShader:`
        varying vec3 local; uniform float tick; uniform vec2 origin; uniform vec3 haze;
        uniform vec3 mouthA; uniform vec3 mouthB;
        float hash(vec2 p){vec3 v=fract(p.xyx*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
        float noise(vec2 v) {
          vec2 i=floor(v), f=fract(v); f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
        }
        float field(vec2 v){return noise(v)*.52+noise(v*2.17)*.26+noise(v*5.5)*.14+noise(v*12.12)*.08;}
        void main(){
          vec2 p=local.xz+origin; float d=length(local.xz);
          vec3 col;
          #ifdef CLOUD
            vec2 u=p*.007+tick*vec2(.009,.014);
            float v=field(u);
            col=mix(vec3(.15,.30,.49),vec3(.96,.98,1.),smoothstep(.22,.78,v));
            col+=.16*(v-field(u+.13));
          #endif
          #ifdef SLAG
            float v=field(p*.045);
            col=mix(vec3(.041,.023,.018),vec3(.26,.106,.051),v);
            col+=vec3(.8,.132,.015)*smoothstep(.72,.77,v+.025*sin(tick));
          #endif
          #ifdef SEA
            vec2 d1=abs(p-mouthA.xz),d2=abs(p-mouthB.xz);
            if(min(max(d1.x-12.4,d1.y-126.),max(d2.x-12.4,d2.y-126.))<0.)discard;
            vec2 u=p*vec2(.15,.64)+vec2(.43,-.56)*tick;
            float v=field(u+2.*noise(p*.1));
            col=mix(vec3(.012,.125,.21),vec3(.026,.5,.51),field(p*.013));
            col+=vec3(.07,.19,.23)*v+.60*smoothstep(.74,.82,v);
            col=mix(col,vec3(.17,.39,.52),smoothstep(40.,590.,d));
          #endif
          gl_FragColor=vec4(mix(col,haze,smoothstep(280.,1090.,d)),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    })
    this.ground=new THREE.Mesh(new THREE.PlaneGeometry(2490,2490).rotateX(-Math.PI/2),surface)
    this.group.add(this.ground)
  }
  // The water plane is interrupted only where it passes through the two straight, sealed tube sections.
  cutSea(entry:THREE.Vector3,exit:THREE.Vector3){
    const u=this.ground.material.uniforms
    u.mouthA.value.copy(entry)
    u.mouthB.value.copy(exit)
  }
  apply(scene:THREE.Scene){
    const b=this.biome
    const fog=colors[b].fog
    scene.background=new THREE.Color(fog)
    scene.fog=new THREE.Fog(fog,b==='mill'?52:90,b==='mill'?755:1180)
  }
  env(renderer:THREE.WebGLRenderer){
    const env=new THREE.Scene()
    env.add(new THREE.Mesh(this.sky.geometry,this.domeMaterial))
    const floor=new THREE.Mesh(new THREE.CircleGeometry(850,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x374051}))
    floor.position.y=-6
    const sun=new THREE.Mesh(new THREE.SphereGeometry(19,10,8),new THREE.MeshBasicMaterial({color:new THREE.Color(8,6,4)}))
    sun.position.copy(COAST_LIGHT).normalize().multiplyScalar(900)
    env.add(floor,sun)
    const pm=new THREE.PMREMGenerator(renderer)
    const rt=pm.fromScene(env,0,1,1800)
    pm.dispose()
    for(const m of [sun,floor]){m.material.dispose();m.geometry.dispose()}
    return rt
  }
  update(time:number,camera?:THREE.Camera){
    if(!camera)return
    const {x,y,z}=camera.position
    this.sky.position.set(x,y,z)
    for(let i=0;i<this.layers.length;i++){
      this.layers[i].position.set(x,this.biome==='bay'?0:y*.82,z)
      this.layers[i].rotation.y=(x+z)*(.000018+i*.000009)
    }
    const g=this.ground
    g.position.set(x,this.biome==='sky'?135:this.biome==='mill'?-12:0,z)
    g.material.uniforms.tick.value=time
    g.material.uniforms.origin.value.set(x,z)
  }
  dispose(){
    this.group.removeFromParent()
    for(const g of [this.sky,...this.layers,this.ground])g.geometry.dispose()
    this.ground.material.dispose()
    this.domeMaterial.dispose()
    this.horizon.dispose()
    this.map.dispose()
  }
}
