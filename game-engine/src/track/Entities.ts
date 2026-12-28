// 阶段 4 关卡交互实体（全部为程序化几何 + 确定性时间函数，便于自动化测试复现）：
//   - 空中金币（A 特技飞车）：旋转、拾取后消失
//   - 旋转巨锤 / 移动挡板 / 路障桶（B 障碍挑战 / D 物理挑战）：与车辆碰撞后由 RacingScene 施加惩罚
//   - 移动车流（C 公路竞速）：沿各自车道匀速行驶，可被追尾 / 刮碰
// 碰撞判定与视觉动画使用同一套公式（角度 = speed * time + phase / 挡板位置 = amp * sin(omega * time + phase)），
// 避免「看着没撞上却掉血」或「撞上了没反应」。
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createHazardStripeTexture } from '../core/ProceduralTextures'
import { trafficClearance } from '../vehicle/GTDimensions'
import type {
  BarrelSpec,
  CoinSpec,
  HammerSpec,
  SliderSpec,
  TrackModel,
  TrafficSpec
} from './TrackModel'
import type { VehicleState } from '../vehicle/VehiclePhysics'

// Bevelled brass rim, recessed enamel and raised triple stripe. One draw for every pickup.
function creditGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  function add(g: THREE.BufferGeometry, hex: number) {
    const flat = g.index ? g.toNonIndexed() : g
    if (g !== flat) g.dispose()
    const tint = new THREE.Color(hex)
    const color = new THREE.BufferAttribute(new Float32Array(flat.attributes.position.count * 3), 3)
    for (let i = 0; i < color.count; i++) color.setXYZ(i, tint.r, tint.g, tint.b)
    flat.setAttribute('color', color)
    parts.push(flat)
  }
  add(new THREE.CylinderGeometry(.402,.402,.079,32).rotateX(Math.PI / 2),0xbc6412)
  add(new THREE.TorusGeometry(.4,.059,7,32),0xffcb46)
  add(new THREE.TorusGeometry(.322,.013,5,32).translate(0,0,.042),0xffcf3b)
  for (const i of [-1,0,1]) {
    const g = new THREE.BoxGeometry(.085,.289,.037)
    const p = g.attributes.position
    for (let k=0;k<p.count;k++) p.setX(k,p.getX(k) + p.getY(k)*.41)
    g.computeVertexNormals()
    add(g.translate(i*.136,0,.052),0xffdf69)
  }
  const result = mergeGeometries(parts)!
  for (const part of parts) part.dispose()
  return result
}

interface CoinRuntime {
  spec: CoinSpec
  x: number
  y: number
  z: number
  collected: boolean
}

interface HammerRuntime {
  spec: HammerSpec
  rotor: THREE.Object3D
  radius: number
  roadY: number
  heading: number
}

interface SliderRuntime {
  spec: SliderSpec
  mesh: THREE.Object3D
  width: number
  length: number
  height: number
  roadY: number
  heading: number
}

interface TrafficRuntime {
  lane: number
  s0: number
  speed: number
  s: number
  colorIndex: number
}

interface BarrelRuntime {
  spec: BarrelSpec
  x: number
  y: number
  z: number
}

const COIN_SPIN_SPEED = 2.6

