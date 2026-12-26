// 通用赛道数学模型（阶段 4）：把赛道表示为中心线（弧长 s）+ 横向偏移 d 的采样折线。
// - 纯数学逻辑（只依赖 three 的 Math 工具以外的原生运算，便于推理与复用），不创建任何渲染对象。
// - 支撑面 / 护栏 / 坡道 / 断裂路面 / 移动平台 / 移动挡板等全部在「(s, d) 赛道坐标」里描述，
//   因此直道、弯道、坡道、螺旋、跳跃缺口、窄桥可以共用同一套车辆物理与关卡流程。
//
// 坐标约定：
//   s：沿赛道中心线的弧长（米），从 0 开始递增
//   d：相对中心线的横向偏移（米），**正值 = 前进方向右侧**，负值 = 左侧
//   heading：与 Three.js 一致，0 表示朝 -Z；正值向左转
//   前方向量 f = (-sin h, -cos h)，右方向量 r = (cos h, -sin h)

export type LevelKind = 'coast' | 'stunt' | 'obstacle' | 'highway' | 'physics'

export type SurfaceStyle = 'asphalt' | 'sky' | 'hazard' | 'canyon' | 'bridge' | 'platform'

export type Zone = 'plain' | 'coast' | 'sky' | 'industry' | 'city' | 'mountain' | 'sea' | 'canyon'

export interface SlideSpec {
  /** 横向往复振幅（米） */
  amp: number
  /** 角速度（rad/s） */
  omega: number
  /** 初相位（rad） */
  phase?: number
}

export interface PieceSpec {
  /** 该段中心线弧长（米） */
  length: number
  /** 该段总转向角（rad，正 = 左转） */
  turn?: number
  /** 该段总爬升高度（米，正 = 上升）→ 坡度 grade = rise / length */
  rise?: number
  /** 路面半宽（米），缺省取 TrackSpec.defaultHalfWidth */
  halfWidth?: number
  /** 护栏：both（默认）/ left / right / none */
  guard?: 'both' | 'left' | 'right' | 'none'
  /** 护栏内侧距中心线的距离（米），缺省 = 半宽 - 1.1 */
  guardInner?: number
  /** 护栏生效区间（相对本段起点的局部弧长 [a, b]） */
  guardRange?: [number, number]
  /** 路面类型：road 普通路面（默认）/ none 无路面缺口 / platform 移动平台（路面整体随 slide 平移） */
  surface?: 'road' | 'none' | 'platform'
  /** 可通行横向区间 [dMin, dMax]（缺省 [-halfWidth, halfWidth]） */
  band?: [number, number]
  /** 逐点计算可通行横向区间；返回 null 表示该处无路面（断裂道路） */
  bandFn?: (localS: number, length: number) => [number, number] | null
  /** 移动平台：可通行带随 slide 偏移，位于其上的车辆会被横向带动 */
  slide?: SlideSpec
  /** 路面外观材质类别 */
  surfaceStyle?: SurfaceStyle
  /** 场景装饰分区（决定 Track 生成哪类景物） */
  zone?: Zone
}

export interface CoinSpec {
  s: number
  d: number
  /** 绝对高度（世界 y）；缺省 = 该处路面 + 1.55 */
  y?: number
}

export interface HammerSpec {
  /** 旋转中心所在弧长（位于道路中心线上） */
  s: number
  /** 角速度 rad/s（正负决定方向） */
  speed: number
  phase?: number
  /** 旋转臂半长（米），缺省 8.4（恰好扫过全路宽） */
  radius?: number
  /** 旋转平面离地高度（米），缺省 0.95 */
  height?: number
}

export interface SliderSpec {
  /** 挡板所在弧长 */
  s: number
  /** 横向往复振幅（米） */
  amp: number
  omega: number
  phase?: number
  /** 挡板宽度（沿 d 方向，米），缺省 3.4 */
  width?: number
  /** 挡板长度（沿 s 方向，米），缺省 2.0 */
  length?: number
  /** 挡板高度（米），缺省 1.5 */
  height?: number
}

export interface BarrelSpec {
  s: number
  d: number
}

export interface TrafficSpec {
  count: number
  /** 车道中心 d 值列表（循环使用） */
  lanes: number[]
  /** 初始分布弧长范围 [minS, maxS] */
  minS: number
  maxS: number
  /** 车速范围 m/s */
  minSpeed: number
  maxSpeed: number
  /** 伪随机种子（可复现，保证每次进入车流分布一致） */
  seed?: number
}

