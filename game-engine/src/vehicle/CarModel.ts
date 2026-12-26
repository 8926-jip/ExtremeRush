// ER-008：高品质程序化 GT 赛车（原创自研几何，零外部模型 / 贴图，无版权风险）
// 造型方式：用「截面放样（loft）」生成连续光滑的车身与座舱罩，而不是简单几何体拼接：
//   - 车身：沿车长 44 个横截面（半宽 / 底高 / 顶高 用 Catmull-Rom 插值），每个截面 24 点超椭圆圆角环，
//     顶肩收窄形成腰线、底部微收形成裙边；顶点法线平滑着色。
//   - 座舱罩：沿车长 24 个截面放样（前挡斜率 / 车顶 / 快背），玻璃面从座舱罩网格中按区域提取并外扩 12mm 贴合。
//   - 涂装：UV（u 绕截面一周，v 沿车长）映射到运行时绘制的 512×1024 涂装贴图：车漆底色 + 双条拉花 + 侧裙色带 + 分缝线。
//   - 细节：挤出翼型的尾翼、鹅颈支架、碳纤前唇 / 侧裙 / 扩散器 / 导流翼片、轮眉唇边、轮拱内衬、后视镜、
//     四出排气、LED 头灯 / 日行灯、贯穿尾灯 / 灯刃 / 倒车灯、尾灯与车头灯光晕、排气火焰。
//   - 车轮：Lathe 轮胎（带胎肩 / 胎壁弧度）+ 10 辐轮毂 + 轮辋 + 刹车盘 + 红色卡钳。
// 保持与旧版完全相同的对外接口：root / cockpitAnchor / setCockpitView / update(state, dt, throttle?) / dispose()。
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { VehicleState } from './VehiclePhysics'

const WHEEL_RADIUS = 0.345
const WHEEL_X = 0.86
const WHEEL_Z_FRONT = -1.38
const WHEEL_Z_REAR = 1.32
const RING_N = 24
const BODY_STATIONS = 44
const CABIN_STATIONS = 24

/** 车辆装饰色（与三辆车一一对应：疾风橙配米白、赤焰红配金、苍蓝配冰白） */
export function accentForPaint(paintColor: number): number {
  switch (paintColor) {
    case 0xe0243c:
      return 0xffd166
    case 0x2f8cff:
      return 0xe8f4ff
    default:
      return 0xf3ead6
  }
}

interface Section {
  z: number
  w: number
  yb: number
  yt: number
}

/** 下车身控制截面：低鼻锥 → 前轮拱肩 → 收腰 → 后翼子板 → 短尾 */
const BODY_CTRL: Section[] = [
  { z: -2.26, w: 0.6, yb: 0.24, yt: 0.5 },
  { z: -2.18, w: 0.76, yb: 0.19, yt: 0.57 },
  { z: -2.05, w: 0.875, yb: 0.17, yt: 0.645 },
  { z: -1.86, w: 0.95, yb: 0.16, yt: 0.72 },
  { z: -1.6, w: 0.975, yb: 0.16, yt: 0.785 },
  { z: -1.36, w: 0.972, yb: 0.16, yt: 0.815 },
  { z: -1.08, w: 0.94, yb: 0.16, yt: 0.84 },
  { z: -0.72, w: 0.905, yb: 0.16, yt: 0.862 },
  { z: -0.2, w: 0.895, yb: 0.16, yt: 0.875 },
  { z: 0.45, w: 0.91, yb: 0.16, yt: 0.89 },
  { z: 0.95, w: 0.955, yb: 0.165, yt: 0.915 },
  { z: 1.3, w: 0.975, yb: 0.17, yt: 0.93 },
  { z: 1.72, w: 0.955, yb: 0.19, yt: 0.935 },
  { z: 2.0, w: 0.9, yb: 0.215, yt: 0.92 },
  { z: 2.17, w: 0.82, yb: 0.26, yt: 0.885 },
  { z: 2.26, w: 0.69, yb: 0.33, yt: 0.8 }
]

/** 座舱罩控制截面：前挡底部 → 车顶 → 快背 → 尾部收口 */
const CABIN_CTRL: Section[] = [
  { z: -1.04, w: 0.79, yb: 0.845, yt: 0.878 },
  { z: -0.86, w: 0.755, yb: 0.84, yt: 1.025 },
  { z: -0.62, w: 0.715, yb: 0.84, yt: 1.14 },
  { z: -0.3, w: 0.685, yb: 0.84, yt: 1.205 },
  { z: 0.05, w: 0.675, yb: 0.84, yt: 1.225 },
  { z: 0.42, w: 0.68, yb: 0.84, yt: 1.215 },
  { z: 0.85, w: 0.71, yb: 0.84, yt: 1.17 },
  { z: 1.2, w: 0.755, yb: 0.84, yt: 1.085 },
  { z: 1.42, w: 0.78, yb: 0.845, yt: 0.95 }
]

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t
  const t3 = t2 * t
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
}

