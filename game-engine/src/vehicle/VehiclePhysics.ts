// 街机式赛车运动模型（纯逻辑，不依赖 Three.js 与 DOM，便于单元测试）
// 阶段 4 扩展：
//   - 赛道查询改为通用接口（TrackModel.query）：支撑带 / 坡道 / 缺口 / 移动平台柱面 / 弯道护栏全部在赛道坐标 (s, d) 里判定
//   - 坡度：上坡减速、下坡加速（重力沿坡分量）；跳台离地时按坡度获得竖直初速度，落地判定需从上方接近路面
//   - 移动平台：站立时被平台横向带动（carry 速度）
//   - 漂移：高速时「刹车 + 转向」进入甩尾漂移（横向抓地上限放宽、适度降速），直踩刹车仍是全力制动
//   - 倒车：停稳后继续按住刹车（或键盘 S）自动倒车（限速 32 km/h），踩油门即刹停并恢复前进；倒车时转向自然反向
import type { TrackQueryResult } from '../track/TrackModel'
import { dimensions } from './GTDimensions'

export interface VehicleSpec {
  maxSpeed: number
  accel: number
  brakeDecel: number
  coastDecel: number
  wheelbase: number
  maxSteerAngle: number
  steerRate: number
  steerFalloff: number
  maxLatAccel: number
  halfWidth: number
  gravity: number
  fallLimitY: number
}

/** 默认车辆参数：0–100 km/h 约 2.4s，极速约 200 km/h（全关卡共用同一套车辆数据）
 *  maxLatAccel 决定过弯极限：可满舵通过的弯道半径 r = v² / maxLatAccel（18 m/s² 时 30 m/s 约需 50m 半径） */
export const DEFAULT_SPEC: VehicleSpec = {
  maxSpeed: 56,
  accel: 15.5,
  brakeDecel: 32,
  coastDecel: 4.2,
  wheelbase: 2.65, // effective arcade bicycle model, steering geometry corrected separately by GTAdapter
  maxSteerAngle: 0.52,
  steerRate: 3.4,
  steerFalloff: 0.042,
  maxLatAccel: 18,
  halfWidth: dimensions.collisionHalfWidth,
  gravity: 24,
  fallLimitY: -18
}

/** 坡度重力系数：完全按 g 会过于苛刻（街机手感），取 0.8（上坡明显掉速、下坡松油门也能提速） */
const SLOPE_GRAVITY_FACTOR = 0.8
/** 漂移时的横向抓地放宽倍数 */
const DRIFT_GRIP_FACTOR = 1.5
/** 贴护栏时车头被护栏带向赛道切线的最大角速度（rad/s） */
const WALL_ALIGN_RATE = 8.0
/** 倒车限速（m/s，约 32 km/h）与倒车加速度（m/s²） */
const REVERSE_MAX_SPEED = 9
const REVERSE_ACCEL = 6.5
/** 外力击退冲量（巨锤击飞等）的衰减率（1/s）：位移 ≈ 初速度 / 衰减率 */
const KNOCK_DECAY = 2.5

export interface VehicleState {
  x: number
  y: number
  z: number
  /** 车头朝向（弧度）：0 表示朝 -Z；正值向左转 */
  heading: number
  /** 沿车头方向的速度（m/s）：正 = 前进，负 = 倒车（倒车限速 REVERSE_MAX_SPEED） */
  speed: number
  /** 前轮视觉转角 */
  steerAngle: number
  /** 当前偏航角速度（rad/s） */
  yawRate: number
  verticalVelocity: number
  grounded: boolean
  wallContact: boolean
  wheelSpin: number
  braking: boolean
  /** 当前所在赛道弧长（米）：由赛道查询回填，用于检查点 / 终点 / 障碍 / 进度 */
  s: number
  /** 当前相对中心线横向偏移（米，右正左负） */
  d: number
  /** 当前中心线坡度 dy/ds（上坡为正） */
  grade: number
  /** 本帧是否处于漂移状态（供 HUD / 音效 / 测试使用） */
  drifting: boolean
  /** 外力击退速度（世界坐标 m/s，阶段 5 巨锤击飞用；随时间衰减，不随车头朝向变化） */
  knockX: number
  knockZ: number
}

