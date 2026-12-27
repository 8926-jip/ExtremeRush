// ER-008 第二轮：用真实扫描级原创概念超跑模型（Khronos glTF-Sample-Assets「CarConcept」，CC-BY 4.0）替换
// 原先纯代码几何拼接的赛车。模型来源 / 授权见 docs/ASSET_LICENSES.md 第 7 节与 docs/ER008_CAR_ASSET_AUDIT.md。
//
// 设计要点：
// - 模型以 base64 内嵌在独立脚本 assets/carconcept-data.js（window.__ER_CARCONCEPT_B64__），
//   经 GLTFLoader.parse 解析为 ArrayBuffer，不依赖网络 / 本地 fetch（Android WebView file:// 下 CORS 友好）。
// - 模板只解析一次；每辆车 = 模板深拷贝（几何 / 贴图共享）+ 克隆车漆 / 座椅材质（按车辆换色）。
// - 车轮按节点名（WheelFrontL/R、WheelRearL/R）重挂到「转向枢轴 → 滚动枢轴」两层组上：
//   模型自身坐标系为 Z 轴朝上、-Y 为车头；外层包一组旋转（先绕 X −90° 再绕 Y 180°）转成游戏用的 Y 朝上、-Z 为车头。
// - 玻璃：模型原本是 KHR_materials_transmission（移动端需额外渲染通道），替换为透明高反射清漆玻璃，降低开销。
// - 驾驶舱视角：隐藏外观与车轮，只保留 Interior* 节点（模型自带完整内饰：座椅 / 方向盘 / 仪表台 / 踏板）。
// - 对外接口与旧 CarModel 保持一致：root / cockpitAnchor / setCockpitView / update(state, dt, throttle) / dispose。
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import type { VehicleState } from './VehiclePhysics'
import { CarModel, accentForPaint } from './CarModel'

/** 场景（RacingScene / Showroom）使用的统一车辆模型接口 */
export interface CarModelApi {
  readonly root: THREE.Group
  readonly cockpitAnchor: THREE.Object3D
  setCockpitView(enabled: boolean): void
  update(state: VehicleState, dt: number, throttle?: boolean): void
  dispose(): void
}

interface WheelPivot {
  steer: THREE.Group
  spin: THREE.Group
  front: boolean
}

interface CarTemplate {
  /** 归一化后的车根（长度 4.55m，车底贴地 y=0，中心在 x=0/z=0，车头 -Z） */
  root: THREE.Group
  wheels: WheelPivot[]
  /** 外观根（车身网格 + 全部外观部件，驾驶舱视角隐藏） */
  bodyNode: THREE.Object3D
  bodyBaseMat: THREE.Material | THREE.Material[] | null
  bodyHiddenMat: THREE.MeshBasicMaterial
  /** 外观部件容器（Interior* 为内饰，其余为外观） */
  parts: THREE.Group
  paint1: THREE.MeshPhysicalMaterial
  paint2: THREE.MeshPhysicalMaterial
  interiorAccent: THREE.MeshStandardMaterial
  brake: THREE.MeshStandardMaterial | null
  glass: THREE.MeshPhysicalMaterial
  eye: THREE.Vector3
  stats: { triangles: number; meshes: number; materials: number; length: number; width: number; height: number; wheelRadius: number }
}

const WHEEL_NAMES = ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'] as const
const TARGET_LENGTH = 4.55

let template: CarTemplate | null = null
let loading: Promise<CarTemplate> | null = null

function decodeBase64(b64: string): ArrayBuffer {
  const bin = atob(b64)
  const len = bin.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i)
  return bytes.buffer
}

function bboxOf(root: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3()
  const tmp = new THREE.Box3()
  root.updateWorldMatrix(true, true)
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
    tmp.copy(m.geometry.boundingBox as THREE.Box3).applyMatrix4(m.matrixWorld)
    box.union(tmp)
  })
  return box
}

