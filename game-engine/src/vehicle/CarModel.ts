// 阶段 6：高品质程序化 GT 赛车（仍为原创自研几何，不加载任何外部模型 / 贴图，无版权风险）。
// 车身朝向：车头指向 -Z；车轮半径 0.34m、轴距 2.68m（前 z=-1.38 / 后 z=1.30）、车宽约 1.9m、车长约 4.4m。
// 结构：
//   root（位置 / 朝向 / 坡度俯仰）
//     ├─ shell（车身侧倾 / 俯仰）
//     │    ├─ exterior：车漆外壳 + 座舱罩 + 轮眉 + 气动件 + 车灯 + 玻璃 + 后视镜 + 尾翼（驾驶舱视角时整体隐藏）
//     │    └─ interior：仪表台 / 方向盘 / 座椅 / A 柱（驾驶舱视角时显示）
//     └─ wheels：四轮（前轮带转向组；每轮 = 轮胎 + 轮毂 + 刹车盘 + 卡钳）
// 材质按颜色合并为少量网格（paint / trim / accent / glass / lights …），控制 draw call；
// 尾灯 / 倒车灯 / 尾灯光晕 / 排气火焰随车辆状态实时变化，刹车与倒车时反馈明显。
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { VehicleState } from './VehiclePhysics'

const WHEEL_RADIUS = 0.34

/** 下车身侧面轮廓（[z, y]，车头为负 z）：低鼻锥 + 流畅腰线 + 短尾 */
const BODY_PROFILE: Array<[number, number]> = [
  [-2.16, 0.3],
  [-2.13, 0.5],
  [-1.95, 0.64],
  [-1.28, 0.72],
  [-0.5, 0.78],
  [0.3, 0.8],
  [1.2, 0.82],
  [1.86, 0.86],
  [2.12, 0.78],
  [2.18, 0.58],
  [2.18, 0.34],
  [1.86, 0.25],
  [-1.86, 0.25]
]

/** 座舱罩侧面轮廓（快背式车顶） */
const CABIN_PROFILE: Array<[number, number]> = [
  [-1.0, 0.76],
  [-0.42, 1.12],
  [0.34, 1.165],
  [1.32, 0.9],
  [1.4, 0.8]
]

/** 生成柔边圆形光晕贴图（尾灯光晕 / 车头灯 / 排气火焰共用） */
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

/** 沿 X 轴平移 / 旋转的小工具：返回一个盒子几何（中心平移到位） */
function box(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  if (rx) g.rotateX(rx)
  if (ry) g.rotateY(ry)
  if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  return g
}