export interface TrackSpec {
  kind: LevelKind
  pieces: PieceSpec[]
  /** 赛道起始高度（世界 y，缺省 0）：云端等高空关卡把所有路面与实体整体抬高 */
  baseY?: number
  /** 出生点弧长（发车格） */
  spawnS: number
  /** 起点龙门弧长 */
  startLineS: number
  /** 终点线弧长 */
  finishS: number
  /** 检查点弧长（按通过顺序） */
  checkpointsS: number[]
  /** 低于该高度判定为跌落 */
  fallY: number
  defaultHalfWidth: number
  coins?: CoinSpec[]
  hammers?: HammerSpec[]
  sliders?: SliderSpec[]
  barrels?: BarrelSpec[]
  traffic?: TrafficSpec
}

/** 采样步长（米）：所有几何、碰撞查询与装饰都按此分辨率离散 */
export const SAMPLE_DS = 2

export interface PieceRange {
  index: number
  startS: number
  endS: number
  length: number
  x0: number
  y0: number
  z0: number
  heading0: number
  spec: PieceSpec
  halfWidth: number
  guardInner: number
  style: SurfaceStyle
  zone: Zone
}

export interface TrackSample {
  index: number
  s: number
  x: number
  y: number
  z: number
  heading: number
  pieceIndex: number
  hasSurface: boolean
  /** 静态可通行横向区间（未叠加 slide 偏移） */
  bandMin: number
  bandMax: number
  /** 护栏内侧距中心线的距离（正数）；null 表示该侧无护栏 */
  guardLeft: number | null
  guardRight: number | null
  style: SurfaceStyle
  zone: Zone
}

export interface TrackQueryResult {
  s: number
  d: number
  /** 中心线在该弧长处的路面高度（y） */
  y: number
  /** 沿 s 方向的坡度 dy/ds */
  grade: number
  /** 车辆中心处实际可站立的支撑高度；悬空 / 缺口为 null */
  support: number | null
  wallSide: 'left' | 'right' | null
  clampedX: number
  clampedZ: number
  /** 该处中心线的切线朝向（弧度）：贴护栏时用它将车头导向赛道方向 */
  heading: number
  /** 支撑面横向运动速度（世界坐标，仅移动平台非 0） */
  carryX: number
  carryZ: number
}

export interface TrackPoint {
  x: number
  y: number
  z: number
  heading: number
  grade: number
  rightX: number
  rightZ: number
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

export class TrackModel {
  readonly spec: TrackSpec
  readonly samples: TrackSample[] = []
  readonly pieces: PieceRange[] = []
  readonly totalLength: number
  readonly ds = SAMPLE_DS

  constructor(spec: TrackSpec) {
    this.spec = spec
    // ---------- 1. 逐段推进，计算每段起点的位姿 ----------
    let s = 0
    let x = 0
    let y = spec.baseY ?? 0
    let z = 0
    let heading = 0
    for (let i = 0; i < spec.pieces.length; i++) {
      const p = spec.pieces[i]
      const length = Math.max(0.0001, p.length)
      const halfWidth = p.halfWidth ?? spec.defaultHalfWidth
      const style = p.surfaceStyle ?? 'asphalt'
      const zone = p.zone ?? (spec.kind === 'coast' ? 'coast' : 'plain')
      const guardInner = p.guardInner ?? halfWidth - 1.1
      const range: PieceRange = {
        index: i,
        startS: s,
        endS: s + length,
        length,
        x0: x,
        y0: y,
        z0: z,
        heading0: heading,
        spec: p,
        halfWidth,
        guardInner,
        style,
        zone
      }
      this.pieces.push(range)
      // 推进到段尾（解析积分：恒定曲率圆弧 + 线性高度）
      const end = this.poseInPiece(range, length)
      x = end.x
      y = end.y
      z = end.z
      heading = range.heading0 + (p.turn ?? 0)
      s += length
    }
    this.totalLength = s

    // ---------- 2. 按固定步长采样（覆盖 [0, totalLength] 两端） ----------
    const count = Math.ceil(this.totalLength / SAMPLE_DS)
    for (let i = 0; i <= count; i++) {
      const cs = Math.min(this.totalLength, i * SAMPLE_DS)
      const piece = this.pieceAt(cs)
      const local = cs - piece.startS
      const pose = this.poseInPiece(piece, Math.min(local, piece.length))
      const sp = piece.spec
      const surfaceKind = sp.surface ?? 'road'
      let hasSurface = surfaceKind !== 'none' && piece.length > 0
      let band: [number, number] = sp.band ? [sp.band[0], sp.band[1]] : [-piece.halfWidth, piece.halfWidth]
      if (sp.bandFn) {
        const custom = sp.bandFn(local, piece.length)
        if (custom) band = [custom[0], custom[1]]
        else hasSurface = false
      }
      if (surfaceKind === 'none') hasSurface = false
      if (surfaceKind === 'platform') {
        // 移动平台：静态基准带由 band 决定，运行时叠加 slide 偏移
        band = sp.band ? [sp.band[0], sp.band[1]] : [-piece.halfWidth, piece.halfWidth]
        hasSurface = true
      }
      const guardMode = sp.guard ?? 'both'
      let guardLeft: number | null = null
      let guardRight: number | null = null
      if (hasSurface && guardMode !== 'none' && surfaceKind !== 'platform') {
        const range = sp.guardRange ?? [0, piece.length]
        const inRange = local >= range[0] - 0.01 && local <= range[1] + 0.01
        if (inRange) {
          // 护栏只立在真有路面的那一侧（断裂路面缺掉的一侧不悬空生成护栏，由警示条标出边缘）
          const gi = piece.guardInner
          if ((guardMode === 'both' || guardMode === 'left') && band[0] <= -gi + 0.25) guardLeft = gi
          if ((guardMode === 'both' || guardMode === 'right') && band[1] >= gi - 0.25) guardRight = gi
        }
      }
      this.samples.push({
        index: i,
        s: cs,
        x: pose.x,
        y: pose.y,
        z: pose.z,
        heading: pose.heading,
        pieceIndex: piece.index,
        hasSurface,
        bandMin: band[0],
        bandMax: band[1],
        guardLeft,
        guardRight,
        style: piece.style,
        zone: piece.zone
      })
    }
  }