/** 原创车牌贴图：替换模型自带的 Khronos 商标车牌（CC-BY 4.0 许可明确排除商标 / Logo） */
function createPlateTexture(): THREE.CanvasTexture {
  const W = 512
  const H = 128
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = '#0b0d11'
    ctx.fillRect(0, 0, W, H)
    // 车尾车牌 UV 是镜像朝向，画布先水平翻转，贴到车上才是正向可读
    ctx.translate(W, 0)
    ctx.scale(-1, 1)
    ctx.strokeStyle = '#c9d3e0'
    ctx.lineWidth = 6
    ctx.strokeRect(8, 8, W - 16, H - 16)
    ctx.fillStyle = '#f2f6fc'
    ctx.textBaseline = 'middle'
    ctx.font = 'italic 900 62px "Arial Black", Arial, sans-serif'
    ctx.fillText('EXTREME RUSH', 34, 58)
    ctx.fillStyle = '#ff7a33'
    ctx.font = 'italic 700 26px Arial, sans-serif'
    ctx.fillText('ER · 008', 34, 100)
    ctx.fillStyle = '#7e8ea9'
    ctx.font = '700 22px Arial, sans-serif'
    ctx.fillText('HYPER GT', 356, 100)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 解析并预处理模型（只执行一次，结果常驻；几何 / 贴图在模板层面共享） */
async function buildTemplate(): Promise<CarTemplate> {
  const win = window as unknown as { __ER_CARCONCEPT_B64__?: string }
  const b64 = win.__ER_CARCONCEPT_B64__
  if (!b64) throw new Error('缺少赛车模型数据（assets/carconcept-data.js 未加载）')

  const loader = new GLTFLoader()
  const gltf = await loader.parseAsync(decodeBase64(b64), '')
  const model = gltf.scene
  model.updateMatrixWorld(true)

  // ---------- 1. 材质处理 ----------
  // 透明高反射玻璃替换 transmission（省一遍屏幕级折射通道；深色玻璃 + 清漆反射，仍能看进内饰）
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x0a1016,
    metalness: 0,
    roughness: 0.03,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    side: THREE.DoubleSide,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.9
  })
  glass.name = 'ER Glass'

  let paint1Src: THREE.MeshStandardMaterial | null = null
  let paint2Src: THREE.MeshStandardMaterial | null = null
  let interiorAccentSrc: THREE.MeshStandardMaterial | null = null
  let brakeSrc: THREE.MeshStandardMaterial | null = null
  const glassMats = new Set<THREE.Material>()
  const seenNames: string[] = []
  // 车牌：换成本项目原创车牌贴图（原贴图是 Khronos 商标 Logo，不在 CC-BY 授权范围，不得随游戏分发显示）
  let plateMat: THREE.MeshStandardMaterial | null = null
  let plateTex: THREE.CanvasTexture | null = null

  model.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const mat = m.material as THREE.Material
    const name = mat.name || ''
    if (!seenNames.includes(name)) seenNames.push(name)
    if (name === 'Glass') {
      glassMats.add(mat)
      m.material = glass
      return
    }
    // 注意：glTF 基础材质为 MeshStandardMaterial；只有带 clearcoat / iridescence 等扩展的才是 MeshPhysicalMaterial
    if (name.startsWith('Paint 1') && mat instanceof THREE.MeshStandardMaterial && !paint1Src) paint1Src = mat
    else if (name.startsWith('Paint 2') && mat instanceof THREE.MeshStandardMaterial && !paint2Src) paint2Src = mat
    else if (name.startsWith('Interior 3') && mat instanceof THREE.MeshStandardMaterial && !interiorAccentSrc) interiorAccentSrc = mat
    if (name === 'Brakelight' && mat instanceof THREE.MeshStandardMaterial) brakeSrc = mat
    if (name === 'License' && mat instanceof THREE.MeshStandardMaterial && !plateMat) plateMat = mat
  })
  glassMats.forEach((m) => m.dispose())
  if (plateMat) {
    const pm = plateMat as THREE.MeshStandardMaterial
    plateTex = createPlateTexture()
    pm.map = plateTex
    pm.color.setHex(0xffffff)
    pm.roughness = 0.55
    pm.metalness = 0.1
    pm.needsUpdate = true
  }
  if (!paint1Src || !paint2Src || !interiorAccentSrc) {
    throw new Error('CarConcept 车漆 / 内饰材质缺失（已见材质：' + seenNames.join(', ') + '）')
  }

  // 车漆升级：金属底漆 + 电介质清漆层（真实车漆的双层结构）。
  // 底漆负责金属片的各向反射，清漆层（IOR 1.5，clearcoatRoughness 极低）负责那层"镜面高光"。
  // 只靠 MeshStandardMaterial 时车漆看着像塑料，就是缺这一层。
  const toClearcoat = (src: THREE.MeshStandardMaterial, env: number, coat: number): THREE.MeshPhysicalMaterial => {
    const p = new THREE.MeshPhysicalMaterial({
      name: src.name,
      color: src.color.clone(),
      map: src.map,
      normalMap: src.normalMap,
      normalScale: src.normalScale.clone(),
      roughnessMap: src.roughnessMap,
      metalnessMap: src.metalnessMap,
      roughness: src.roughness,
      metalness: src.metalness,
      aoMap: src.aoMap,
      aoMapIntensity: src.aoMapIntensity,
      emissive: src.emissive.clone(),
      emissiveMap: src.emissiveMap,
      emissiveIntensity: src.emissiveIntensity,
      transparent: src.transparent,
      opacity: src.opacity,
      alphaTest: src.alphaTest,
      clearcoat: coat,
      clearcoatRoughness: 0.035,
      envMapIntensity: env,
      side: THREE.DoubleSide
    })
    p.userData = { ...src.userData }
    return p
  }
  // TS 控制流不跟踪闭包内的赋值，traverse 回调里的赋值收窄不到这里，用断言接住
  const srcPaint1 = paint1Src as THREE.MeshStandardMaterial
  const srcPaint2 = paint2Src as THREE.MeshStandardMaterial
  const srcAccent = interiorAccentSrc as THREE.MeshStandardMaterial
  const paint1 = toClearcoat(srcPaint1, 1.25, 1.0)
  const paint2 = toClearcoat(srcPaint2, 1.05, 0.85)
  const interiorAccent = srcAccent.clone()
  interiorAccent.envMapIntensity = 0.9
  interiorAccent.side = THREE.DoubleSide
  interiorAccent.needsUpdate = true
  const brake = brakeSrc

  // 关键：升级后的材质必须真正换到模板网格上。
  // 实例化时 GltfCarModel 用 tpl.paint1 做 Map 键去替换克隆体的材质，若模板网格仍挂着原始材质，
  // 键匹配不上 → 换色静默失效（车辆颜色会一直停在模型原始色）。
  {
    const swap = new Map<THREE.Material, THREE.Material>([
      [srcPaint1, paint1],
      [srcPaint2, paint2],
      [srcAccent, interiorAccent]
    ])
    model.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = m.material as THREE.Material | THREE.Material[]
      if (Array.isArray(mat)) m.material = mat.map((x) => swap.get(x) || x)
      else {
        const next = swap.get(mat)
        if (next) m.material = next
      }
    })
    srcPaint1.dispose()
    srcPaint2.dispose()
    srcAccent.dispose()
  }

  // ---------- 2. 阴影标记（外观投影；内饰 / 玻璃 / 灯组不投影，控制阴影通道开销） ----------
  model.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const nm = m.name || ''
    const isInterior = nm.startsWith('Interior')
    const isGlass = m.material === glass
    m.castShadow = !isInterior && !isGlass && !nm.startsWith('Engine') && nm !== 'Axles'
    m.receiveShadow = !isInterior && !isGlass
  })

  // ---------- 3. 车身部件拆成「底面网格（BodyUnderside）」+「部件容器 ER_PARTS」 ----------
  // 注意：BodyUnderside 节点自带 matrix（把局部 Z-up/-Y 车头 转成世界 Y-up/+Z 车头），
  // 所以 ER_PARTS 必须挂成 BodyUnderside 的子节点，继承它的变换，否则部件会整体倒伏。
  const bodyNode = model.getObjectByName('BodyUnderside')
  if (!bodyNode) throw new Error('CarConcept 缺少 BodyUnderside 根节点')
  const bodyBaseMat = bodyNode instanceof THREE.Mesh ? bodyNode.material : null
  const bodyHiddenMat = new THREE.MeshBasicMaterial({ visible: false })
  const parts = new THREE.Group()
  parts.name = 'ER_PARTS'
  const kids = bodyNode.children.slice()
  for (const k of kids) parts.add(k)
  bodyNode.add(parts)
  model.updateMatrixWorld(true)

  // ---------- 4. 车轮枢轴：转向组（绕模型局部 Z）→ 滚动组（绕模型局部 X） ----------
  const wheels: WheelPivot[] = []
  let wheelRadius = 0.34
  for (const nm of WHEEL_NAMES) {
    const node = parts.getObjectByName(nm) || model.getObjectByName(nm)
    if (!node || !node.parent) continue
    const front = nm.startsWith('WheelFront')
    // 车轮整体包围盒（左右对称，取高度一半为半径；以包围盒中心为枢轴）
    const box = bboxOf(node)
    const centerWorld = box.getCenter(new THREE.Vector3())
    const sizeWorld = box.getSize(new THREE.Vector3())
    // 此时世界空间（模型导入后）为 Y 朝上：车轮直径在 Y 方向
    wheelRadius = Math.max(0.2, sizeWorld.y / 2)
    const parent = node.parent
    const centerLocal = parent.worldToLocal(centerWorld.clone())
    const steer = new THREE.Group()
    steer.name = 'ER_STEER_' + nm
    steer.position.copy(centerLocal)
    parent.add(steer)
    const spin = new THREE.Group()
    spin.name = 'ER_SPIN_' + nm
    steer.add(spin)
    steer.updateWorldMatrix(true, false)
    spin.attach(node)
    wheels.push({ steer, spin, front })
  }

  // ---------- 5. 驾驶舱眼位（从方向盘包围盒中心往车尾方向 0.34m、向上 0.22m） ----------
  const steerBox = new THREE.Box3()
  let steerFound = false
  parts.traverse((o) => {
    if (o.name && o.name.startsWith('InteriorSteeringWheel')) {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      steerBox.union(new THREE.Box3().copy(m.geometry.boundingBox as THREE.Box3).applyMatrix4(m.matrixWorld))
      steerFound = true
    }
  })
  // 模型导入后的世界空间：Y 朝上，车头在 +Z（BodyHood 位于 z≈1.2…2.4）
  const eyeModel = steerFound ? steerBox.getCenter(new THREE.Vector3()) : new THREE.Vector3(0, 0.85, -0.2)
  eyeModel.z -= 0.36 // 驾驶位在方向盘后方（-Z 为车尾）
  eyeModel.y += 0.22

  // ---------- 6. 坐标归一：车头 +Z → -Z（绕 Y 转 180°）；缩放到 4.55m、贴地、居中 ----------
  const root = new THREE.Group()
  root.name = 'ER_CAR'
  const norm = new THREE.Group()
  norm.name = 'ER_TILT'
  const flip = new THREE.Group()
  flip.rotation.y = Math.PI
  const orient = new THREE.Group()
  root.add(norm)
  norm.add(flip)
  flip.add(orient)
  orient.add(model)

  root.updateMatrixWorld(true)
  const raw = bboxOf(root)
  const rawSize = raw.getSize(new THREE.Vector3())
  const scale = TARGET_LENGTH / Math.max(0.01, rawSize.z)
  norm.scale.setScalar(scale)
  root.updateMatrixWorld(true)
  const scaled = bboxOf(root)
  const c = scaled.getCenter(new THREE.Vector3())
  // 用后轮 / 全部车轮的最低点贴地
  let groundY = scaled.min.y
  const wheelBox = new THREE.Box3()
  for (const w of wheels) wheelBox.union(bboxOf(w.spin))
  if (!wheelBox.isEmpty()) groundY = wheelBox.min.y
  norm.position.set(-c.x, -groundY, -c.z)
  root.updateMatrixWorld(true)

  // 眼位转到 root 局部坐标
  const eyeWorld = eyeModel.clone().applyMatrix4(orient.matrixWorld)
  const eye = root.worldToLocal(eyeWorld.clone())

  const finalBox = bboxOf(root)
  const fsize = finalBox.getSize(new THREE.Vector3())
  let tris = 0
  let meshes = 0
  const mats = new Set<THREE.Material>()
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    meshes++
    const g = m.geometry as THREE.BufferGeometry
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3
    const mat = m.material as THREE.Material | THREE.Material[]
    if (Array.isArray(mat)) mat.forEach((x) => mats.add(x))
    else mats.add(mat)
  })

  return {
    root,
    wheels,
    bodyNode,
    bodyBaseMat,
    bodyHiddenMat,
    parts,
    paint1,
    paint2,
    interiorAccent,
    brake,
    glass,
    eye,
    stats: {
      triangles: Math.round(tris),
      meshes,
      materials: mats.size,
      length: Math.round(fsize.z * 100) / 100,
      width: Math.round(fsize.x * 100) / 100,
      height: Math.round(fsize.y * 100) / 100,
      wheelRadius: Math.round(wheelRadius * scale * 1000) / 1000
    }
  }
}

