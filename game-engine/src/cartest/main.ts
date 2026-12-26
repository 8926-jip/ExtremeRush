// 临时工具：ER-008-CAR 资源评估查看器（不进入正式构建；仅用于把候选 GLB 渲染成真实截图评估）
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

function envTex(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, '#0a0d12'); g.addColorStop(0.4, '#2a313c'); g.addColorStop(0.5, '#6a7280'); g.addColorStop(0.56, '#181c22'); g.addColorStop(1, '#050608')
  x.fillStyle = g; x.fillRect(0, 0, 512, 256)
  x.filter = 'blur(6px)'
  for (const [cx, w, a] of [[256, 200, 1], [90, 90, 0.8], [420, 90, 0.8]] as Array<[number, number, number]>) {
    const lg = x.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0)
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.25, `rgba(255,255,255,${a})`); lg.addColorStop(0.75, `rgba(255,255,255,${a})`); lg.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = lg; x.fillRect(cx - w / 2, 40, w, 34)
  }
  x.filter = 'none'
  const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace
  return t
}

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
renderer.setSize(window.innerWidth, window.innerHeight); renderer.setPixelRatio(1)
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap
document.body.style.margin = '0'; document.body.style.background = '#05070b'
document.body.appendChild(renderer.domElement)
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x070a10)
const pm = new THREE.PMREMGenerator(renderer); const et = envTex(); scene.environment = pm.fromEquirectangular(et).texture; et.dispose(); pm.dispose(); scene.environmentIntensity = 1.0
const camera = new THREE.PerspectiveCamera(30, window.innerWidth / window.innerHeight, 0.01, 200)

const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 48), new THREE.MeshPhysicalMaterial({ color: 0x15181e, metalness: 0.5, roughness: 0.42, clearcoat: 0.4, envMapIntensity: 0.5 }))
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor)
scene.add(new THREE.HemisphereLight(0x9fc0ff, 0x1a1410, 0.5))
const key = new THREE.SpotLight(0xfff0dd, 380, 0, 0.6, 0.7, 1.5); key.position.set(4, 7, 5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); scene.add(key, key.target)
const rimC = new THREE.SpotLight(0x49c6ff, 300, 0, 0.7, 0.7, 1.5); rimC.position.set(-6, 4, -5); scene.add(rimC, rimC.target)
const rimW = new THREE.SpotLight(0xff6a2a, 300, 0, 0.7, 0.7, 1.5); rimW.position.set(5, 3, -6); scene.add(rimW, rimW.target)

const params = new URLSearchParams(location.search)
const model = params.get('m') || 'supercar.glb'
const loader = new GLTFLoader()
let root: THREE.Object3D | null = null
let center = new THREE.Vector3()
let size = new THREE.Vector3(1, 1, 1)
let tri = 0
let matInfo: string[] = []
const views: Record<string, [number, number, number]> = {}
function setView(azDeg: number, elDeg: number, distMul = 1): void {
  if (!root) return
  const az = (azDeg * Math.PI) / 180, el = (elDeg * Math.PI) / 180
  const dist = Math.max(size.x, size.y, size.z) * 1.55 * distMul
  const target = center.clone(); target.y += size.y * 0.06
  camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist)
  camera.lookAt(target)
  key.target.position.copy(target); rimC.target.position.copy(target); rimW.target.position.copy(target)
  key.position.set(target.x + 4, target.y + 7, target.z + 5)
}
loader.load(model, (g) => {
  root = g.scene
  const box = new THREE.Box3().setFromObject(root)
  center = box.getCenter(new THREE.Vector3())
  size = box.getSize(new THREE.Vector3())
  root.position.sub(center)
  const wrap = new THREE.Group(); wrap.add(root); scene.add(wrap)
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh) {
      m.castShadow = true; m.receiveShadow = true
      const geo = m.geometry as THREE.BufferGeometry
      tri += (geo.index ? geo.index.count : geo.attributes.position.count) / 3
      const mat = m.material as THREE.MeshStandardMaterial
      matInfo.push(`${mat.name || 'mat'}: map=${!!mat.map} normal=${!!mat.normalMap} rough=${mat.roughness} metal=${mat.metalness}`)
      if (mat.map) mat.map.anisotropy = 8
    }
  })
  const s = 4.6 / Math.max(size.x, size.z)
  wrap.scale.setScalar(s)
  size.multiplyScalar(s)
  ;(window as unknown as { __CARTEST__: unknown }).__CARTEST__ = {
    ready: true, tri: Math.round(tri), material: matInfo, bbox: size.toArray().map((v) => Math.round(v * 100) / 100),
    setView, stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles })
  }
}, undefined, (e) => { (window as unknown as { __CARTEST__: unknown }).__CARTEST__ = { ready: false, error: String(e) } })

function loop(): void {
  requestAnimationFrame(loop)
  renderer.render(scene, camera)
}
setView(35, 12, 1.0)
loop()
window.addEventListener('resize', () => { renderer.setSize(window.innerWidth, window.innerHeight); camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix() })