export interface VehicleInput {
  throttle: boolean
  brake: boolean
  /** 转向：+1 左，-1 右 */
  steer: number
}

/** 赛道查询接口：由 TrackModel 实现，也便于在单元测试里注入假赛道 */
export interface SupportQuery {
  query(x: number, z: number, hintS: number, time: number, halfWidth: number): TrackQueryResult
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

export function createVehicleState(x = 0, z = 0, heading = 0): VehicleState {
  return {
    x,
    y: 0,
    z,
    heading,
    speed: 0,
    steerAngle: 0,
    yawRate: 0,
    verticalVelocity: 0,
    grounded: true,
    wallContact: false,
    wheelSpin: 0,
    braking: false,
    s: 0,
    d: 0,
    grade: 0,
    drifting: false,
    knockX: 0,
    knockZ: 0
  }
}

export class VehiclePhysics {
  readonly spec: VehicleSpec
  readonly state: VehicleState

  constructor(spec: VehicleSpec = DEFAULT_SPEC, initial?: VehicleState) {
    this.spec = spec
    this.state = initial ?? createVehicleState(0, 0, 0)
  }

  /** 重置到指定世界位置与赛道坐标（检查点 / 起点 / 跌落恢复），速度与转向清零 */
  resetTo(
    x: number,
    z: number,
    heading = 0,
    y = 0,
    s = 0,
    d = 0,
    grade = 0
  ): void {
    const st = this.state
    st.x = x
    st.z = z
    st.y = y
    st.heading = heading
    st.speed = 0
    st.steerAngle = 0
    st.yawRate = 0
    st.verticalVelocity = 0
    st.grounded = true
    st.wallContact = false
    st.braking = false
    st.drifting = false
    st.knockX = 0
    st.knockZ = 0
    st.s = s
    st.d = d
    st.grade = grade
  }

  /** 施加外力击退冲量（世界坐标 m/s）：替代原有击退速度，之后按 KNOCK_DECAY 衰减 */
  applyKnock(vx: number, vz: number): void {
    this.state.knockX = vx
    this.state.knockZ = vz
  }

  /** 当前高度是否低于通用跌落线（关卡可另用更严格的 fallY 判定） */
  get hasFallen(): boolean {
    return this.state.y < this.spec.fallLimitY
  }

  get speedKmh(): number {
    return this.state.speed * 3.6
  }