  /** 段内局部弧长处中心线的解析位姿 */
  private poseInPiece(piece: PieceRange, localS: number): { x: number; y: number; z: number; heading: number } {
    const p = piece.spec
    const turn = p.turn ?? 0
    const rise = p.rise ?? 0
    const u = piece.length > 0 ? localS / piece.length : 0
    const h = piece.heading0 + turn * u
    const kappa = turn / piece.length
    let dx: number
    let dz: number
    if (Math.abs(kappa) < 1e-6) {
      dx = -Math.sin(piece.heading0) * localS
      dz = -Math.cos(piece.heading0) * localS
    } else {
      dx = (Math.cos(h) - Math.cos(piece.heading0)) / kappa
      dz = -(Math.sin(h) - Math.sin(piece.heading0)) / kappa
    }
    return {
      x: piece.x0 + dx,
      y: piece.y0 + rise * u,
      z: piece.z0 + dz,
      heading: h
    }
  }

  /** 按弧长找到所属段（二分查找） */
  pieceAt(s: number): PieceRange {
    const clamped = clamp(s, 0, this.totalLength)
    let lo = 0
    let hi = this.pieces.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (this.pieces[mid].startS <= clamped) lo = mid
      else hi = mid - 1
    }
    // 段边界处归后一段（除最后一段）
    while (lo < this.pieces.length - 1 && clamped >= this.pieces[lo].endS - 1e-9) lo++
    return this.pieces[lo]
  }

  /** 弧长 s、横向偏移 d 处的世界坐标与朝向（线性插值采样点） */
  pointAt(s: number, d = 0): TrackPoint {
    const cs = clamp(s, 0, this.totalLength)
    const f = cs / SAMPLE_DS
    const i0 = Math.min(this.samples.length - 1, Math.floor(f))
    const i1 = Math.min(this.samples.length - 1, i0 + 1)
    const t = f - i0
    const a = this.samples[i0]
    const b = this.samples[i1]
    const x = a.x + (b.x - a.x) * t
    const y = a.y + (b.y - a.y) * t
    const z = a.z + (b.z - a.z) * t
    const heading = a.heading + (b.heading - a.heading) * t
    const grade = b.s - a.s > 1e-6 ? (b.y - a.y) / (b.s - a.s) : 0
    const rightX = Math.cos(heading)
    const rightZ = -Math.sin(heading)
    return {
      x: x + rightX * d,
      y,
      z: z + rightZ * d,
      heading,
      grade,
      rightX,
      rightZ
    }
  }

  /** 弧长 s 处最近采样点（用于装饰与实体布局） */
  sampleAt(s: number): TrackSample {
    const idx = clamp(Math.round(s / SAMPLE_DS), 0, this.samples.length - 1)
    return this.samples[idx]
  }

