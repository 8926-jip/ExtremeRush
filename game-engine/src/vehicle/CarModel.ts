// 程序化赛车模型（原创自制几何，非最终美术资产，阶段 6 会替换为高品质模型）
// 车身朝向：车头指向 -Z；车轮半径 0.34m、轴距约 2.68m、车宽 1.90m、车长约 4.48m。
// 结构：root（位置/朝向）→ shell（车身侧倾/俯仰） + 4 个车轮（前轮带转向组）。
// 第一人称所需的驾驶舱（仪表台、方向盘、A 柱、内衬）都建在 shell 内，切换视角不改变模型。
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { VehicleState } from './VehiclePhysics'

const WHEEL_RADIUS = 0.34

/** 车体侧面轮廓（[z, y] 坐标，车头为负 z），挤出后带 0.1m 倒角，形成圆润的车身 */
const BODY_PROFILE: Array<[number, number]> = [
  [-2.15, 0.32],
  [-2.12, 0.56],
  [-1.92, 0.77],
  [-0.98, 0.91],
  [-0.28, 1.24],
  [0.62, 1.285],
  [1.22, 1.03],
  [2.02, 0.97],
  [2.14, 0.74],
  [2.15, 0.36]
]

export class CarModel {
  readonly root = new THREE.Group()
  /** 第一人称相机挂载点（座舱内驾驶员位置） */
  readonly cockpitAnchor = new THREE.Object3D()

  private readonly shell = new THREE.Group()
  private readonly steerGroups: THREE.Group[] = []
  private readonly spinGroups: THREE.Group[] = []
  private readonly steeringWheel = new THREE.Group()
  private readonly taillightMat: THREE.MeshStandardMaterial
  private headlightMesh: THREE.Mesh | null = null
  private readonly disposables: Array<{ dispose(): void }> = []

  private smoothRoll = 0
  private smoothPitch = 0
  private smoothGroundPitch = 0
  private lastSpeed = 0

