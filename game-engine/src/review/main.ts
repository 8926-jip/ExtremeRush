import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { parseGT, paintCode } from '../vehicle/GTAsset'
import { contactShadow, studioLight } from './Studio'
import { MirrorFloor } from '../fx/MirrorFloor'

const $ = (id:string) => document.getElementById(id)!
type Lens = [string, number, number, number, number?, number?, number?]
// label, bearing from nose, elevation, image width at target, target x/y/z
const lenses: Record<string,Lens> = {
  hero: ['前 45°', 45, 11, 6.4, 0,.54], front: ['正面', 0, 6, 4.61,0,.44],
  side: ['左侧', 90, 4, 6.27], rear: ['后 45°', 135, 10, 6.42,0,.59], back: ['背面', 180, 6, 4.68,0,.56],
  body: ['肩线', 63, 26, 3.68, -.64,.755,.27],
  wheel: ['轮毂', 75, 6, 1.93,-.93,.454,-1.30],
  head: ['前灯', 28, 19, 1.5,-.635,.57,-2.109],
  tail: ['尾灯', 152, 7, 1.92,-.46,.66,2.209],
  wing: ['尾翼', 128, 22, 2.97,-.29,1.07,1.89],
  driver: ['驾驶位', 180, 14, 1.22, 0,.852,-.929],
  rim: ['方向盘', 166, 29, .63, 0,.696,-.77],
  top: ['俯视', 90, 89, 6.48],
  right: ['右侧', -90, 4, 6.27], starboard: ['右前', -45, 11, 6.4,0,.54], aft: ['右后', -135, 10, 6.42,0,.59]
}
const paints: Record<string,[string,number]> = {
  ember: ['熔岩橙',0xff5d19], frost:['冰银',0xc5d1d5], racing:['竞速蓝',0x1866ea], black:['石墨灰',0x363d48], red:['绯红',0xca1023]
}
async function boot() {
  const canvas = $('scene') as HTMLCanvasElement
  const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:false, powerPreference:'high-performance'})
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = .73
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(27,1,.025,130)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = .11
  controls.enablePan = false
  controls.maxPolarAngle = Math.PI*.499
  controls.minDistance = .48
  controls.maxDistance = 23
  controls.rotateSpeed = .66
  controls.autoRotateSpeed = 1.6
  const asset = await parseGT()
  const env = studioLight(renderer, 1024)
  scene.environment = env.texture
  scene.environmentIntensity = .94
  const contact = contactShadow()
  scene.add(asset.scene, contact)
  const key = new T.DirectionalLight(0xfff5eb,1.38)
  key.position.set(-3.5,6,-2.7)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left:-3.4, right:3.4, bottom:-3.4, top:3.4, near:.1, far:15 })
  key.shadow.mapSize.set(2048,2048)
  key.shadow.radius = 9
  key.shadow.normalBias = .012
  key.shadow.bias = -.00014
  scene.add(key, new T.HemisphereLight(0xf8faff,0x8992a6,.27))
  const kicker = new T.DirectionalLight(0xc9e2ff,1.68)
  kicker.position.set(2,2,4)
  scene.add(kicker)
  const floor = new T.Mesh(new T.CircleGeometry(75,96), new T.MeshStandardMaterial({
    color:0x2f3540,roughness:.77,metalness:.27,envMapIntensity:.18
  }))
  floor.material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 p = (vec4(-vViewPosition, 1.) * viewMatrix).xyz;
      vec2 xz = p.xz + cameraPosition.xz;
      float radial = length(xz);
      float shade = exp(-.043*radial*radial);
      float grain = fract(52.982*fract(dot(gl_FragCoord.xy, vec2(.06711,.005837))))-.5;
      outgoingLight *= .28+shade*.91;
      outgoingLight += vec3(.008,.011,.017) + grain*.002;
      #include <opaque_fragment>
    `)
  }
  floor.rotation.x = -Math.PI/2
  floor.receiveShadow = true
  scene.add(floor)
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent)
  const reflection = mobile ? null : new MirrorFloor(0, {
    radius: 7, resolution: 512, strength: .46, blur: 1.44, fadeRadius: 5.1, hide:[floor,contact]
  })
  if(reflection)scene.add(reflection.mesh)
  renderer.info.autoReset = false
  scene.background = new T.Color(0x171c26)
  scene.fog = new T.Fog(0x171c26,9,19)
  asset.materials.forEach(m=>{ if (m instanceof T.MeshStandardMaterial) m.fog = false })
  let view = 'hero', paint = 'ember', dirty = true
  controls.addEventListener('change', () => { dirty = true })
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true
    dirty = true
  })
  function mark(container:string,value:string) {
    for (const e of Array.from($(container).children)) e.setAttribute('aria-pressed', String(e.id===value))
  }
  function setPaint(id:string) {
    const color = paints[id]
    if (!color) return
    paint = id
    dirty = true
    for (const m of asset.materials) {
      if (m.name === paintCode && m instanceof T.MeshStandardMaterial) m.color.setHex(color[1])
    }
    mark('paint',id)
  }
  function setSpin(on:boolean) {
    if (on && (view==='driver' || view==='rim')) setView('hero')
    controls.autoRotate=on
    $('spin').setAttribute('aria-pressed',String(on))
  }
  function setView(id:string) {
    if (!lenses[id]) return
    dirty = true
    view = id
    setSpin(false)
    const cabin = id==='driver' || id==='rim'
    camera.fov = id==='driver'?56:id==='rim'?44:27
    camera.updateProjectionMatrix()
    controls.minAzimuthAngle = -Infinity
    controls.maxAzimuthAngle = Infinity
    controls.minPolarAngle = 0
    controls.maxPolarAngle = Math.PI*.499
    controls.maxDistance = 23
    const [,a,b,w,x=0,y=.636,z=0] = lenses[id]
    const minHeight = (id==='front'||id==='back') ? .67 : id==='wheel' ? .58 : .47
    const d = Math.max(w / camera.aspect, w * minHeight) / (2*Math.tan(camera.fov*Math.PI/360))
    const angle = a*Math.PI/180, elev = b*Math.PI/180
    controls.enableDamping = false
    controls.update()
    controls.target.set(x,y,z)
    controls.minDistance = cabin ? .405 : w>4 ? 2.92 : .75
    if (cabin) {
      controls.maxDistance = id==='driver' ? .855 : .59
      controls.minAzimuthAngle = -.53
      controls.maxAzimuthAngle = .53
      controls.minPolarAngle = 1.01
      controls.maxPolarAngle = 1.53
    }
    if (id==='driver') camera.position.copy(asset.scene.getObjectByName('DriverEye')!.position)
    else camera.position.set(-Math.sin(angle)*Math.cos(elev), Math.sin(elev), -Math.cos(angle)*Math.cos(elev))
      .multiplyScalar(id==='rim' ? .535 : d).add(controls.target)
    controls.update()
    controls.enableDamping = true
    mark('angles',id)
    $(id).scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function zoom(scale:number) {
    const next = T.MathUtils.clamp(controls.getDistance()*scale,controls.minDistance,controls.maxDistance)
    camera.position.sub(controls.target).setLength(next).add(controls.target)
    controls.update()
  }
  function clean(on:boolean) { document.body.classList.toggle('clean',on) }
  for (const [id,[label]] of Object.entries(lenses)) {
    const btn=document.createElement('button')
    btn.id=id; btn.textContent=label; btn.onclick=()=>setView(id)
    $('angles').appendChild(btn)
  }
  for(const [id,[title,color]] of Object.entries(paints)) {
    const btn=document.createElement('button')
    btn.id=id; btn.title=title; btn.setAttribute('aria-label',title)
    const tile=document.createElement('i')
    tile.style.backgroundColor='#'+color.toString(16).padStart(6,'0')
    btn.appendChild(tile)
    btn.onclick=()=>setPaint(id)
    $('paint').appendChild(btn)
  }
  $('spin').onclick=()=>setSpin(!controls.autoRotate)
  $('minus').onclick=()=>zoom(1.2)
  $('plus').onclick=()=>zoom(.83)
  $('hide').onclick=()=>clean(true)
  $('restore').onclick=()=>clean(false)
  canvas.addEventListener('dblclick',()=>clean(false))
  let tapped=0
  canvas.addEventListener('pointerup',()=>{
    const now=performance.now()
    if(now-tapped<320)clean(false)
    tapped=now
  })
  window.addEventListener('keydown',e=>{if(e.key==='Escape')clean(false)})
  controls.addEventListener('start',()=>setSpin(false))
  function resize(){
    dirty = true
    camera.aspect=innerWidth/innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(1.75,devicePixelRatio))
    renderer.setSize(innerWidth, innerHeight, false)
    setView(view)
  }
  window.addEventListener('resize',resize)
  resize()
  setPaint(paint)
  let count=0, last=performance.now(), fps=0, frames=0
  function showStats() {
    $('info').innerHTML=asset.stats.triangles.toLocaleString()+' TRI &nbsp; / &nbsp; '+(fps?fps+' FPS':'静帧')+
      '<small>拖动环绕 &nbsp; 滚轮或双指缩放 &nbsp; 双击恢复界面</small>'
  }
  showStats()
  const info=()=>({
    ...asset.stats, view, paint, frames, distance:controls.getDistance(), azimuth:controls.getAzimuthalAngle(),
    fps, calls:renderer.info.render.calls, renderedTriangles:renderer.info.render.triangles,
    rendererTextures: renderer.info.memory.textures
  })
  let tick=performance.now()
  renderer.setAnimationLoop(time=>{
    controls.update(Math.min(.1,(time-tick)/1000))
    tick=time
    if (!dirty) {
      if (fps>0) {fps=0; showStats()}
      last=time
      count=0
      return
    }
    dirty = false
    renderer.info.reset()
    renderer.render(scene,camera)
    frames++
    if (++count && time-last>750) {
      fps=Math.round(count*1000/(time-last))
      count=0;last=time
      showStats()
    }
    $('boot').hidden=true
  })
  Object.assign(window,{__CARVIEW_DEBUG__:{setView, setPaint, info, clean, setSpin}})
  window.addEventListener('pagehide',e=>{
    if (e.persisted) return
    renderer.setAnimationLoop(null)
    controls.dispose()
    env.dispose()
    if (reflection) {
      reflection.mesh.removeFromParent()
      reflection.dispose()
    }
    contact.material.map?.dispose()
    key.shadow.dispose()
    asset.textures.forEach(t=>t.dispose())
    scene.traverse(o=>{
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        o.material.dispose()
      }
    })
    renderer.dispose()
  })
}
boot().catch(e=>{ $('boot').textContent='载入失败 · '+e.message; console.error(e) })