/** 预加载 CarConcept 模型模板（main / showroom / carviewer 在创建场景前 await 一次） */
export function ensureCarTemplate(): Promise<void> {
  if (template) return Promise.resolve()
  if (!loading) {
    loading = buildTemplate()
      .then((t) => {
        template = t
        return t
      })
      .catch((err) => {
        loading = null
        throw err
      })
  }
  return loading.then(() => undefined)
}

/** 模板是否已就绪（供调试 / 诊断） */
export function carTemplateReady(): boolean {
  return template !== null
}

/** 模板统计（诊断面板 / 测试断言用） */
export function carTemplateStats(): Record<string, number | string> | null {
  if (!template) return null
  return {
    source: 'Khronos glTF-Sample-Assets CarConcept (CC-BY 4.0)',
    triangles: template.stats.triangles,
    meshes: template.stats.meshes,
    materials: template.stats.materials,
    length: template.stats.length,
    width: template.stats.width,
    height: template.stats.height,
    wheelRadius: template.stats.wheelRadius,
    wheelPivots: template.wheels.length
  }
}

/** 真实模型实例（每辆车一份轻量克隆：共享几何与贴图，仅克隆需要换色的材质） */
export class GltfCarModel implements CarModelApi {
  readonly root: THREE.Group
  readonly cockpitAnchor = new THREE.Object3D()