function createRng(seed: number): () => number {
  let s = (seed >>> 0) || 1
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export class TrackEntities {
  readonly group = new THREE.Group()
  private readonly model: TrackModel
  private readonly disposables: Array<{ dispose(): void }> = []

  private readonly coins: CoinRuntime[] = []
  private coinMesh: THREE.InstancedMesh | null = null
  private collected = 0

  private readonly hammers: HammerRuntime[] = []
  private readonly sliders: SliderRuntime[] = []
  private readonly barrels: BarrelRuntime[] = []
  private barrelMesh: THREE.InstancedMesh | null = null

  private readonly traffic: TrafficRuntime[] = []
  private trafficMesh: THREE.InstancedMesh | null = null
  private readonly trafficSpan: number
  /** 阶段 6：本帧拾取的金币世界坐标队列（供特效生成金币闪光，不影响任何判定） */
  private readonly pickups: Array<{ x: number; y: number; z: number }> = []

  private readonly dummy = new THREE.Object3D()

  constructor(model: TrackModel) {
    this.model = model
    this.group.name = 'Entities'
    const spec = model.spec
    this.trafficSpan = model.totalLength + 60
    this.buildCoins(spec.coins ?? [])
    this.buildHammers(spec.hammers ?? [])
    this.buildSliders(spec.sliders ?? [])
    this.buildBarrels(spec.barrels ?? [])
    this.buildTraffic(spec.traffic)
  }

  get coinTotal(): number {
    return this.coins.length
  }

  get coinsCollected(): number {
    return this.collected
  }

  get hammerCount(): number {
    return this.hammers.length
  }

  get sliderCount(): number {
    return this.sliders.length
  }

  get barrelCount(): number {
    return this.barrels.length
  }

  get trafficCount(): number {
    return this.traffic.length
  }

  /** 重新开始关卡：金币恢复、计数清零（其他实体由时间参数驱动，场景会把 simTime 归零） */
  reset(): void {
    for (const c of this.coins) c.collected = false
    this.collected = 0
    this.pickups.length = 0
    this.updateDynamic(0)
  }

  /** 取走并清空自上次调用以来拾取的金币坐标（特效 / 音效使用；不影响金币计数） */
  drainPickups(): Array<{ x: number; y: number; z: number }> {
    if (this.pickups.length === 0) return []
    const out = this.pickups.slice()
    this.pickups.length = 0
    return out
  }

  // ---------------- 视觉动画（时间驱动） ----------------

  updateDynamic(time: number, camera?: THREE.Camera, station?: number): void {
    this.updateCoins(time, camera, station)
    this.updateHammers(time)
    this.updateSliders(time)
    this.updateTraffic(time)
  }

  private updateCoins(time: number, camera?: THREE.Camera, station?: number): void {
    const mesh = this.coinMesh
    if (!mesh) return
    let visible = 0
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i]
      // Long courses turn through 360 degrees. Use route progress, not world Z,
      // to keep missed rings out of the chase camera and distant layers.
      const ahead = station === undefined ? undefined : c.spec.s - station
      if (ahead !== undefined && (c.collected || ahead <= .6 || ahead >= 540)) continue
      if (c.collected) {
        this.dummy.position.set(c.x, c.y - 50, c.z)
        this.dummy.scale.setScalar(0.0001)
        this.dummy.rotation.set(0, 0, 0)
      } else {
        this.dummy.position.set(c.x, c.y + Math.sin(time * 2.4 + i * 0.7) * 0.14, c.z)
        const phase = time * COIN_SPIN_SPEED + i * .5
        if (this.model.spec.kind === 'coast') {
          // Do not project a missed pickup over the vehicle as it passes the chase camera.
          const distance = camera ? camera.position.z - c.z : 24
          this.dummy.scale.setScalar(THREE.MathUtils.smoothstep(distance, 2.9, 9) * (.76 + .42 * THREE.MathUtils.smoothstep(distance, 11, 42)))
          this.dummy.rotation.set(0, Math.sin(phase) * .68, -.08)
        } else {
          const scale = ahead === undefined ? 1 : THREE.MathUtils.smoothstep(ahead, .6, 6.5) *
            (1 - THREE.MathUtils.smoothstep(ahead, 450, 540))
          this.dummy.scale.setScalar(scale)
          this.dummy.rotation.set(0, phase, 0)
        }
      }
      this.dummy.updateMatrix()
      mesh.setMatrixAt(visible++, this.dummy.matrix)
    }
    mesh.count = visible
    mesh.instanceMatrix.needsUpdate = true
  }

  private updateHammers(time: number): void {
    for (const h of this.hammers) {
      const theta = h.spec.speed * time + (h.spec.phase ?? 0)
      h.rotor.rotation.y = h.heading - theta
    }
  }

  private updateSliders(time: number): void {
    for (const sl of this.sliders) {
      const d = sl.spec.amp * Math.sin(sl.spec.omega * time + (sl.spec.phase ?? 0))
      const p = this.model.pointAt(sl.spec.s, d)
      sl.mesh.position.set(p.x, sl.roadY + sl.height / 2 + 0.02, p.z)
    }
  }

  private updateTraffic(time: number): void {
    const mesh = this.trafficMesh
    if (!mesh) return
    const total = this.model.totalLength
    for (let i = 0; i < this.traffic.length; i++) {
      const car = this.traffic[i]
      const raw = car.s0 + car.speed * time
      // 在 [-30, total + 30) 区间循环：驶出终点后从起点后方重新进入
      const s = -30 + (((raw + 30) % this.trafficSpan) + this.trafficSpan) % this.trafficSpan
      car.s = s
      const cs = Math.max(0, Math.min(total, s))
      const p = this.model.pointAt(cs, car.lane)
      this.dummy.position.set(p.x, p.y, p.z)
      this.dummy.rotation.set(0, p.heading, 0)
      this.dummy.scale.setScalar(s < 0 || s > total ? 0.0001 : 1)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }

  // ---------------- 碰撞 / 拾取查询（逻辑与动画使用同一公式） ----------------

  /** 金币拾取：传入车辆中心附近的世界坐标，返回本次新拾取数量 */
  collectCoins(cx: number, cy: number, cz: number): number {
    let got = 0
    const r2 = 1.75 * 1.75
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i]
      if (c.collected) continue
      const dx = cx - c.x
      const dy = cy - c.y
      const dz = cz - c.z
      if (dx * dx + dy * dy + dz * dz <= r2) {
        c.collected = true
        this.collected++
        got++
        this.pickups.push({ x: c.x, y: c.y, z: c.z })
      }
    }
    return got
  }

  /**
   * 旋转巨锤命中检测：未命中返回 null。
   * 命中时同时给出击退方向（赛道坐标：pushS 沿前进方向、pushD 横向，单位向量）——
   * 取巨锤臂上被撞点的切向速度方向（ω × r），横向分量过小时强制偏向车所在的外侧，
   * 保证「被锤扫中 = 被甩出路面」而不是原地掉速。
   */
  hammerHit(state: VehicleState, time: number): { index: number; pushS: number; pushD: number } | null {
    for (let i = 0; i < this.hammers.length; i++) {
      const h = this.hammers[i]
      if (!state.grounded || Math.abs(state.y - h.roadY) > 2.2) continue
      const rs = state.s - h.spec.s
      const rd = state.d
      if (Math.abs(rs) > h.radius + 1.5 || Math.abs(rd) > h.radius + 1.5) continue
      const theta = h.spec.speed * time + (h.spec.phase ?? 0)
      const cos = Math.cos(theta)
      const sin = Math.sin(theta)
      // 巨锤在赛道坐标 (s, d) 平面内是一条过旋转中心、方向为 (cosθ, sinθ) 的线段
      const perp = Math.abs(rs * sin - rd * cos)
      const proj = rs * cos + rd * sin
      if (perp < 0.95 && Math.abs(proj) <= h.radius + 0.2) {
        // 臂上距中心 proj 处的切向速度：ω * proj * (-sinθ, cosθ)
        let vs = -h.spec.speed * proj * sin
        let vd = h.spec.speed * proj * cos
        let len = Math.hypot(vs, vd)
        if (len < 0.5) {
          // 正好在旋转中心附近：没有切向速度，按车所在位置向外甩
          const side = state.d >= 0 ? 1 : -1
          vs = 0
          vd = side
          len = 1
        }
        vs /= len
        vd /= len
        // 横向分量不足时增大横向权重（沿路方向被扫中也要能甩出去）
        if (Math.abs(vd) < 0.62) {
          const side = Math.abs(vd) > 0.05 ? Math.sign(vd) : state.d >= 0 ? 1 : -1
          vd = side * 0.85
          vs *= 0.5
          const l2 = Math.hypot(vs, vd)
          vs /= l2
          vd /= l2
        }
        return { index: i, pushS: vs, pushD: vd }
      }
    }
    return null
  }

  /** 移动挡板命中检测：返回命中挡板的 { index, d }（d 为挡板当前横向位置），未命中返回 null */
  sliderHit(state: VehicleState, time: number): { index: number; d: number } | null {
    for (let i = 0; i < this.sliders.length; i++) {
      const sl = this.sliders[i]
      if (state.y > sl.roadY + sl.height + 1.2) continue
      const dCenter = sl.spec.amp * Math.sin(sl.spec.omega * time + (sl.spec.phase ?? 0))
      const ds = Math.abs(state.s - sl.spec.s)
      const dd = Math.abs(state.d - dCenter)
      if (ds < sl.length / 2 + 2.1 && dd < sl.width / 2 + 0.9) return { index: i, d: dCenter }
    }
    return null
  }

  /** 路障桶命中检测：返回命中桶索引，未命中返回 -1 */
  barrelHit(state: VehicleState): number {
    for (let i = 0; i < this.barrels.length; i++) {
      const b = this.barrels[i]
      if (state.y > b.y + 2.0) continue
      const p = this.model.pointAt(b.spec.s, b.spec.d)
      const dx = state.x - p.x
      const dz = state.z - p.z
      if (dx * dx + dz * dz < 1.55 * 1.55) return i
    }
    return -1
  }

  /** 车流阻挡检测：返回与车辆发生车身重叠的最近前车 { index, s, lane, speed }，未重叠返回 null。
   *  横向与纵向分别用玩家车、交通车辆的半宽及半长之和。
   *  相邻车道（±1.75）与正中央（d=0，距两侧车道 1.75）在车身重叠范围内，
   *  不能骑着中线从两辆车之间穿过，必须找空车道或等车流错开。
   *  位置 s 与 updateTraffic 使用同一公式，判定与视觉一致。 */
  trafficBlock(state: VehicleState, time: number): { index: number; s: number; lane: number; speed: number } | null {
    let best: { index: number; s: number; lane: number; speed: number; dist: number } | null = null
    for (let i = 0; i < this.traffic.length; i++) {
      const car = this.traffic[i]
      const raw = car.s0 + car.speed * time
      const s = -30 + (((raw + 30) % this.trafficSpan) + this.trafficSpan) % this.trafficSpan
      car.s = s
      if (Math.abs(state.d - car.lane) >= trafficClearance.lateral) continue
      const ds = Math.abs(state.s - s)
      if (ds >= trafficClearance.longitudinal) continue
      if (!best || ds < best.dist) best = { index: i, s, lane: car.lane, speed: car.speed, dist: ds }
    }
    return best ? { index: best.index, s: best.s, lane: best.lane, speed: best.speed } : null
  }

  /** 诊断快照（便于自动化测试读取实体运行状态） */
  snapshot(time: number): Record<string, unknown> {
    return {
      coins: { collected: this.collected, total: this.coins.length },
      hammers: this.hammers.length,
      sliders: this.sliders.length,
      barrels: this.barrels.length,
      traffic: this.traffic.length
        ? this.traffic.map((c) => {
            const raw = c.s0 + c.speed * time
            return {
              s: Math.round((-30 + (((raw + 30) % this.trafficSpan) + this.trafficSpan) % this.trafficSpan) * 10) / 10,
              lane: c.lane,
              speed: c.speed
            }
          })
        : []
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose()
    this.disposables.length = 0
    this.group.removeFromParent()
    this.group.clear()
  }

  // ---------------- 构建 ----------------

  private buildCoins(coins: CoinSpec[]): void {
    if (coins.length === 0) return
    for (const spec of coins) {
      const p = this.model.pointAt(spec.s, spec.d)
      this.coins.push({
        spec,
        x: p.x,
        y: spec.y ?? p.y + 1.55,
        z: p.z,
        collected: false
      })
    }
    const coast = this.model.spec.kind === 'coast'
    const geo = coast ? creditGeometry() : new THREE.TorusGeometry(0.55, 0.16, 8, 20)
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: coast,
      color: coast ? 0xffffff : 0xffc23d,
      metalness: coast ? .48 : .75,
      roughness: 0.28,
      emissive: 0xff9d12,
      emissiveIntensity: coast ? .15 : .5
    })
    const mesh = new THREE.InstancedMesh(geo, mat, this.coins.length)
    mesh.name = 'Coins'
    mesh.frustumCulled = false
    this.group.add(mesh)
    this.coinMesh = mesh
    this.disposables.push(mesh, geo, mat)
  }

  private buildHammers(hammers: HammerSpec[]): void {
    if (hammers.length === 0) return
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0xe8a020,
      metalness: 0.55,
      roughness: 0.35,
      emissive: 0x8a4a00,
      emissiveIntensity: 0.35
    })
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2c3440, metalness: 0.7, roughness: 0.4 })
    const headMat = new THREE.MeshStandardMaterial({ color: 0x3a3f48, metalness: 0.8, roughness: 0.32 })
    const postGeo = new THREE.CylinderGeometry(0.32, 0.42, 1, 10)
    this.disposables.push(beamMat, postMat, headMat, postGeo)

    for (const spec of hammers) {
      const radius = spec.radius ?? 8.4
      const height = spec.height ?? 0.95
      const s = Math.max(0, Math.min(this.model.totalLength, spec.s))
      const p = this.model.pointAt(s, 0)

      const post = new THREE.Mesh(postGeo, postMat)
      post.position.set(p.x, p.y + (height + 0.5) / 2, p.z)
      post.scale.set(1, height + 0.5, 1)
      this.group.add(post)

      const rotor = new THREE.Group()
      rotor.position.set(p.x, p.y + height, p.z)
      const arm = new THREE.BoxGeometry(0.34, 0.34, radius * 2)
      const headA = new THREE.BoxGeometry(1.15, 1.25, 0.95).translate(0, 0, radius)
      const headB = new THREE.BoxGeometry(1.15, 1.25, 0.95).translate(0, 0, -radius)
      const rotorGeo = mergeGeometries([arm, headA, headB])
      arm.dispose()
      headA.dispose()
      headB.dispose()
      if (rotorGeo) {
        const beam = new THREE.Mesh(rotorGeo, beamMat)
        const headGeoParts = new THREE.BoxGeometry(1.3, 1.4, 1.05).translate(0, 0, radius)
        const headGeoParts2 = new THREE.BoxGeometry(1.3, 1.4, 1.05).translate(0, 0, -radius)
        const headsGeo = mergeGeometries([headGeoParts, headGeoParts2])
        headGeoParts.dispose()
        headGeoParts2.dispose()
        rotor.add(beam)
        if (headsGeo) {
          rotor.add(new THREE.Mesh(headsGeo, headMat))
          this.disposables.push(headsGeo)
        }
        this.disposables.push(rotorGeo)
      }
      this.group.add(rotor)
      this.hammers.push({ spec, rotor, radius, roadY: p.y, heading: p.heading })
    }
  }

  private buildSliders(sliders: SliderSpec[]): void {
    if (sliders.length === 0) return
    const tex = createHazardStripeTexture()
    tex.repeat.set(2, 1)
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.55,
      metalness: 0.25,
      emissive: 0x3a2a00,
      emissiveIntensity: 0.25
    })
    this.disposables.push(tex, mat)
    for (const spec of sliders) {
      const width = spec.width ?? 3.4
      const length = spec.length ?? 2.0
      const height = spec.height ?? 1.5
      const s = Math.max(0, Math.min(this.model.totalLength, spec.s))
      const p = this.model.pointAt(s, 0)
      const geo = new THREE.BoxGeometry(width, height, length)
      const mesh = new THREE.Mesh(geo, mat)
      mesh.rotation.y = p.heading
      this.group.add(mesh)
      this.disposables.push(geo)
      this.sliders.push({ spec, mesh, width, length, height, roadY: p.y, heading: p.heading })
    }
  }

  private buildBarrels(barrels: BarrelSpec[]): void {
    if (barrels.length === 0) return
    const geo = new THREE.CylinderGeometry(0.55, 0.62, 1.15, 12)
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe0591f,
      roughness: 0.6,
      metalness: 0.25,
      emissive: 0x4a1500,
      emissiveIntensity: 0.3
    })
    this.disposables.push(geo, mat)
    const mesh = new THREE.InstancedMesh(geo, mat, barrels.length)
    mesh.name = 'Barrels'
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i]
      const p = this.model.pointAt(b.s, b.d)
      this.barrels.push({ spec: b, x: p.x, y: p.y, z: p.z })
      this.dummy.position.set(p.x, p.y + 0.575, p.z)
      this.dummy.rotation.set(0, 0, 0)
      this.dummy.scale.setScalar(1)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    this.group.add(mesh)
    this.barrelMesh = mesh
  }

  private buildTraffic(traffic: TrafficSpec | undefined): void {
    if (!traffic || traffic.count <= 0) return
    const rng = createRng(traffic.seed ?? 20261226)
    const span = traffic.maxS - traffic.minS
    for (let i = 0; i < traffic.count; i++) {
      const lane = traffic.lanes[i % traffic.lanes.length]
      const s0 = traffic.minS + (span * (i + 0.25 + rng() * 0.5)) / traffic.count
      const speed = traffic.minSpeed + rng() * (traffic.maxSpeed - traffic.minSpeed)
      this.traffic.push({ lane, s0, speed, s: s0, colorIndex: i })
    }

    // 简化的车流模型：车身 + 座舱（合并为一个几何体，实例化绘制 1 次）
    const body = new THREE.BoxGeometry(1.9, 0.62, 4.3).translate(0, 0.75, 0)
    const cabin = new THREE.BoxGeometry(1.62, 0.55, 2.1).translate(0, 1.33, 0.25)
    const geo = mergeGeometries([body, cabin])
    body.dispose()
    cabin.dispose()
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.45 })
    const mesh = new THREE.InstancedMesh(geo, mat, traffic.count)
    mesh.name = 'Traffic'
    const palette = [0x3f7fd6, 0xd9dde3, 0xd85a3a, 0x4fbf8a, 0xe0b040, 0x8a63d2]
    const color = new THREE.Color()
    for (let i = 0; i < traffic.count; i++) {
      color.setHex(palette[i % palette.length])
      mesh.setColorAt(i, color)
      // 初始化矩阵（避免首帧前未设置）
      this.dummy.position.set(0, -100, 0)
      this.dummy.updateMatrix()
      mesh.setMatrixAt(i, this.dummy.matrix)
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.frustumCulled = false
    this.group.add(mesh)
    this.trafficMesh = mesh
    if (geo) this.disposables.push(geo)
    this.disposables.push(mat)
  }
}