  /**
   * 推进一帧。
   * @param dt 步长（秒），调用方已限制上限
   * @param input 统一输入层的持续输入
   * @param track 赛道查询（支撑 / 护栏 / 坡度 / 平台带动）
   * @param time 模拟时间（秒），仅移动平台使用
   */
  step(dt: number, input: VehicleInput, track: SupportQuery, time = 0): void {
    if (dt <= 0) return
    const s = this.state
    const spec = this.spec
    const grounded = s.grounded

    // ---------- 1. 漂移判定（高速 + 刹车 + 打方向 = 甩尾漂移） ----------
    const drifting = grounded && input.brake && Math.abs(input.steer) > 0.3 && s.speed > 10
    s.drifting = drifting

    // ---------- 2. 转向：速度越高，允许的前轮转角越小（防止高速一打方向就甩尾） ----------
    const steerLimit = spec.maxSteerAngle / (1 + Math.abs(s.speed) * spec.steerFalloff)
    const steerTarget = clamp(input.steer, -1, 1) * steerLimit
    const maxSteerDelta = spec.steerRate * dt
    s.steerAngle += clamp(steerTarget - s.steerAngle, -maxSteerDelta, maxSteerDelta)
    if (Math.abs(s.steerAngle) < 0.0005 && input.steer === 0) s.steerAngle = 0

    // ---------- 3. 偏航：自行车模型 + 横向抓地上限（漂移时抓地上限放宽；腾空时失去转向） ----------
    let omega = 0
    const speedAbs = Math.abs(s.speed)
    if (grounded && speedAbs > 0.05) {
      // 倒车时 speed < 0：同样咬合方向角，车头偏航方向自然反向（倒车打左舵 = 车尾向左、车头向右）
      const raw = (s.speed / spec.wheelbase) * Math.tan(s.steerAngle)
      const gripLimit = (spec.maxLatAccel * (drifting ? DRIFT_GRIP_FACTOR : 1)) / Math.max(speedAbs, 4)
      omega = clamp(raw, -gripLimit, gripLimit)
      // 极低速时转向效果线性衰减，静止时不能原地旋转
      omega *= Math.min(1, speedAbs / 3)
    }
    s.yawRate = omega
    s.heading += omega * dt

    // ---------- 4. 纵向速度：油门 / 刹车（漂移为手刹式减速）/ 滑行阻力 + 坡度重力 ----------
    s.braking = grounded && input.brake && s.speed > 0.1
    if (grounded) {
      let accel = 0
      if (input.brake) {
        if (drifting) {
          // 手刹漂移：减速比全力制动温和得多，保留车速完成甩尾
          accel = -(6.5 + s.speed * 0.05)
        } else if (s.speed <= 0.6) {
          // 已停稳（或正在倒车）仍按住刹车：自动倒车（触屏「刹车/倒车」与键盘 S 相同）
          accel = -REVERSE_ACCEL
        } else {
          // 刹车优先级高于油门（同时按下时以刹车为准）
          accel = -(spec.brakeDecel + s.speed * 0.15)
        }
      } else if (input.throttle) {
        if (s.speed < -0.3) {
          // 倒车中踩油门：先全力刹停，停稳后下一帧转为前进
          accel = spec.brakeDecel
        } else {
          // 加速度随速度线性衰减，到达 maxSpeed 时自然为 0
          accel = spec.accel * (1 - Math.max(0, s.speed) / spec.maxSpeed)
        }
      } else if (s.speed > 0) {
        accel = -(spec.coastDecel + s.speed * 0.035)
      } else if (s.speed < 0) {
        // 倒车滑行：阻力朝 0 方向
        accel = spec.coastDecel + Math.abs(s.speed) * 0.035
      }
      // 坡度：上坡（grade > 0）减速，下坡（grade < 0）加速。
      // 静止且未按任何方向键时不自动溜坡（街机手感：停在坡上不会无缘无故后滑）
      if (!(s.speed === 0 && !input.throttle && !input.brake)) {
        const sinSlope = s.grade / Math.sqrt(1 + s.grade * s.grade)
        accel -= spec.gravity * SLOPE_GRAVITY_FACTOR * sinSlope
      }
      const next = s.speed + accel * dt
      // 除「停稳后按住刹车倒车」外，前进速度不会被刹车 / 滑行 / 坡度直接推成负值
      if (s.speed >= 0 && next < 0 && !(input.brake && s.speed <= 0.6)) {
        s.speed = 0
      } else {
        s.speed = clamp(next, -REVERSE_MAX_SPEED, spec.maxSpeed)
      }
    }

    // ---------- 5. 水平位移：移动平台带动 + 自身前进 + 护栏碰撞 ----------
    const fx = -Math.sin(s.heading)
    const fz = -Math.cos(s.heading)
    let nx = s.x
    let nz = s.z
    if (grounded) {
      // 站立在移动平台上：叠加支撑面横向速度
      const cur = track.query(s.x, s.z, s.s, time, spec.halfWidth)
      if (cur.support !== null) {
        nx += cur.carryX * dt
        nz += cur.carryZ * dt
      }
    }
    nx += fx * s.speed * dt + s.knockX * dt
    nz += fz * s.speed * dt + s.knockZ * dt
    // 击退速度按指数衰减（与地面 / 空中无关）：撞飞后横向滑出路面边缘即失去支撑坠落
    const knockDamp = Math.max(0, 1 - KNOCK_DECAY * dt)
    s.knockX *= knockDamp
    s.knockZ *= knockDamp
    if (Math.abs(s.knockX) < 0.02) s.knockX = 0
    if (Math.abs(s.knockZ) < 0.02) s.knockZ = 0

    const q = track.query(nx, nz, s.s, time, spec.halfWidth)
    if (q.wallSide) {
      nx = q.clampedX
      nz = q.clampedZ
      if (!s.wallContact) {
        // 首次撞击：一次性速度损失（简化固定系数）
        s.speed *= 0.72
      } else {
        // 持续贴着护栏刮擦：持续减速（温和，避免蹭墙立刻失速）
        s.speed = Math.max(0, s.speed - s.speed * 1.2 * dt)
      }
      // 护栏导向：贴着护栏时车头被护栏带向赛道切线。
      // 否则撞墙降速后转向半径骤减（r = v² / a），车会在路面上横甩、左右来回撞墙。
      let diff = q.heading - s.heading
      while (diff > Math.PI) diff -= Math.PI * 2
      while (diff < -Math.PI) diff += Math.PI * 2
      const align = clamp(diff, -WALL_ALIGN_RATE * dt, WALL_ALIGN_RATE * dt)
      s.heading += align
      s.yawRate = dt > 0 ? align / dt : 0
      s.wallContact = true
    } else {
      s.wallContact = false
    }
    s.x = nx
    s.z = nz
    const prevGrade = s.grade
    s.s = q.s
    s.d = q.d
    s.grade = q.grade

    // ---------- 6. 垂直方向：路面支撑 / 跳台起飞 / 自由落体与落地 ----------
    const wasGrounded = grounded
    const support = q.support
    // 位于路面下方较远处（跳台没跳过去，从平台下方坠落）不能吸附到路面
    const usableSupport = support !== null && (wasGrounded || s.y >= support - 0.6) ? support : null
    // 本帧下落坡度允许的贴地跟随量：连续下坡（每帧高度下降 <= 坡度 * 位移）直接贴地，
    // 不会因下坡时路面降低而误判腾空（否则下坡会失去转向/油门、变成一顿一顿的微跳）
    const followDown = 0.5 + s.speed * dt * 0.5
    if (usableSupport !== null) {
      if (wasGrounded && s.verticalVelocity <= 0.5 && s.y <= usableSupport + 0.8 && s.y >= usableSupport - followDown) {
        // 贴地：上坡时路面抬升、下坡时路面回落都稳定吸附
        s.y = usableSupport
        s.verticalVelocity = 0
        s.grounded = true
      } else if (s.y <= usableSupport + 0.02 && s.verticalVelocity <= 0) {
        s.y = usableSupport
        s.verticalVelocity = 0
        s.grounded = true
      } else {
        // 位于路面上方空中（上升或下降中）
        s.grounded = false
        s.verticalVelocity -= spec.gravity * dt
        s.y += s.verticalVelocity * dt
        if (s.y <= usableSupport && s.verticalVelocity <= 0) {
          s.y = usableSupport
          s.verticalVelocity = 0
          s.grounded = true
        }
      }
    } else {
      if (wasGrounded && s.verticalVelocity <= 0.5) {
        // 刚驶离路面 / 跳台末端：按上一帧地面坡度获得竖直初速度（上坡跳台 = 向上抛）
        const g = Math.max(0, prevGrade)
        s.verticalVelocity = (s.speed * g) / Math.sqrt(1 + g * g)
      }
      s.grounded = false
      s.verticalVelocity -= spec.gravity * dt
      s.y += s.verticalVelocity * dt
    }

    // ---------- 7. 车轮滚动角（纯视觉，用于轮毂旋转） ----------
    s.wheelSpin = (s.wheelSpin + (s.speed / dimensions.radius) * dt) % (2 * Math.PI)
  }
}
