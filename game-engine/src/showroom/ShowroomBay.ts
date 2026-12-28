import * as THREE from 'three'
import { studioLight, contactShadow } from '../review/Studio'

type Resource = { dispose(): void }

// Architecture is built in camera-aligned room coordinates. All reflections, the ground
// shadow and the model still live in the same world space as the review studio.
export function createBay(
  scene: THREE.Scene, renderer: THREE.WebGLRenderer, pivot: THREE.Group,
  resources: Resource[], azimuth: number, compact: boolean, shadowMapSize: number
) {
  const env = studioLight(renderer, compact ? 512 : 1024)
  scene.environment = env.texture
  scene.environmentIntensity = .95
  scene.background = new THREE.Color(0x101621)
  const contact = contactShadow()
  pivot.add(contact)
  contact.renderOrder = 2
  resources.push(env, contact.material.map!, contact.geometry, contact.material)

  const key = new THREE.DirectionalLight(0xfff5eb, 1.38)
  key.position.set(-3.5,6,-2.7)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left:-3.6, right:3.6, bottom:-3.6, top:3.6, near:.1, far:15 })
  key.shadow.mapSize.set(shadowMapSize,shadowMapSize)
  key.shadow.radius = 7
  key.shadow.normalBias = .012
  key.shadow.bias = -.00014
  const hemi = new THREE.HemisphereLight(0xf8faff,0x8992a6,.27)
  const kicker = new THREE.DirectionalLight(0xc9e2ff,1.68)
  kicker.position.set(2,2,4)
  scene.add(key,hemi,kicker)
  resources.push(key.shadow, key, hemi, kicker)

  const room = new THREE.Group()
  room.rotation.y = Math.PI + azimuth
  scene.add(room)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(52,52),
    new THREE.MeshStandardMaterial({color:0x444b57, metalness:.25, roughness:.68, envMapIntensity:.36}))
  floor.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 floorWorld = (vec4(-vViewPosition, 1.) * viewMatrix).xyz + cameraPosition;
      vec2 xz = floorWorld.xz;
      float left = dot(xz, vec2(-.643, .766));
      float front = dot(xz, vec2(-.766, -.643));
      vec2 tile = abs(fract((xz+.72)/1.73)-.5);
      vec2 seam = 1.-smoothstep(vec2(.0013), vec2(.0016)+fwidth(xz), tile);
      float shade = exp(-.076*dot(xz,xz));
      float grain = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))))-.5;
      outgoingLight *= .36+shade*.85;
      outgoingLight += vec3(.011,.014,.021) + grain*.003;
      outgoingLight += vec3(.12,.14,.18) * exp(-.14*left*left-.12*pow(abs(front+3.),2.));
      outgoingLight += vec3(.15,.018,.002) * exp(-1.8*pow(abs(left-3.),2.)-.12*pow(abs(front+3.),2.));
      outgoingLight *= 1.-.34*max(seam.x,seam.y);
      #include <opaque_fragment>
    `)
  }
  floor.rotation.x = -Math.PI/2
  floor.receiveShadow = true
  scene.add(floor)
  resources.push(floor.material,floor.geometry)
  // A light-washed ribbed backdrop and a recessed cove behind the vehicle.
  const wallMat = new THREE.ShaderMaterial({
    vertexShader:`varying vec2 loc;
      void main(){
        loc=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec2 loc;
      void main(){
        float x=loc.x, y=loc.y+4.9;
        vec3 col=vec3(.012,.017,.026);
        float bank=exp(-.034*x*x-.38*pow(abs(y-1.),2.));
        col+=vec3(.17,.22,.30)*bank;
        col+=vec3(.095,.114,.138)*exp(-.06*x*x-.19*pow(abs(y-5.),2.));
        float slat=fract(x*4.);
        col*=.9+.10*smoothstep(.00,.19,slat);
        col*=1.-.29*(1.-smoothstep(0.,.042,slat));
        col*=.52+.48*smoothstep(.0,.95,y);
        float line=x-y*.47;
        float warm=exp(-.51*pow(abs(line-3.4),2.)-.06*y*y);
        col+=vec3(.26,.039,.006)*warm;
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(38,10),wallMat)
  wall.position.set(0,4.9,-5.82)
  room.add(wall)
  resources.push(wall.geometry,wallMat)

  const metal = new THREE.MeshStandardMaterial({color:0x28333f,metalness:.6,roughness:.42})
  const emitter = new THREE.MeshBasicMaterial({color:new THREE.Color(2.4,2.6,3.1)})
  const brand = new THREE.MeshBasicMaterial({color:new THREE.Color(2.7,.14,.018)})
  resources.push(metal,emitter,brand)
  function repeat(mat: THREE.Material, segments: number[][]) {
    const box = new THREE.BoxGeometry(1,1,1)
    const mesh = new THREE.InstancedMesh(box,mat,segments.length)
    const dummy = new THREE.Object3D()
    segments.forEach(([x,y,z,w,h,d,rot=0],i)=>{
      dummy.position.set(x,y,z)
      dummy.scale.set(w,h,d)
      dummy.rotation.z=rot
      dummy.updateMatrix()
      mesh.setMatrixAt(i,dummy.matrix)
    })
    room.add(mesh)
    resources.push(mesh,box)
  }
  const casing = [[0,.12,-5.7,30,.24,.19],[0,4.75,-5.7,30,.12,.18]]
  const strips = [[0,.283,-5.71,28,.028,.11]]
  const signature: number[][] = []
  for(let i=0;i<3;i++) {
    const x = 3.87 + i*.53
    casing.push([x,2.58,-5.53,.45,5.6,.39,-.44])
    signature.push([x,2.58,-5.31,.19,5.42,.05,-.44])
  }
  for(let i=0;i<19;i++) {
    const x = 4.14 + i*.154
    casing.push([x,2.5,-5.63,.081,5.68,.2,-.44])
  }
  for (let i=0;i<5;i++) {
    const x = -4.41 - i*.58
    casing.push([x,2.57,-5.54,.4,5.72,.31,-.44])
    strips.push([x,2.57,-5.37,.055,5.4,.085,-.44])
  }
  repeat(metal,casing)
  repeat(emitter,strips)
  repeat(brand,signature)
  return [room, floor, contact]
}