/** 车轮拱形轮眉（环形扇面挤出，沿 X 方向加宽） */
function makeFenderGeo(zc: number, yc: number, rIn: number, rOut: number, width: number, side: 1 | -1): THREE.BufferGeometry {
  const shape = new THREE.Shape()
  const N = 9
  const a0 = -0.28
  const a1 = Math.PI + 0.28
  for (let i = 0; i <= N; i++) {
    const a = a0 + ((a1 - a0) * i) / N
    const u = zc + Math.cos(a) * rOut
    const v = yc + Math.sin(a) * rOut
    if (i === 0) shape.moveTo(u, v)
    else shape.lineTo(u, v)
  }
  for (let i = N; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / N
    shape.lineTo(zc + Math.cos(a) * rIn, yc + Math.sin(a) * rIn)
  }
  shape.closePath()
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 2,
    steps: 1,
    curveSegments: 1
  })
  if (side > 0) {
    // 形状 u→世界 z，v→y，挤出方向 → 世界 x 负向；平移到右侧（x 正）
    geo.rotateY(-Math.PI / 2)
    geo.translate(0.84 + width, 0, 0)
  } else {
    geo.rotateY(Math.PI / 2)
    geo.translate(-(0.84 + width), 0, 0)
  }
  return geo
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

  constructor(paintColor = 0xff5a1f, accentColor = 0xf3efe2) {
    this.root.name = 'Car'
    this.root.rotation.order = 'YXZ'
    this.exterior.name = 'CarExterior'
    this.wheelsGroup.name = 'CarWheels'
    this.interiorGroup.name = 'CarInterior'

    // ---------------- 材质 ----------------
    const paint = new THREE.MeshPhysicalMaterial({
      color: paintColor,
      metalness: 0.5,
      roughness: 0.26,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05
    })
    const accent = new THREE.MeshPhysicalMaterial({
      color: accentColor,
      metalness: 0.35,
      roughness: 0.3,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1
    })
    const trim = new THREE.MeshStandardMaterial({ color: 0x13161b, metalness: 0.45, roughness: 0.5 })
    const chrome = new THREE.MeshStandardMaterial({ color: 0x2c3038, metalness: 1.0, roughness: 0.22 })
    // 外部玻璃用不透明深色反光玻璃（比半透明更接近实车观感，也避免排序问题；驾驶舱视角时外部整体隐藏）
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0x09121b,
      metalness: 0.85,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      side: THREE.DoubleSide
    })
    const tire = new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.94, metalness: 0.02 })
    const rim = new THREE.MeshStandardMaterial({ color: 0xd2d8e0, roughness: 0.24, metalness: 0.96 })
    const caliper = new THREE.MeshStandardMaterial({ color: 0xc21f28, roughness: 0.38, metalness: 0.35 })
    const headlight = new THREE.MeshStandardMaterial({
      color: 0x10161c,
      emissive: 0xd9f0ff,
      emissiveIntensity: 2.6,
      roughness: 0.28
    })
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0x2a0505,
      emissive: 0xff2020,
      emissiveIntensity: 1.8,
      roughness: 0.35
    })
    this.reverseMat = new THREE.MeshStandardMaterial({
      color: 0x2a2c30,
      emissive: 0xffffff,
      emissiveIntensity: 0,
      roughness: 0.4
    })
    const interior = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.85, metalness: 0.08 })
    // 仪表盘背光：低亮度深青色，避免在驾驶舱视角里过亮抢镜
    const glow = new THREE.MeshStandardMaterial({
      color: 0x06141c,
      emissive: 0x1c86a8,
      emissiveIntensity: 0.55,
      roughness: 0.4
    })
    const glowTex = makeGlowTexture()
    this.tailGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xff2a1a,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
    const headGlowMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xb9dcff,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
    this.flameMat = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: 0xff8a2a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    this.disposables.push(
      paint,
      accent,
      trim,
      chrome,
      glass,
      tire,
      rim,
      caliper,
      headlight,
      this.taillightMat,
      this.reverseMat,
      interior,
      glow,
      glowTex,
      this.tailGlowMat,
      this.flameMat,
      headGlowMat
    )

    // ---------------- 车漆件（合并为一次绘制）：下车身 + 座舱罩 + 轮眉 + 车顶进气口 + 后视镜壳 ----------------
    const paintParts: THREE.BufferGeometry[] = []
    {
      // 下车身：侧面轮廓挤出 + 大倒角
      const shape = new THREE.Shape()
      BODY_PROFILE.forEach(([z, y], i) => {
        if (i === 0) shape.moveTo(z, y)
        else shape.lineTo(z, y)
      })
      shape.closePath()
      const bodyGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 1.7,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 4,
        steps: 1,
        curveSegments: 1
      })
      bodyGeo.rotateY(-Math.PI / 2)
      bodyGeo.translate(0.85, 0, 0)
      paintParts.push(bodyGeo)

      // 座舱罩（快背车顶 + 前后挡斜率）
      const cshape = new THREE.Shape()
      CABIN_PROFILE.forEach(([z, y], i) => {
        if (i === 0) cshape.moveTo(z, y)
        else cshape.lineTo(z, y)
      })
      cshape.closePath()
      const cabinGeo = new THREE.ExtrudeGeometry(cshape, {
        depth: 1.14,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 3,
        steps: 1,
        curveSegments: 1
      })
      cabinGeo.rotateY(-Math.PI / 2)
      cabinGeo.translate(0.57, 0, 0)
      paintParts.push(cabinGeo)

      // 四个轮眉
      paintParts.push(makeFenderGeo(-1.38, WHEEL_RADIUS, 0.4, 0.46, 0.16, 1))
      paintParts.push(makeFenderGeo(-1.38, WHEEL_RADIUS, 0.4, 0.46, 0.16, -1))
      paintParts.push(makeFenderGeo(1.3, WHEEL_RADIUS, 0.4, 0.46, 0.16, 1))
      paintParts.push(makeFenderGeo(1.3, WHEEL_RADIUS, 0.4, 0.46, 0.16, -1))

      // 车顶进气口
      paintParts.push(box(0.24, 0.06, 0.36, 0, 1.3, -0.08))
      // 后视镜壳
      for (const side of [-1, 1]) {
        paintParts.push(box(0.14, 0.08, 0.1, side * 0.99, 0.94, -0.56))
      }
    }
    this.addMerged(paintParts, paint, 'CarPaint', this.exterior, true)

    // ---------------- 黑色饰件（合并）：前唇 / 侧裙 / 扩散器 / 尾翼 / 格栅 / 进气口 / 引擎盖散热口 ----------------
    const trimParts: THREE.BufferGeometry[] = []
    {
      // 前唇 + 两侧导流小翼
      trimParts.push(box(1.86, 0.045, 0.46, 0, 0.22, -2.02))
      for (const side of [-1, 1]) {
        trimParts.push(box(0.3, 0.022, 0.16, side * 0.86, 0.36, -2.0, 0, 0, side * 0.2))
        // 侧裙
        trimParts.push(box(0.08, 0.11, 2.15, side * 0.95, 0.24, 0.04))
        // 侧进气口（后轮前）
        trimParts.push(box(0.04, 0.18, 0.44, side * 0.965, 0.6, 0.56, 0, 0, 0))
        // 后视镜支架
        trimParts.push(box(0.1, 0.03, 0.05, side * 0.9, 0.9, -0.56))
        // 尾部扩散器鳍片
        trimParts.push(box(0.035, 0.1, 0.38, side * 0.18, 0.27, 2.32))
        trimParts.push(box(0.035, 0.1, 0.38, side * 0.42, 0.27, 2.32))
        trimParts.push(box(0.035, 0.1, 0.38, side * 0.62, 0.27, 2.32))
      }
      // 车尾黑色后包围（打破车漆大平面，视觉上压低车尾；车身挤出含倒角止于 z=2.28，故后包围贴在其后）
      trimParts.push(box(1.78, 0.26, 0.09, 0, 0.4, 2.3))
      // 尾翼主翼 + 襟翼 + 鹅颈支架
      trimParts.push(box(1.72, 0.042, 0.4, 0, 1.14, 2.02, 0.14))
      trimParts.push(box(1.72, 0.04, 0.09, 0, 1.195, 2.2, 0.32))
      for (const side of [-1, 1]) {
        trimParts.push(box(0.05, 0.28, 0.14, side * 0.54, 0.99, 1.95, 0.1))
      }
      // 前格栅（三段）
      trimParts.push(box(0.62, 0.13, 0.06, 0, 0.4, -2.3))
      for (const side of [-1, 1]) {
        trimParts.push(box(0.34, 0.1, 0.06, side * 0.56, 0.38, -2.27, 0, side * -0.22))
      }
      // 引擎盖散热口（左右各一）
      for (const side of [-1, 1]) {
        trimParts.push(box(0.3, 0.02, 0.26, side * 0.4, 0.87, -0.88, 0.11))
      }
      // 座舱后引擎盖百叶（三条）
      for (let i = 0; i < 3; i++) {
        trimParts.push(box(0.62, 0.02, 0.07, 0, 0.93 - i * 0.014, 0.98 + i * 0.13, 0.24))
      }
    }
    this.addMerged(trimParts, trim, 'CarTrim', this.exterior, true)

    // ---------------- 装饰色件（合并）：赛车拉花 + 尾翼端板 + 轮毂中心盖 ----------------
    const accentParts: THREE.BufferGeometry[] = []
    {
      // 引擎盖双条纹（贴合引擎盖坡度）
      for (const side of [-1, 1]) {
        accentParts.push(box(0.17, 0.016, 1.2, side * 0.17, 0.797, -1.45, 0.119))
        // 车顶双条纹
        accentParts.push(box(0.15, 0.014, 0.72, side * 0.17, 1.272, 0.02))
        // 侧裙拉花
        accentParts.push(box(0.02, 0.05, 1.55, side * 0.962, 0.32, 0.05))
      }
      // 车尾拉花
      accentParts.push(box(1.3, 0.014, 0.16, 0, 0.953, 1.65))
      // 尾翼端板
      for (const side of [-1, 1]) {
        accentParts.push(box(0.035, 0.22, 0.48, side * 0.88, 1.14, 2.03))
      }
      // 轮毂中心盖（每轮一个，飞出到对应位置）
      for (const wx of [-0.82, 0.82]) {
        for (const wz of [-1.38, 1.3]) {
          const cap = new THREE.CylinderGeometry(0.06, 0.06, 0.285, 12)
          cap.rotateZ(Math.PI / 2)
          cap.translate(wx, WHEEL_RADIUS, wz)
          accentParts.push(cap)
        }
      }
    }
    this.addMerged(accentParts, accent, 'CarAccent', this.exterior, false)

    // ---------------- 玻璃（前挡 / 后窗 / 侧窗，合并） ----------------
    const glassParts: THREE.BufferGeometry[] = []
    {
      // 前挡风：(-1.0, 0.76) → (-0.42, 1.12)，沿座舱罩倒角外扩 0.105m 贴在表面
      const ws = new THREE.BoxGeometry(1.08, 0.02, 0.66)
      ws.rotateX(-0.556)
      ws.translate(0, 1.03, -0.765)
      glassParts.push(ws)
      // 后窗：(0.34, 1.165) → (1.32, 0.9)
      const rw = new THREE.BoxGeometry(1.04, 0.02, 0.98)
      rw.rotateX(0.264)
      rw.translate(0, 1.134, 0.857)
      glassParts.push(rw)
      // 侧窗（形状多边形，贴在座舱罩两侧）
      for (const side of [-1, 1]) {
        const s = new THREE.Shape()
        s.moveTo(-0.74, 0.82)
        s.lineTo(-0.34, 1.04)
        s.lineTo(0.26, 1.06)
        s.lineTo(0.78, 0.88)
        s.closePath()
        const sw = new THREE.ShapeGeometry(s)
        sw.rotateY(-Math.PI / 2)
        sw.translate(side * 0.678, 0, 0)
        glassParts.push(sw)
      }
    }
    this.addMerged(glassParts, glass, 'CarGlass', this.exterior, false)

    // ---------------- 车灯 ----------------
    const headParts: THREE.BufferGeometry[] = []
    for (const side of [-1, 1]) {
      // 主灯组（略向后掠）
      headParts.push(box(0.4, 0.055, 0.05, side * 0.56, 0.54, -2.31, 0, side * -0.2))
      // 日行灯细条
      headParts.push(box(0.3, 0.022, 0.04, side * 0.55, 0.47, -2.315, 0, side * -0.2))
      // 前雾灯
      headParts.push(box(0.1, 0.04, 0.04, side * 0.72, 0.34, -2.24, 0, side * -0.3))
    }
    this.addMerged(headParts, headlight, 'CarHeadlights', this.exterior, false)

    const tailParts: THREE.BufferGeometry[] = [
      // 贯穿式尾灯
      box(1.56, 0.06, 0.05, 0, 0.7, 2.31),
      // 两侧竖向灯刃
      box(0.05, 0.16, 0.05, -0.74, 0.62, 2.305),
      box(0.05, 0.16, 0.05, 0.74, 0.62, 2.305)
    ]
    this.addMerged(tailParts, this.taillightMat, 'CarTaillights', this.exterior, false)

    const reverseParts: THREE.BufferGeometry[] = [
      box(0.12, 0.045, 0.045, -0.5, 0.6, 2.3),
      box(0.12, 0.045, 0.045, 0.5, 0.6, 2.3)
    ]
    this.addMerged(reverseParts, this.reverseMat, 'CarReverse', this.exterior, false)

    // 排气管（四出，镀铬）
    const exhaustParts: THREE.BufferGeometry[] = []
    for (const x of [-0.5, -0.34, 0.34, 0.5]) {
      const tip = new THREE.CylinderGeometry(0.05, 0.056, 0.16, 10)
      tip.rotateX(Math.PI / 2)
      tip.translate(x, 0.31, 2.3)
      exhaustParts.push(tip)
    }
    this.addMerged(exhaustParts, chrome, 'CarExhaust', this.exterior, false)

    // ---------------- 尾灯 / 车头灯光晕（加色平面：远看更亮，替代昂贵 Bloom） ----------------
    {
      const tailGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.56), this.tailGlowMat)
      tailGlow.position.set(0, 0.68, 2.34)
      tailGlow.renderOrder = 3
      this.exterior.add(tailGlow)
      this.disposables.push(tailGlow.geometry)

      const headGlow = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), headGlowMat)
      headGlow.position.set(0, 0.52, -2.35)
      headGlow.rotation.y = Math.PI
      headGlow.renderOrder = 3
      this.exterior.add(headGlow)
      this.disposables.push(headGlow.geometry)
    }

    // ---------------- 排气火焰（全油门加速时闪烁） ----------------
    {
      const flameParts: THREE.BufferGeometry[] = []
      for (const x of [-0.42, 0.42]) {
        const f = new THREE.PlaneGeometry(0.2, 0.5)
        f.translate(x, 0.31, 2.56)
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

    // ---------------- 驾驶舱内饰（静态部分合并；追尾视角时隐藏，节省绘制） ----------------
    // 尺寸按照「驾驶员眼位 (-0.2, 1.12, 0.12) 向前看」标定：
    // 仪表台在 z≈-0.72，方向盘在 z≈-0.36，车顶内衬只保留在座椅后方，避免遮挡前方视野。
    const interiorParts: THREE.BufferGeometry[] = []
    {
      interiorParts.push(box(1.56, 0.13, 0.4, 0, 0.8, -0.72))
      interiorParts.push(box(1.56, 0.5, 0.05, 0, 0.61, -0.52))
      interiorParts.push(box(1.5, 0.035, 0.62, 0, 1.245, 0.52))
      interiorParts.push(box(1.56, 0.56, 0.07, 0, 0.84, 1.04))
      interiorParts.push(box(1.6, 0.05, 2.1, 0, 0.36, 0.0))
      for (const side of [-1, 1]) {
        const pillar = new THREE.BoxGeometry(0.05, 0.05, 0.62)
        pillar.rotateX(-0.441)
        pillar.translate(side * 0.8, 1.13, -0.54)
        interiorParts.push(pillar)
      }
      interiorParts.push(box(0.48, 0.52, 0.1, -0.34, 0.86, 0.62))
    }
    const interiorGeo = mergeGeometries(interiorParts)
    interiorParts.forEach((g) => g.dispose())
    if (interiorGeo) {
      const interiorMesh = new THREE.Mesh(interiorGeo, interior)
      this.interiorGroup.add(interiorMesh)
      this.disposables.push(interiorGeo)
    }

    // 仪表盘
    {
      const clusterGeo = new THREE.BoxGeometry(0.26, 0.07, 0.015)
      const cluster = new THREE.Mesh(clusterGeo, glow)
      cluster.position.set(-0.34, 0.835, -0.512)
      cluster.rotation.x = -0.22
      this.interiorGroup.add(cluster)
      this.disposables.push(clusterGeo)
    }

    // 方向盘（随转向旋转）
    {
      this.steeringWheel.position.set(-0.34, 0.8, -0.36)
      this.steeringWheel.rotation.x = -0.42
      const wheelParts: THREE.BufferGeometry[] = []
      wheelParts.push(new THREE.TorusGeometry(0.165, 0.022, 8, 26))
      wheelParts.push(box(0.3, 0.034, 0.028, 0, -0.02, 0))
      wheelParts.push(box(0.034, 0.14, 0.028, -0.08, -0.085, 0))
      wheelParts.push(box(0.034, 0.14, 0.028, 0.08, -0.085, 0))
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

    // 第一人称相机锚点（必须始终可见，放在 shell 而非 interiorGroup）
    this.cockpitAnchor.position.set(-0.2, 1.12, 0.12)
    this.shell.add(this.cockpitAnchor)
    this.shell.add(this.interiorGroup)

    // ---------------- 四个车轮：轮胎 + 双五辐轮毂 / 刹车盘 + 红色卡钳 ----------------
    const tireGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.27, 26, 1).rotateZ(Math.PI / 2)
    this.disposables.push(tireGeo, tire, rim, caliper)
    const rimParts: THREE.BufferGeometry[] = []
    {
      // 轮辋桶身（开口圆柱）+ 前后唇边
      const barrel = new THREE.CylinderGeometry(0.245, 0.245, 0.27, 20, 1, true).rotateZ(Math.PI / 2)
      rimParts.push(barrel)
      for (const s of [-1, 1]) {
        const lip = new THREE.TorusGeometry(0.245, 0.016, 8, 24).rotateY(Math.PI / 2)
        lip.translate(s * 0.135, 0, 0)
        rimParts.push(lip)
      }
      // 10 辐（5 根贯通辐条）
      for (let i = 0; i < 5; i++) {
        const spoke = new THREE.BoxGeometry(0.25, 0.05, 0.43)
        spoke.rotateX((i * Math.PI) / 5)
        rimParts.push(spoke)
      }
      // 刹车盘
      const disc = new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20).rotateZ(Math.PI / 2)
      rimParts.push(disc)
    }
    const rimGeo = mergeGeometries(rimParts)
    rimParts.forEach((g) => g.dispose())
    if (rimGeo) this.disposables.push(rimGeo)

    const wheelPositions: Array<[number, number, number]> = [
      [-0.82, -1.38, -1], // 左前
      [0.82, -1.38, 1], // 右前
      [-0.82, 1.3, -1], // 左后
      [0.82, 1.3, 1] // 右后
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
      steerGroup.add(spinGroup)
      // 红色刹车卡钳（位于轮毂外侧、不随车轮旋转）
      const calGeo = new THREE.BoxGeometry(0.07, 0.17, 0.12)
      const calMesh = new THREE.Mesh(calGeo, caliper)
      calMesh.position.set(side * 0.1, 0.04, -0.13)
      steerGroup.add(calMesh)
      this.disposables.push(calGeo)
      this.wheelsGroup.add(steerGroup)
      if (index < 2) this.steerGroups.push(steerGroup)
      this.spinGroups.push(spinGroup)
    })

    // 初始为追尾视角：隐藏只在驾驶舱视角可见的内饰
    this.interiorGroup.visible = false

    this.root.traverse((obj) => {
      obj.frustumCulled = true
    })
  }

  /**
   * 切换外部 / 驾驶舱视角：驾驶舱视角隐藏整个外部车身与车轮（含新增的轮眉、尾翼、排气、光晕等），
   * 同时显示内饰；追尾视角相反。
   */
  setCockpitView(enabled: boolean): void {
    this.exterior.visible = !enabled
    this.wheelsGroup.visible = !enabled
    this.interiorGroup.visible = enabled
  }

  /** 用最新物理状态刷新车身姿态、车轮转向/滚动、方向盘、车灯与排气火焰 */
  update(state: VehicleState, dt: number, throttle = false): void {
    this.root.position.set(state.x, state.y, state.z)
    this.root.rotation.y = state.heading

    // 整车俯仰：着地时贴合路面坡度（上坡抬头 / 下坡低头）；腾空时随竖直速度抬头 / 低头
    const airRatio = state.speed > 4 ? state.verticalVelocity / state.speed : 0
    const targetGroundPitch = state.grounded
      ? Math.atan(state.grade) * 0.9
      : THREE.MathUtils.clamp(Math.atan(airRatio) * 0.8, -0.45, 0.45)
    const kp = 1 - Math.exp(-9 * Math.max(dt, 0))
    this.smoothGroundPitch += (targetGroundPitch - this.smoothGroundPitch) * kp
    this.root.rotation.x = this.smoothGroundPitch

    // 车身侧倾 / 俯仰：由偏航角速度与纵向加速度推算，做指数平滑避免抖动
    const rollTarget = THREE.MathUtils.clamp(-state.yawRate * state.speed * 0.0016, -0.055, 0.055)
    const accel = dt > 0 ? (state.speed - this.lastSpeed) / dt : 0
    this.lastSpeed = state.speed
    const pitchTarget = THREE.MathUtils.clamp(-accel * 0.0022, -0.035, 0.05)
    const k = 1 - Math.exp(-8 * Math.max(dt, 0))
    this.smoothRoll += (rollTarget - this.smoothRoll) * k
    this.smoothPitch += (pitchTarget - this.smoothPitch) * k
    this.shell.rotation.z = this.smoothRoll
    this.shell.rotation.x = this.smoothPitch

    // 车轮：前轮转向、全部滚动
    for (const g of this.steerGroups) g.rotation.y = state.steerAngle
    for (const g of this.spinGroups) g.rotation.x = -state.wheelSpin

    // 方向盘：转向放大 2.4 倍（更接近真实手感）
    this.steeringWheel.rotation.z = state.steerAngle * 2.4

    // 刹车灯 / 倒车灯 / 尾灯光晕
    const braking = state.braking
    const reversing = state.speed < -0.3
    this.taillightMat.emissiveIntensity = braking ? 6.0 : 1.8
    this.tailGlowMat.opacity = braking ? 0.85 : 0.3
    this.reverseMat.emissiveIntensity = reversing ? 4.0 : 0

    // 排气火焰：全油门且明显加速时闪烁（纯视觉，不影响物理）
    this.flickerTime += dt
    const burning = throttle && state.grounded && accel > 1.2 && state.speed > 2
    if (burning) {
      this.flame.visible = true
      const pulse = 0.72 + 0.28 * Math.sin(this.flickerTime * 47) + 0.12 * Math.sin(this.flickerTime * 113)
      this.flame.scale.set(1, Math.max(0.5, pulse), 1)
      this.flameMat.opacity = 0.55 + 0.25 * Math.sin(this.flickerTime * 61)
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

  // ---------------- 内部：合并几何并加入父节点 ----------------
  private addMerged(
    parts: THREE.BufferGeometry[],
    mat: THREE.Material,
    name: string,
    parent: THREE.Object3D,
    castShadow: boolean
  ): THREE.Mesh | null {
    if (parts.length === 0) return null
    // 统一转成非索引几何再合并（ExtrudeGeometry 无索引、Box/Cylinder 有索引，混用会导致 mergeGeometries 失败）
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