  private readonly bodyNode: THREE.Object3D
  private readonly bodyBaseMat: THREE.Material | THREE.Material[] | null
  private readonly bodyHiddenMat: THREE.MeshBasicMaterial
  private readonly parts: THREE.Group
  private readonly wheels: WheelPivot[]
  private readonly clonedMats: THREE.Material[] = []
  private readonly brakeMat: THREE.MeshStandardMaterial | null
  private readonly brakeBase: number
  private readonly tilt: THREE.Group
  private smoothPitch = 0
  private smoothTiltPitch = 0
  private smoothTiltRoll = 0
  private lastSpeed = 0

  constructor(tpl: CarTemplate, paintColor: number, accentColor: number) {
    this.root = tpl.root.clone(true) as THREE.Group
    this.tilt = (this.root.getObjectByName('ER_TILT') || this.root.children[0]) as THREE.Group

    // 车漆 / 内饰 / 刹车灯：每辆车克隆材质，车漆按车辆色重着色
    const p1 = tpl.paint1.clone()
    const p2 = tpl.paint2.clone()
    const acc = tpl.interiorAccent.clone()
    p1.color.setHex(paintColor)
    p2.color.setHex(0x14171c)
    acc.color.setHex(accentColor)
    this.clonedMats.push(p1, p2, acc)

    const brakeClone = tpl.brake ? tpl.brake.clone() : null
    if (brakeClone) {
      this.brakeBase = brakeClone.emissiveIntensity
      this.clonedMats.push(brakeClone)
    } else this.brakeBase = 1
    this.brakeMat = brakeClone

    const swap = new Map<THREE.Material, THREE.Material>()
    swap.set(tpl.paint1, p1)
    swap.set(tpl.paint2, p2)
    swap.set(tpl.interiorAccent, acc)
    if (tpl.brake && brakeClone) swap.set(tpl.brake, brakeClone)

    this.root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = m.material as THREE.Material | THREE.Material[]
      if (Array.isArray(mat)) {
        m.material = mat.map((x) => swap.get(x) || x)
      } else {
        const next = swap.get(mat)
        if (next) m.material = next
      }
      // 克隆出来的网格共享模板几何；boundingSphere 已被模板阶段计算过（如未计算则此处补算）
      const g = m.geometry as THREE.BufferGeometry
      if (!g.boundingSphere) g.computeBoundingSphere()
    })

    this.bodyNode = this.root.getObjectByName('BodyUnderside') as THREE.Object3D
    this.bodyBaseMat = this.bodyNode instanceof THREE.Mesh ? this.bodyNode.material : tpl.bodyBaseMat
    this.bodyHiddenMat = tpl.bodyHiddenMat
    this.parts = this.root.getObjectByName('ER_PARTS') as THREE.Group
    this.wheels = []
    for (const nm of WHEEL_NAMES) {
      const steer = this.root.getObjectByName('ER_STEER_' + nm) as THREE.Group | null
      const spin = this.root.getObjectByName('ER_SPIN_' + nm) as THREE.Group | null
      if (steer && spin) this.wheels.push({ steer, spin, front: nm.startsWith('WheelFront') })
    }

    this.cockpitAnchor.position.copy(tpl.eye)
    this.root.add(this.cockpitAnchor)
  }

  setCockpitView(enabled: boolean): void {
    // 车身底面网格：用不可见材质顶替（不能用 visible=false，否则会连带隐藏其下的内饰子节点）
    if (this.bodyNode instanceof THREE.Mesh) {
      this.bodyNode.material = enabled ? this.bodyHiddenMat : (this.bodyBaseMat as THREE.Material | THREE.Material[])
    }
    if (this.parts) {
      for (const c of this.parts.children) {
        c.visible = !enabled || (c.name || '').startsWith('Interior')
      }
    }
  }

  update(state: VehicleState, dt: number, throttle = false): void {
    void throttle
    this.root.position.set(state.x, state.y, state.z)
    this.root.rotation.y = state.heading

    // 坡度 / 腾空俯仰（与旧车一致）
    const airRatio = state.speed > 4 ? state.verticalVelocity / state.speed : 0
    const targetGroundPitch = state.grounded
      ? Math.atan(state.grade) * 0.9
      : THREE.MathUtils.clamp(Math.atan(airRatio) * 0.8, -0.45, 0.45)
    const kp = 1 - Math.exp(-9 * Math.max(dt, 0))
    this.smoothPitch += (targetGroundPitch - this.smoothPitch) * kp
    this.root.rotation.x = this.smoothPitch

    // 车身侧倾（过弯）与加减速俯仰
    const rollTarget = THREE.MathUtils.clamp(-state.yawRate * state.speed * 0.0016, -0.055, 0.055)
    const accel = dt > 0 ? (state.speed - this.lastSpeed) / dt : 0
    this.lastSpeed = state.speed
    const tiltTarget = THREE.MathUtils.clamp(-accel * 0.002, -0.03, 0.045)
    const k = 1 - Math.exp(-8 * Math.max(dt, 0))
    this.smoothTiltRoll += (rollTarget - this.smoothTiltRoll) * k
    this.smoothTiltPitch += (tiltTarget - this.smoothTiltPitch) * k
    if (this.tilt) {
      this.tilt.rotation.z = this.smoothTiltRoll
      this.tilt.rotation.x = this.smoothTiltPitch
    }

    for (const w of this.wheels) {
      if (w.front) w.steer.rotation.z = state.steerAngle
      w.spin.rotation.x = state.wheelSpin
    }
    if (this.brakeMat) {
      this.brakeMat.emissiveIntensity = state.braking ? this.brakeBase * 3.2 : this.brakeBase
    }
  }

  dispose(): void {
    for (const m of this.clonedMats) m.dispose()
    this.clonedMats.length = 0
    this.root.removeFromParent()
  }
}

/**
 * 工厂：模板已就绪返回真实模型（CarConcept GLTF）；未就绪 / 解析失败回退为旧程序化模型（仅兜底，正常路径不会走到）
 */
export function createCarModel(paintColor: number, accentColor: number = accentForPaint(paintColor)): CarModelApi {
  if (template) return new GltfCarModel(template, paintColor, accentColor)
  console.warn('[car] CarConcept 模板未就绪，回退程序化模型')
  return new CarModel(paintColor, accentColor) as unknown as CarModelApi
}