  /**
   * 核心查询：给定世界坐标 (x, z)，返回赛道坐标 (s, d)、支撑高度、护栏钳制结果与支撑面速度。
   * @param hintS  上一帧的弧长（局部搜索起点；无效时退化为全局搜索）
   * @param time   模拟时间（秒，仅移动平台使用）
   * @param halfWidth 车体半宽（护栏按车体中心到护栏内侧减去半宽计算）
   */
  query(x: number, z: number, hintS: number, time: number, halfWidth: number): TrackQueryResult {
    const seg = this.findNearestSegment(x, z, hintS)
    const a = this.samples[seg.index]
    const b = this.samples[Math.min(this.samples.length - 1, seg.index + 1)]
    const t = seg.t
    const px = a.x + (b.x - a.x) * t
    const pz = a.z + (b.z - a.z) * t
    const s = a.s + (b.s - a.s) * t
    const heading = a.heading + (b.heading - a.heading) * t
    const y = a.y + (b.y - a.y) * t
    const grade = b.s - a.s > 1e-6 ? (b.y - a.y) / (b.s - a.s) : 0
    const rx = Math.cos(heading)
    const rz = -Math.sin(heading)
    let d = (x - px) * rx + (z - pz) * rz

    const sp = t < 0.5 ? a : b
    const piece = this.pieces[sp.pieceIndex]
    const slide = piece.spec.slide

    let bandMin = sp.bandMin
    let bandMax = sp.bandMax
    let carryX = 0
    let carryZ = 0
    if (slide && sp.hasSurface) {
      const phase = slide.phase ?? 0
      const off = slide.amp * Math.sin(slide.omega * time + phase)
      const offDot = slide.amp * slide.omega * Math.cos(slide.omega * time + phase)
      bandMin += off
      bandMax += off
      carryX = rx * offDot
      carryZ = rz * offDot
    }

    // 护栏钳制（在轨道坐标里判断，再映射回世界坐标，弯道同样成立）
    let wallSide: 'left' | 'right' | null = null
    let clampedX = x
    let clampedZ = z
    if (sp.guardLeft !== null) {
      const limit = -sp.guardLeft + halfWidth
      if (d < limit) {
        wallSide = 'left'
        d = limit
      }
    }
    if (sp.guardRight !== null) {
      const limit = sp.guardRight - halfWidth
      if (d > limit) {
        wallSide = wallSide ?? 'right'
        d = limit
      }
    }
    if (wallSide) {
      clampedX = px + rx * d
      clampedZ = pz + rz * d
    }

    // 支撑判定：仅当该处有路面且车辆中心落在可通行带内
    let support: number | null = null
    if (sp.hasSurface && d >= bandMin && d <= bandMax) {
      support = y
    }
    if (support === null) {
      carryX = 0
      carryZ = 0
    }

    return { s, d, y, grade, support, wallSide, clampedX, clampedZ, heading, carryX, carryZ }
  }

  private findNearestSegment(
    x: number,
    z: number,
    hintS: number
  ): { index: number; t: number; dist: number } {
    const last = this.samples.length - 2
    if (last < 0) return { index: 0, t: 0, dist: 0 }
    const evalSeg = (k: number): { index: number; t: number; dist: number } => {
      const a = this.samples[k]
      const b = this.samples[k + 1]
      const vx = b.x - a.x
      const vz = b.z - a.z
      const len2 = vx * vx + vz * vz
      let t = len2 > 1e-9 ? ((x - a.x) * vx + (z - a.z) * vz) / len2 : 0
      t = clamp(t, 0, 1)
      const qx = a.x + vx * t
      const qz = a.z + vz * t
      const dx = x - qx
      const dz = z - qz
      return { index: k, t, dist: Math.sqrt(dx * dx + dz * dz) }
    }

    let best: { index: number; t: number; dist: number } | null = null
    const hintIdx = Number.isFinite(hintS) ? Math.round(hintS / SAMPLE_DS) : -999
    if (hintIdx >= -25 && hintIdx <= this.samples.length + 25) {
      const center = clamp(hintIdx, 0, last)
      const radius = 26
      const lo = Math.max(0, center - radius)
      const hi = Math.min(last, center + radius)
      for (let k = lo; k <= hi; k++) {
        const r = evalSeg(k)
        if (!best || r.dist < best.dist) best = r
      }
    }
    // 局部结果离赛道过远（例如被传送或严重偏离）时做全局搜索，避免锁死在错误分支
    if (!best || best.dist > 26) {
      let global: { index: number; t: number; dist: number } | null = null
      for (let k = 0; k <= last; k++) {
        const r = evalSeg(k)
        if (!global || r.dist < global.dist) global = r
      }
      if (global) best = global
    }
    return best as { index: number; t: number; dist: number }
  }
}