/** 把控制截面做 Catmull-Rom 重采样为连续截面序列 */
function resample(ctrl: Section[], count: number): Section[] {
  const out: Section[] = []
  const n = ctrl.length
  for (let k = 0; k < count; k++) {
    const u = (k / (count - 1)) * (n - 1)
    const i = Math.min(n - 2, Math.floor(u))
    const t = u - i
    const p0 = ctrl[Math.max(0, i - 1)]
    const p1 = ctrl[i]
    const p2 = ctrl[i + 1]
    const p3 = ctrl[Math.min(n - 1, i + 2)]
    out.push({
      z: catmull(p0.z, p1.z, p2.z, p3.z, t),
      w: Math.max(0.05, catmull(p0.w, p1.w, p2.w, p3.w, t)),
      yb: Math.max(0.02, catmull(p0.yb, p1.yb, p2.yb, p3.yb, t)),
      yt: catmull(p0.yt, p1.yt, p2.yt, p3.yt, t)
    })
  }
  return out
}

interface LoftResult {
  geometry: THREE.BufferGeometry
  /** 顶点索引：grid[station][ringIdx]（ringIdx 0..RING_N，首尾为同一位置便于 UV） */
  grid: number[][]
  stations: Section[]
}

/** 截面放样：超椭圆圆角环 + 顶肩收窄 + 底部微收；UV 的 u 绕一周、v 沿车长 */
function buildLoft(sections: Section[], topTaper: number, botTaper: number, power: number): LoftResult {
  const cols = RING_N + 1
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const grid: number[][] = []
  for (let j = 0; j < sections.length; j++) {
    const sec = sections[j]
    const yc = (sec.yb + sec.yt) / 2
    const h = (sec.yt - sec.yb) / 2
    const row: number[] = []
    for (let i = 0; i < cols; i++) {
      const idx = i === RING_N ? 0 : i
      const t = (idx / RING_N) * Math.PI * 2
      const cs = Math.cos(t)
      const sn = Math.sin(t)
      const ex = Math.pow(Math.abs(cs), power)
      const ey = Math.pow(Math.abs(sn), power)
      let x = sec.w * Math.sign(cs || 1) * ex
      if (sn > 0) x *= 1 - topTaper * Math.pow(sn, 1.4)
      else x *= 1 - botTaper * Math.pow(-sn, 2)
      const y = yc + h * Math.sign(sn || 1) * ey
      row.push(positions.length / 3)
      positions.push(x, y, sec.z)
      uvs.push(i === RING_N ? 1 : i / RING_N, j / (sections.length - 1))
    }
    grid.push(row)
  }
  for (let j = 0; j < sections.length - 1; j++) {
    for (let i = 0; i < RING_N; i++) {
      const a = grid[j][i]
      const b = grid[j + 1][i]
      const c = grid[j][i + 1]
      const d = grid[j + 1][i + 1]
      // 截面 t 增大方向为 +X→+Y→-X，沿 z 增大为车尾方向：a,c,b 使法线朝外
      indices.push(a, c, b, c, d, b)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // 接缝（i=0 与 i=RING_N）法线取平均，避免底部出现明暗缝
  const nrm = geometry.attributes.normal as THREE.BufferAttribute
  for (let j = 0; j < sections.length; j++) {
    const i0 = grid[j][0]
    const i1 = grid[j][RING_N]
    const nx = nrm.getX(i0) + nrm.getX(i1)
    const ny = nrm.getY(i0) + nrm.getY(i1)
    const nz = nrm.getZ(i0) + nrm.getZ(i1)
    const l = Math.hypot(nx, ny, nz) || 1
    nrm.setXYZ(i0, nx / l, ny / l, nz / l)
    nrm.setXYZ(i1, nx / l, ny / l, nz / l)
  }
  return { geometry, grid, stations: sections }
}

/** 从座舱罩放样网格提取玻璃区域（顶面 + 两侧窗），沿法线外扩 12mm 生成贴合玻璃面 */
function buildGlassFromCabin(loft: LoftResult): THREE.BufferGeometry | null {
  const pos = loft.geometry.attributes.position as THREE.BufferAttribute
  const nrm = loft.geometry.attributes.normal as THREE.BufferAttribute
  const { grid, stations } = loft
  const outPos: number[] = []
  const outNrm: number[] = []
  const inSet = (set: number[], v: number): boolean => set.includes(v)
  const TOP_COLS = [4, 5, 6, 7]
  const RIGHT_COLS = [22, 23, 0, 1, 2]
  const LEFT_COLS = [10, 11, 12, 13, 14]
  const pushVert = (vi: number): void => {
    outPos.push(pos.getX(vi) + nrm.getX(vi) * 0.012, pos.getY(vi) + nrm.getY(vi) * 0.012, pos.getZ(vi) + nrm.getZ(vi) * 0.012)
    outNrm.push(nrm.getX(vi), nrm.getY(vi), nrm.getZ(vi))
  }
  for (let j = 0; j < stations.length - 1; j++) {
    const zMid = (stations[j].z + stations[j + 1].z) / 2
    for (let i = 0; i < RING_N; i++) {
      let isGlass = false
      // 前挡风 / 后窗（顶面四边形列）
      if (inSet(TOP_COLS, i) && ((zMid > -1.02 && zMid < -0.36) || (zMid > 0.52 && zMid < 1.3))) isGlass = true
      // 侧窗（左右两侧中段）
      if ((inSet(RIGHT_COLS, i) || inSet(LEFT_COLS, i)) && zMid > -0.56 && zMid < 0.76) isGlass = true
      if (!isGlass) continue
      const a = grid[j][i]
      const b = grid[j + 1][i]
      const c = grid[j][i + 1]
      const d = grid[j + 1][i + 1]
      pushVert(a)
      pushVert(c)
      pushVert(b)
      pushVert(c)
      pushVert(d)
      pushVert(b)
    }
  }
  if (outPos.length === 0) return null
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(outNrm, 3))
  return geo
}

/** 柔边圆形光晕贴图（尾灯光晕 / 车头灯 / 排气火焰共用） */
function makeGlowTexture(): THREE.CanvasTexture {
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function cssColor(hex: number): string {
  return '#' + hex.toString(16).padStart(6, '0')
}

/** 运行时绘制涂装贴图：车漆底色（带上下明暗）+ 顶部双条拉花 + 侧裙碳纤带 / 细拉花 + 分缝线 */
function createLiveryTexture(paintColor: number, accentColor: number): THREE.CanvasTexture {
  const W = 512
  const H = 1024
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const paint = cssColor(paintColor)
    const accent = cssColor(accentColor)
    ctx.fillStyle = paint
    ctx.fillRect(0, 0, W, H)
    const shade = ctx.createLinearGradient(0, H, 0, 0)
    shade.addColorStop(0, 'rgba(0,0,0,0.22)')
    shade.addColorStop(0.35, 'rgba(255,255,255,0.05)')
    shade.addColorStop(0.75, 'rgba(0,0,0,0.05)')
    shade.addColorStop(1, 'rgba(0,0,0,0.24)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, W, H)

    // 顶部双条拉花（u≈0.25 对应环顶；两条主条 + 两条细边条）
    const stripe = (u: number, widthU: number, color: string, alpha = 1): void => {
      ctx.globalAlpha = alpha
      ctx.fillStyle = color
      ctx.fillRect(u * W - (widthU * W) / 2, 0, widthU * W, H)
      ctx.globalAlpha = 1
    }
    stripe(0.25 - 0.036, 0.026, accent)
    stripe(0.25 + 0.036, 0.026, accent)
    stripe(0.25 - 0.068, 0.006, '#101418', 0.75)
    stripe(0.25 + 0.068, 0.006, '#101418', 0.75)

    // 侧裙碳纤带（右侧 u≈0.92、左侧 u≈0.58）+ 一道与拉花同色的细线
    ctx.fillStyle = '#0d1014'
    ctx.fillRect(0.885 * W, 0, 0.06 * W, H)
    ctx.fillRect(0.555 * W, 0, 0.06 * W, H)
    ctx.fillStyle = accent
    ctx.fillRect(0.878 * W, 0, 0.006 * W, H)
    ctx.fillRect(0.616 * W, 0, 0.006 * W, H)

    // 分缝线（只在侧面区域画短横线）
    const seam = (v: number, u0: number, u1: number): void => {
      ctx.fillStyle = 'rgba(8,10,14,0.55)'
      ctx.fillRect(u0 * W, v * H - 1, (u1 - u0) * W, 2)
    }
    for (const v of [0.2, 0.24, 0.52, 0.68]) {
      seam(v, 0.82, 0.99)
      seam(v, 0.51, 0.68)
    }
    // 引擎盖中央深色通风口
    ctx.fillStyle = 'rgba(10,12,16,0.6)'
    ctx.fillRect(0.235 * W, 0.065 * H, 0.03 * W, 0.1 * H)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** 盒体小工具：旋转后平移到指定位置 */
function boxGeo(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  if (rx) g.rotateX(rx)
  if (ry) g.rotateY(ry)
  if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  return g
}

/** 翼型（升力翼）挤出体：用于尾翼主翼（弦向沿 Z、展向沿 X） */
function wingGeo(chord: number, thick: number, span: number, x: number, y: number, z: number, rx: number): THREE.BufferGeometry {
  const s = new THREE.Shape()
  const c = chord
  const t = thick
  s.moveTo(-c / 2, 0)
  s.bezierCurveTo(-c * 0.3, t * 0.8, c * 0.15, t * 0.65, c / 2, t * 0.12)
  s.bezierCurveTo(c * 0.3, t * 0.2, -c * 0.2, t * 0.26, -c / 2, 0)
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, {
    depth: span,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 1,
    steps: 1,
    curveSegments: 8
  })
  // 形状平面 XY（x=弦向），挤出沿 Z（展向）→ 旋转到：弦向→世界 Z、展向→世界 X（x 参数给的是展向起点）
  g.rotateY(Math.PI / 2)
  if (rx) g.rotateX(rx)
  g.translate(x, y, z)
  return g
}

export class CarModel {
  readonly root = new THREE.Group()
  /** 第一人称相机挂载点（座舱内驾驶员位置） */
  readonly cockpitAnchor = new THREE.Object3D()

  private readonly shell = new THREE.Group()
  private readonly exterior = new THREE.Group()
  private readonly wheelsGroup = new THREE.Group()
  private readonly interiorGroup = new THREE.Group()
  private readonly steerGroups: THREE.Group[] = []
  private readonly spinGroups: THREE.Group[] = []
  private readonly steeringWheel = new THREE.Group()
  private readonly taillightMat: THREE.MeshStandardMaterial
  private readonly reverseMat: THREE.MeshStandardMaterial
  private readonly tailGlowMat: THREE.MeshBasicMaterial
  private readonly flameMat: THREE.MeshBasicMaterial
  private readonly flame: THREE.Mesh
  private readonly disposables: Array<{ dispose(): void }> = []

  private smoothRoll = 0
  private smoothPitch = 0
  private smoothGroundPitch = 0
  private lastSpeed = 0
  private flickerTime = 0

  constructor(paintColor = 0xff5a1f, accentColor = accentForPaint(paintColor)) {
    this.root.name = 'Car'
    this.root.rotation.order = 'YXZ'
    this.exterior.name = 'CarExterior'
    this.wheelsGroup.name = 'CarWheels'
    this.interiorGroup.name = 'CarInterior'

    // ---------------- 材质 ----------------
    const liveryTex = createLiveryTexture(paintColor, accentColor)
    const paint = new THREE.MeshPhysicalMaterial({
      map: liveryTex,
      color: 0xffffff,
      metalness: 0.45,
      roughness: 0.26,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.15
    })
    const carbon = new THREE.MeshPhysicalMaterial({
      color: 0x0d1014,
      metalness: 0.5,
      roughness: 0.36,
      clearcoat: 0.7,
      clearcoatRoughness: 0.2
    })
    const chrome = new THREE.MeshStandardMaterial({ color: 0x9aa2ad, metalness: 1.0, roughness: 0.16 })
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0x060b12,
      metalness: 0.92,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.5,
      side: THREE.DoubleSide
    })
    const tire = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.94, metalness: 0.02 })
    const rim = new THREE.MeshStandardMaterial({ color: 0xd6dbe2, metalness: 0.96, roughness: 0.22 })
    const discMat = new THREE.MeshStandardMaterial({ color: 0x4a4f58, metalness: 0.85, roughness: 0.46 })
    const caliper = new THREE.MeshStandardMaterial({ color: 0xd11d26, metalness: 0.35, roughness: 0.35 })
    const headlight = new THREE.MeshStandardMaterial({
      color: 0x0c1218,
      emissive: 0xdcefff,
      emissiveIntensity: 3.2,
      roughness: 0.25,
      toneMapped: false
    })
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0x2a0505,
      emissive: 0xff1a12,
      emissiveIntensity: 2.2,
      roughness: 0.32,
      toneMapped: false
    })
    this.reverseMat = new THREE.MeshStandardMaterial({
      color: 0x2a2c30,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.4
    })
    const interior = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.85, metalness: 0.08 })
    const glow = new THREE.MeshStandardMaterial({
      color: 0x06141c,
      emissive: 0x1c86a8,
      emissiveIntensity: 0.6,
      roughness: 0.4
    })
    const glowTex = makeGlowTexture()
    this.tailGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xff2216,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
    const headGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xb9dcff,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
    this.flameMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xff8a2a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    })
    this.disposables.push(
      paint,
      carbon,
      chrome,
      glass,
      tire,
      rim,
      discMat,
      caliper,
      headlight,
      this.taillightMat,
      this.reverseMat,
      interior,
      glow,
      glowTex,
      this.tailGlowMat,
      headGlowMat,
      this.flameMat,
      liveryTex
    )

    // ---------------- 车身与座舱罩（放样 + 平滑法线） ----------------
    const bodyLoft = buildLoft(resample(BODY_CTRL, BODY_STATIONS), 0.14, 0.08, 0.58)
    const bodyMesh = new THREE.Mesh(bodyLoft.geometry, paint)
    bodyMesh.name = 'CarBody'
    bodyMesh.castShadow = true
    bodyMesh.receiveShadow = true
    this.exterior.add(bodyMesh)
    this.disposables.push(bodyLoft.geometry)

    const cabinLoft = buildLoft(resample(CABIN_CTRL, CABIN_STATIONS), 0.18, 0.02, 0.6)
    const cabinMesh = new THREE.Mesh(cabinLoft.geometry, paint)
    cabinMesh.name = 'CarCabin'
    cabinMesh.castShadow = true
    this.exterior.add(cabinMesh)
    this.disposables.push(cabinLoft.geometry)

    const glassGeo = buildGlassFromCabin(cabinLoft)
    if (glassGeo) {
      const glassMesh = new THREE.Mesh(glassGeo, glass)
      glassMesh.name = 'CarGlass'
      glassMesh.renderOrder = 2
      this.exterior.add(glassMesh)
      this.disposables.push(glassGeo)
    }

    // ---------------- 碳纤空气动力件（合并为一次绘制） ----------------
    const carbonParts: THREE.BufferGeometry[] = []
    {
      // 前唇（宽扁）+ 两侧导流翼片
      carbonParts.push(boxGeo(1.86, 0.04, 0.4, 0, 0.155, -2.06))
      for (const side of [-1, 1]) {
        carbonParts.push(boxGeo(0.3, 0.022, 0.15, side * 0.85, 0.3, -2.04, 0, 0, side * 0.22))
        // 侧裙 + 小翼片
        carbonParts.push(boxGeo(0.07, 0.075, 2.1, side * 0.955, 0.15, 0.02))
        carbonParts.push(boxGeo(0.1, 0.02, 0.2, side * 0.99, 0.12, -0.95))
        // 轮眉唇边（半圆环）+ 轮拱内衬（开口圆筒）
        for (const wz of [WHEEL_Z_FRONT, WHEEL_Z_REAR]) {
          const lip = new THREE.TorusGeometry(0.45, 0.032, 6, 20, Math.PI)
          lip.rotateY(Math.PI / 2)
          lip.translate(side * 0.955, WHEEL_RADIUS, wz)
          carbonParts.push(lip)
          const liner = new THREE.CylinderGeometry(0.43, 0.43, 0.1, 20, 1, true).rotateZ(Math.PI / 2)
          liner.translate(side * 0.91, WHEEL_RADIUS, wz)
          carbonParts.push(liner)
        }
        // 后视镜（碳纤壳 + 细支臂）
        const cap = new THREE.SphereGeometry(0.1, 12, 8)
        cap.scale(1.25, 0.55, 0.8)
        cap.translate(side * 1.0, 0.93, -0.6)
        carbonParts.push(cap)
        carbonParts.push(boxGeo(0.12, 0.028, 0.05, side * 0.905, 0.9, -0.6))
        // 侧进气口（后轮前，贴合车身的细长斜切口）
        carbonParts.push(boxGeo(0.028, 0.085, 0.34, side * 0.945, 0.63, 0.78, 0, side * 0.1, 0.2))
      }
      // 车尾扩散器 + 5 片导流鳍 + 后包围
      carbonParts.push(boxGeo(1.68, 0.12, 0.42, 0, 0.235, 2.12, -0.12))
      carbonParts.push(boxGeo(1.72, 0.16, 0.12, 0, 0.4, 2.22))
      for (const fx of [-0.62, -0.31, 0, 0.31, 0.62]) {
        carbonParts.push(boxGeo(0.032, 0.16, 0.42, fx, 0.2, 2.1, -0.12))
      }
      // 尾翼：鹅颈支架 + 挤出翼型主翼 + 端板
      for (const side of [-1, 1]) {
        carbonParts.push(boxGeo(0.05, 0.3, 0.13, side * 0.5, 0.995, 1.98, 0.14))
        carbonParts.push(boxGeo(0.032, 0.2, 0.46, side * 0.87, 1.12, 2.04))
      }
      carbonParts.push(wingGeo(0.4, 0.06, 1.72, -0.86, 1.14, 2.03, 0.16))
      // 引擎盖散热口（左右一对）
      for (const side of [-1, 1]) {
        carbonParts.push(boxGeo(0.3, 0.018, 0.24, side * 0.38, 0.855, -0.9, 0.24))
      }
      // 车顶鲨鱼鳍天线
      const fin = new THREE.ConeGeometry(0.035, 0.12, 4)
      fin.scale(1, 1, 2.2)
      fin.rotateX(-0.5)
      fin.translate(0, 1.27, 0.62)
      carbonParts.push(fin)
    }
    this.addMerged(carbonParts, carbon, 'CarCarbon', this.exterior, true)

    // ---------------- 车灯 ----------------
    const headParts: THREE.BufferGeometry[] = []
    for (const side of [-1, 1]) {
      headParts.push(boxGeo(0.42, 0.05, 0.05, side * 0.57, 0.565, -2.2, 0, side * -0.28))
      headParts.push(boxGeo(0.3, 0.02, 0.04, side * 0.56, 0.495, -2.235, 0, side * -0.28))
      headParts.push(boxGeo(0.1, 0.035, 0.04, side * 0.74, 0.35, -2.17, 0, side * -0.4))
    }
    this.addMerged(headParts, headlight, 'CarHeadlights', this.exterior, false)

    const tailParts: THREE.BufferGeometry[] = [
      boxGeo(0.7, 0.055, 0.045, -0.42, 0.82, 2.255, 0, 0.16),
      boxGeo(0.7, 0.055, 0.045, 0.42, 0.82, 2.255, 0, -0.16),
      boxGeo(0.05, 0.17, 0.045, -0.8, 0.73, 2.2, 0, 0.24),
      boxGeo(0.05, 0.17, 0.045, 0.8, 0.73, 2.2, 0, -0.24)
    ]
    this.addMerged(tailParts, this.taillightMat, 'CarTaillights', this.exterior, false)

    const reverseParts: THREE.BufferGeometry[] = [
      boxGeo(0.13, 0.04, 0.04, -0.5, 0.635, 2.235),
      boxGeo(0.13, 0.04, 0.04, 0.5, 0.635, 2.235)
    ]
    this.addMerged(reverseParts, this.reverseMat, 'CarReverse', this.exterior, false)

    // 四出排气（镀铬）
    const exhaustParts: THREE.BufferGeometry[] = []
    for (const x of [-0.52, -0.36, 0.36, 0.52]) {
      const tip = new THREE.CylinderGeometry(0.052, 0.058, 0.18, 12, 1, true).rotateX(Math.PI / 2)
      tip.translate(x, 0.285, 2.2)
      exhaustParts.push(tip)
      const inner = new THREE.CylinderGeometry(0.042, 0.042, 0.1, 10, 1, true).rotateX(Math.PI / 2)
      inner.translate(x, 0.285, 2.19)
      exhaustParts.push(inner)
    }
    this.addMerged(exhaustParts, chrome, 'CarExhaust', this.exterior, false)

    // ---------------- 光晕平面（加色，替代 Bloom） ----------------
    {
      const tailGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.5), this.tailGlowMat)
      tailGlow.position.set(0, 0.8, 2.3)
      tailGlow.renderOrder = 3
      this.exterior.add(tailGlow)
      this.disposables.push(tailGlow.geometry)

      const headGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.36), headGlowMat)
      headGlow.position.set(0, 0.53, -2.3)
      headGlow.rotation.y = Math.PI
      headGlow.renderOrder = 3
      this.exterior.add(headGlow)
      this.disposables.push(headGlow.geometry)
    }

    // 排气火焰
    {
      const flameParts: THREE.BufferGeometry[] = []
      for (const x of [-0.44, 0.44]) {
        const f = new THREE.PlaneGeometry(0.22, 0.55)
        f.translate(x, 0.285, 2.42)
        flameParts.push(f)
      }
      const fg = mergeGeometries(flameParts)
      flameParts.forEach((g) => g.dispose())
      this.flame = new THREE.Mesh(fg ?? new THREE.BufferGeometry(), this.flameMat)
      this.flame.renderOrder = 4
      this.flame.visible = false
      this.exterior.add(this.flame)
      if (fg) this.disposables.push(fg)
    }

    this.shell.add(this.exterior)
    this.root.add(this.shell)
    this.root.add(this.wheelsGroup)

    // ---------------- 驾驶舱内饰（驾驶舱视角显示；追尾视角隐藏以节省绘制） ----------------
    const interiorParts: THREE.BufferGeometry[] = []
    {
      interiorParts.push(boxGeo(1.5, 0.12, 0.38, 0, 0.8, -0.7))
      interiorParts.push(boxGeo(1.5, 0.5, 0.05, 0, 0.6, -0.5))
      interiorParts.push(boxGeo(1.42, 0.035, 0.6, 0, 1.235, 0.5))
      interiorParts.push(boxGeo(1.5, 0.56, 0.07, 0, 0.84, 1.02))
      interiorParts.push(boxGeo(1.56, 0.05, 2.0, 0, 0.36, 0.0))
      for (const side of [-1, 1]) {
        const pillar = new THREE.BoxGeometry(0.05, 0.05, 0.64)
        pillar.rotateX(-0.46)
        pillar.translate(side * 0.78, 1.12, -0.56)
        interiorParts.push(pillar)
      }
      interiorParts.push(boxGeo(0.48, 0.52, 0.1, -0.34, 0.86, 0.6))
    }
    const interiorGeo = mergeGeometries(interiorParts)
    interiorParts.forEach((g) => g.dispose())
    if (interiorGeo) {
      const interiorMesh = new THREE.Mesh(interiorGeo, interior)
      this.interiorGroup.add(interiorMesh)
      this.disposables.push(interiorGeo)
    }
    {
      const clusterGeo = new THREE.BoxGeometry(0.26, 0.07, 0.015)
      const cluster = new THREE.Mesh(clusterGeo, glow)
      cluster.position.set(-0.34, 0.835, -0.505)
      cluster.rotation.x = -0.22
      this.interiorGroup.add(cluster)
      this.disposables.push(clusterGeo)
    }
    {
      this.steeringWheel.position.set(-0.34, 0.8, -0.36)
      this.steeringWheel.rotation.x = -0.42
      const wheelParts: THREE.BufferGeometry[] = []
      wheelParts.push(new THREE.TorusGeometry(0.165, 0.022, 8, 26))
      wheelParts.push(boxGeo(0.3, 0.034, 0.028, 0, -0.02, 0))
      wheelParts.push(boxGeo(0.034, 0.14, 0.028, -0.08, -0.085, 0))
      wheelParts.push(boxGeo(0.034, 0.14, 0.028, 0.08, -0.085, 0))
      const hub = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12)
      hub.rotateX(Math.PI / 2)
      wheelParts.push(hub)
      const wheelGeo = mergeGeometries(wheelParts)
      wheelParts.forEach((g) => g.dispose())
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1f25, roughness: 0.6, metalness: 0.3 })
      if (wheelGeo) {
        this.steeringWheel.add(new THREE.Mesh(wheelGeo, wheelMat))
        this.disposables.push(wheelGeo, wheelMat)
      }
      this.interiorGroup.add(this.steeringWheel)
    }
    this.cockpitAnchor.position.set(-0.2, 1.12, 0.12)
    this.shell.add(this.cockpitAnchor)
    this.shell.add(this.interiorGroup)

    // ---------------- 车轮：Lathe 轮胎 + 10 辐轮毂 + 刹车盘 + 红色卡钳 ----------------
    const tireGeo = this.buildTireGeometry()
    const rimGeo = this.buildRimGeometry()
    const discGeo = new THREE.CylinderGeometry(0.168, 0.168, 0.026, 22).rotateZ(Math.PI / 2)
    this.disposables.push(tireGeo, tire, rim, discMat, caliper, discGeo)
    if (rimGeo) this.disposables.push(rimGeo)
    const calGeo = new THREE.BoxGeometry(0.07, 0.15, 0.1)

    const wheelPositions: Array<[number, number, number]> = [
      [-WHEEL_X, WHEEL_Z_FRONT, -1],
      [WHEEL_X, WHEEL_Z_FRONT, 1],
      [-WHEEL_X, WHEEL_Z_REAR, -1],
      [WHEEL_X, WHEEL_Z_REAR, 1]
    ]
    wheelPositions.forEach(([wx, wz, side], index) => {
      const steerGroup = new THREE.Group()
      steerGroup.position.set(wx, WHEEL_RADIUS, wz)
      const spinGroup = new THREE.Group()
      const tireMesh = new THREE.Mesh(tireGeo, tire)
      tireMesh.castShadow = true
      spinGroup.add(tireMesh)
      if (rimGeo) {
        const rimMesh = new THREE.Mesh(rimGeo, rim)
        rimMesh.castShadow = true
        spinGroup.add(rimMesh)
      }
      const discMesh = new THREE.Mesh(discGeo, discMat)
      spinGroup.add(discMesh)
      steerGroup.add(spinGroup)
      const calMesh = new THREE.Mesh(calGeo, caliper)
      calMesh.position.set(side * 0.035, 0.045, -0.12)
      steerGroup.add(calMesh)
      this.wheelsGroup.add(steerGroup)
      if (index < 2) this.steerGroups.push(steerGroup)
      this.spinGroups.push(spinGroup)
    })
    this.disposables.push(calGeo)

    this.interiorGroup.visible = false
    this.root.traverse((obj) => {
      obj.frustumCulled = true
    })
  }

  /** Lathe 轮胎：胎面平直 + 胎肩圆弧 + 胎壁外鼓 + 胎圈内收（绕 Y 轴生成后转到 X 轴） */
  private buildTireGeometry(): THREE.BufferGeometry {
    const half = 0.138
    const pts: THREE.Vector2[] = [
      new THREE.Vector2(0.246, -half),
      new THREE.Vector2(0.275, -half),
      new THREE.Vector2(0.312, -0.125),
      new THREE.Vector2(0.336, -0.105),
      new THREE.Vector2(0.346, -0.07),
      new THREE.Vector2(0.35, 0),
      new THREE.Vector2(0.346, 0.07),
      new THREE.Vector2(0.336, 0.105),
      new THREE.Vector2(0.312, 0.125),
      new THREE.Vector2(0.275, half),
      new THREE.Vector2(0.246, half)
    ]
    const g = new THREE.LatheGeometry(pts, 30)
    g.rotateZ(Math.PI / 2)
    return g
  }

  /** 轮毂：开口轮辋 + 双唇边 + 10 辐 + 中心盖 + 刹车盘（一次合并） */
  private buildRimGeometry(): THREE.BufferGeometry | null {
    const parts: THREE.BufferGeometry[] = []
    const barrel = new THREE.CylinderGeometry(0.248, 0.248, 0.25, 24, 1, true).rotateZ(Math.PI / 2)
    parts.push(barrel)
    for (const s of [-1, 1]) {
      const lip = new THREE.TorusGeometry(0.248, 0.016, 8, 26).rotateY(Math.PI / 2)
      lip.translate(s * 0.128, 0, 0)
      parts.push(lip)
    }
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      const spoke = new THREE.BoxGeometry(0.19, 0.225, 0.026)
      spoke.translate(0, 0.132, 0)
      spoke.rotateX(a)
      parts.push(spoke)
    }
    const hub = new THREE.CylinderGeometry(0.052, 0.058, 0.26, 16).rotateZ(Math.PI / 2)
    parts.push(hub)
    const merged = mergeGeometries(parts)
    parts.forEach((g) => g.dispose())
    return merged
  }

  /** 切换视角：外部车身 + 车轮 ↔ 内饰 */
  setCockpitView(enabled: boolean): void {
    this.exterior.visible = !enabled
    this.wheelsGroup.visible = !enabled
    this.interiorGroup.visible = enabled
  }

  /** 刷新车身姿态、车轮转向 / 滚动、方向盘、车灯与排气火焰 */
  update(state: VehicleState, dt: number, throttle = false): void {
    this.root.position.set(state.x, state.y, state.z)
    this.root.rotation.y = state.heading

    const airRatio = state.speed > 4 ? state.verticalVelocity / state.speed : 0
    const targetGroundPitch = state.grounded
      ? Math.atan(state.grade) * 0.9
      : THREE.MathUtils.clamp(Math.atan(airRatio) * 0.8, -0.45, 0.45)
    const kp = 1 - Math.exp(-9 * Math.max(dt, 0))
    this.smoothGroundPitch += (targetGroundPitch - this.smoothGroundPitch) * kp
    this.root.rotation.x = this.smoothGroundPitch

    const rollTarget = THREE.MathUtils.clamp(-state.yawRate * state.speed * 0.0016, -0.06, 0.06)
    const accel = dt > 0 ? (state.speed - this.lastSpeed) / dt : 0
    this.lastSpeed = state.speed
    const pitchTarget = THREE.MathUtils.clamp(-accel * 0.0022, -0.035, 0.05)
    const k = 1 - Math.exp(-8 * Math.max(dt, 0))
    this.smoothRoll += (rollTarget - this.smoothRoll) * k
    this.smoothPitch += (pitchTarget - this.smoothPitch) * k
    this.shell.rotation.z = this.smoothRoll
    this.shell.rotation.x = this.smoothPitch

    for (const g of this.steerGroups) g.rotation.y = state.steerAngle
    for (const g of this.spinGroups) g.rotation.x = -state.wheelSpin
    this.steeringWheel.rotation.z = state.steerAngle * 2.4

    const braking = state.braking
    const reversing = state.speed < -0.3
    this.taillightMat.emissiveIntensity = braking ? 6.5 : 2.2
    this.tailGlowMat.opacity = braking ? 0.95 : 0.32
    this.reverseMat.emissiveIntensity = reversing ? 4.5 : 0

    this.flickerTime += dt
    const burning = throttle && state.grounded && accel > 1.2 && state.speed > 2
    if (burning) {
      this.flame.visible = true
      const pulse = 0.72 + 0.28 * Math.sin(this.flickerTime * 47) + 0.12 * Math.sin(this.flickerTime * 113)
      this.flame.scale.set(1, Math.max(0.5, pulse), 1)
      this.flameMat.opacity = 0.6 + 0.25 * Math.sin(this.flickerTime * 61)
    } else if (this.flame.visible) {
      this.flame.visible = false
      this.flameMat.opacity = 0
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose()
    this.disposables.length = 0
    this.root.removeFromParent()
    this.root.clear()
  }

  private addMerged(
    parts: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    parent: THREE.Object3D,
    castShadow: boolean
  ): THREE.Mesh | null {
    if (parts.length === 0) return null
    const normalized = parts.map((g) => (g.index ? g.toNonIndexed() : g))
    const merged = mergeGeometries(normalized)
    parts.forEach((g) => g.dispose())
    normalized.forEach((g) => {
      if (!parts.includes(g)) g.dispose()
    })
    if (!merged) return null
    const mesh = new THREE.Mesh(merged, mat)
    mesh.name = name
    mesh.castShadow = castShadow
    parent.add(mesh)
    this.disposables.push(merged)
    return mesh
  }
}