  constructor(paintColor = 0xff5a1f) {
    this.root.name = 'Car'
    this.root.rotation.order = 'YXZ'

    const paint = new THREE.MeshPhysicalMaterial({
      color: paintColor,
      metalness: 0.55,
      roughness: 0.28,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06
    })
    const trim = new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.4, roughness: 0.5 })
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0x16283a,
      metalness: 0.1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide
    })
    const tire = new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.92, metalness: 0.04 })
    const rim = new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.26, metalness: 0.95 })
    const headlight = new THREE.MeshStandardMaterial({
      color: 0x101418,
      emissive: 0xd9f0ff,
      emissiveIntensity: 2.2,
      roughness: 0.3
    })
    this.taillightMat = new THREE.MeshStandardMaterial({
      color: 0x240505,
      emissive: 0xff1f1f,
      emissiveIntensity: 1.2,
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

    // ---------- 车身外壳（挤出几何 + 倒角） ----------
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
      bevelSegments: 3,
      steps: 1,
      curveSegments: 1
    })
    // 挤出方向为局部 Z，转到车身 X 轴（车宽方向）
    bodyGeo.rotateY(-Math.PI / 2)
    bodyGeo.translate(0.85, 0, 0)
    const body = new THREE.Mesh(bodyGeo, paint)
    body.castShadow = true
    body.name = 'CarBody'
    this.shell.add(body)
    this.disposables.push(bodyGeo, paint)
    this.root.add(this.shell)

    // ---------- 玻璃（前挡 / 后窗 / 两侧窗）合并为一次绘制 ----------
    const glassParts: THREE.BufferGeometry[] = []
    {
      // 前挡风玻璃：从 (z=-1.08, y=1.01) 斜向上到 (z=-0.38, y=1.34)
      const ws = new THREE.BoxGeometry(1.42, 0.02, 0.8)
      ws.rotateX(-0.441)
      ws.translate(0, 1.175, -0.73)
      glassParts.push(ws)
      // 后窗：从 (z=0.72, y=1.385) 斜向下到 (z=1.32, y=1.13)
      const rw = new THREE.BoxGeometry(1.36, 0.02, 0.66)
      rw.rotateX(0.402)
      rw.translate(0, 1.255, 1.02)
      glassParts.push(rw)
      // 左右侧窗
      for (const side of [-1, 1]) {
        const sw = new THREE.BoxGeometry(0.014, 0.28, 1.12)
        sw.translate(side * 0.95, 1.06, 0.14)
        glassParts.push(sw)
      }
    }
    const glassGeo = mergeGeometries(glassParts)
    glassParts.forEach((g) => g.dispose())
    if (glassGeo) {
      const glassMesh = new THREE.Mesh(glassGeo, glass)
      glassMesh.renderOrder = 2
      this.shell.add(glassMesh)
      this.disposables.push(glassGeo, glass)
    }

    // ---------- 黑色饰件：前唇 / 侧裙 / 后扩散器 / 尾翼 ----------
    const trimParts: THREE.BufferGeometry[] = []
    {
      const splitter = new THREE.BoxGeometry(1.86, 0.05, 0.42).translate(0, 0.26, -2.06)
      const diffuser = new THREE.BoxGeometry(1.7, 0.12, 0.3).translate(0, 0.3, 2.1)
      const wing = new THREE.BoxGeometry(1.72, 0.045, 0.36).translate(0, 1.18, 2.05)
      trimParts.push(splitter, diffuser, wing)
      for (const side of [-1, 1]) {
        trimParts.push(new THREE.BoxGeometry(0.07, 0.1, 2.3).translate(side * 0.925, 0.26, 0.05))
        trimParts.push(new THREE.BoxGeometry(0.06, 0.17, 0.12).translate(side * 0.62, 1.07, 2.05))
      }
    }
    const trimGeo = mergeGeometries(trimParts)
    trimParts.forEach((g) => g.dispose())
    if (trimGeo) {
      const trimMesh = new THREE.Mesh(trimGeo, trim)
      trimMesh.castShadow = true
      this.shell.add(trimMesh)
      this.disposables.push(trimGeo, trim)
    }

    // ---------- 车灯 ----------
    const headParts: THREE.BufferGeometry[] = []
    for (const side of [-1, 1]) {
      headParts.push(new THREE.BoxGeometry(0.46, 0.1, 0.08).translate(side * 0.6, 0.64, -2.17))
    }
    const headGeo = mergeGeometries(headParts)
    headParts.forEach((g) => g.dispose())
    if (headGeo) {
      this.headlightMesh = new THREE.Mesh(headGeo, headlight)
      this.shell.add(this.headlightMesh)
      this.disposables.push(headGeo, headlight)
    }
    const tailGeo = new THREE.BoxGeometry(1.52, 0.09, 0.07)
    const tailMesh = new THREE.Mesh(tailGeo, this.taillightMat)
    tailMesh.position.set(0, 0.8, 2.2)
    this.shell.add(tailMesh)
    this.disposables.push(tailGeo, tailMesh.material as THREE.Material)

    // ---------- 驾驶舱内饰（静态部分合并） ----------
    // 尺寸按照「驾驶员眼位 (-0.34, 1.06, 0.16) 向前看」标定：
    // 仪表台在 z≈-0.72，方向盘在 z≈-0.36，车顶内衬只保留在座椅后方，避免遮挡前方视野。
    const interiorParts: THREE.BufferGeometry[] = []
    {
      // 仪表台 + 中控台
      interiorParts.push(new THREE.BoxGeometry(1.56, 0.13, 0.4).translate(0, 0.8, -0.72))
      // 仪表台下方前隔板：封住仪表台与地板之间的空隙
      interiorParts.push(new THREE.BoxGeometry(1.56, 0.5, 0.05).translate(0, 0.61, -0.52))
      // 车顶内衬（仅座舱后半段，位于相机后方）
      interiorParts.push(new THREE.BoxGeometry(1.5, 0.035, 0.62).translate(0, 1.245, 0.52))
      // 后隔板 + 地板 + 两侧内衬
      interiorParts.push(new THREE.BoxGeometry(1.56, 0.56, 0.07).translate(0, 0.84, 1.04))
      interiorParts.push(new THREE.BoxGeometry(1.6, 0.05, 2.1).translate(0, 0.36, 0.0))
      for (const side of [-1, 1]) {
        // A 柱：沿前挡风斜边（细柱，仅用于驾驶舱视角构图；不建侧门内衬，避免遮挡驾驶舱视野）
        const pillar = new THREE.BoxGeometry(0.05, 0.05, 0.62).rotateX(-0.441).translate(side * 0.8, 1.13, -0.54)
        interiorParts.push(pillar)
      }
      // 驾驶员座椅靠背
      interiorParts.push(new THREE.BoxGeometry(0.48, 0.52, 0.1).translate(-0.34, 0.86, 0.62))
    }
    const interiorGeo = mergeGeometries(interiorParts)
    interiorParts.forEach((g) => g.dispose())
    if (interiorGeo) {
      this.shell.add(new THREE.Mesh(interiorGeo, interior))
      this.disposables.push(interiorGeo, interior)
    }

    // 仪表盘（仪表台朝向驾驶员的一面，略向后倾）
    const clusterGeo = new THREE.BoxGeometry(0.26, 0.07, 0.015)
    const cluster = new THREE.Mesh(clusterGeo, glow)
    cluster.position.set(-0.34, 0.835, -0.512)
    cluster.rotation.x = -0.22
    this.shell.add(cluster)
    this.disposables.push(clusterGeo, glow)

    // ---------- 方向盘（随转向旋转） ----------
    {
      this.steeringWheel.position.set(-0.34, 0.8, -0.36)
      this.steeringWheel.rotation.x = -0.42
      const wheelParts: THREE.BufferGeometry[] = []
      const ring = new THREE.TorusGeometry(0.165, 0.022, 8, 26)
      wheelParts.push(ring)
      // 三根辐条
      wheelParts.push(new THREE.BoxGeometry(0.3, 0.034, 0.028).translate(0, -0.02, 0))
      wheelParts.push(new THREE.BoxGeometry(0.034, 0.14, 0.028).translate(-0.08, -0.085, 0))
      wheelParts.push(new THREE.BoxGeometry(0.034, 0.14, 0.028).translate(0.08, -0.085, 0))
      // 中央轮毂
      wheelParts.push(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12).rotateX(Math.PI / 2))
      const wheelGeo = mergeGeometries(wheelParts)
      wheelParts.forEach((g) => g.dispose())
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1c1f25, roughness: 0.6, metalness: 0.3 })
      if (wheelGeo) {
        this.steeringWheel.add(new THREE.Mesh(wheelGeo, wheelMat))
        this.disposables.push(wheelGeo, wheelMat)
      }
      this.shell.add(this.steeringWheel)
    }

    // ---------- 第一人称相机锚点（驾驶员眼位，位于方向盘后方） ----------
    this.cockpitAnchor.position.set(-0.2, 1.12, 0.12)
    this.shell.add(this.cockpitAnchor)

    // ---------- 四个车轮：轮胎 + 五辐轮毂 ----------
    const tireGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.26, 22, 1).rotateZ(Math.PI / 2)
    const rimParts: THREE.BufferGeometry[] = []
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.BoxGeometry(0.272, 0.05, 0.43)
      spoke.rotateX((i * Math.PI) / 5)
      rimParts.push(spoke)
    }
    const rimGeo = mergeGeometries(rimParts)
    rimParts.forEach((g) => g.dispose())
    this.disposables.push(tireGeo, tire)

    const wheelPositions: Array<[number, number]> = [
      [-0.82, -1.38], // 左前
      [0.82, -1.38], // 右前
      [-0.82, 1.3], // 左后
      [0.82, 1.3] // 右后
    ]
    wheelPositions.forEach(([wx, wz], index) => {
      const steerGroup = new THREE.Group()
      steerGroup.position.set(wx, WHEEL_RADIUS, wz)
      const spinGroup = new THREE.Group()
      const tireMesh = new THREE.Mesh(tireGeo, tire)
      tireMesh.castShadow = true
      spinGroup.add(tireMesh)
      if (rimGeo) {
        const rimMesh = new THREE.Mesh(rimGeo, rim)
        spinGroup.add(rimMesh)
      }
      steerGroup.add(spinGroup)
      this.root.add(steerGroup)
      // 前两个为转向轮
      if (index < 2) this.steerGroups.push(steerGroup)
      this.spinGroups.push(spinGroup)
    })
    if (rimGeo) {
      this.disposables.push(rimGeo, rim)
    }

    this.root.traverse((obj) => {
      obj.frustumCulled = true
    })
  }

  /**
   * 切换外部/驾驶舱视角时调整可见性：
   * 驾驶舱视角下车身外壳因背面剔除自动不可见，但独立网格（头灯、前轮）仍会穿帮，需一并隐藏。
   */
  setCockpitView(enabled: boolean): void {
    if (this.headlightMesh) this.headlightMesh.visible = !enabled
    for (const g of this.steerGroups) g.visible = !enabled
  }

  /** 用最新物理状态刷新车身姿态、车轮转向/滚动、方向盘与刹车灯 */
  update(state: VehicleState, dt: number): void {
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

    // 刹车灯：踩刹车时明显变亮
    this.taillightMat.emissiveIntensity = state.braking ? 3.4 : 1.2
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose()
    this.disposables.length = 0
    this.root.removeFromParent()
    this.root.clear()
  }
}
