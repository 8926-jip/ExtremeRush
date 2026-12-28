import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { dimensions } from './GTDimensions'

declare global {
  interface Window { __ER_GT__?: string }
}

export const GT = 'ER-008 GT'
export const paintCode = 'Enamel'

export async function parseGT() {
  const start = performance.now()
  const payload = window.__ER_GT__
  if (!payload) throw new Error('未载入 ER-008 GT 车辆数据，请检查本地资源包。')
  const bin = atob(payload)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  const { scene } = await new GLTFLoader().parseAsync(bytes.buffer, '')
  scene.name = 'ER008_GT'
  const meshes: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[] = []
  const textures = new Set<THREE.Texture>()
  const materials = new Set<THREE.Material>()
  let triangles = 0
  scene.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    meshes.push(o)
    const m: THREE.MeshStandardMaterial = o.material
    materials.add(m)
    for (const t of [m.map, m.aoMap, m.normalMap]) {
      if (t) {
        textures.add(t)
        t.anisotropy = 4
      }
    }
    triangles += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3
    if (m.transparent) {
      m.depthWrite = false
      o.renderOrder = 3
    }
    const interior = /^(Cabin|Console|Handwheel|Paddles)_/.test(o.name)
    o.castShadow = !m.transparent && !interior && !/^(Light|Projector|Tail|Fixed)/.test(o.name)
    o.receiveShadow = !m.transparent && !interior
  })
  for (const id of ['Body_Enamel', 'FasciaFront_Weave', 'FasciaRear_Weave', 'Wing_Weave',
    'SteeringRim', 'Paddles_Weave', 'Console_Dash',
    'RollFrontL_Tread', 'RollFrontR_Tread', 'RollRearL_Tread', 'RollRearR_Tread']) {
    if (!scene.getObjectByName(id)) throw new Error('缺少车身部件 ' + id)
  }
  delete window.__ER_GT__
  const stats = {
    source: GT, bytes: bytes.length, parseMs: Math.round(performance.now() - start),
    triangles, meshes: meshes.length, materials: materials.size, textures: textures.size,
    textureMiB: Number(([...textures].reduce((n, t) => {
      const { width, height } = t.image as ImageBitmap
      return n + width * height * 4 * 4/3
    }, 0) / 1048576).toFixed(2)),
    ...dimensions
  }
  return { scene, meshes, stats, materials, textures }
}
