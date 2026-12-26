// 街机式赛车运动模型（纯逻辑，不依赖 Three.js 与 DOM，便于单元测试）
// 第一阶段不引入物理引擎：纵向由加速度/阻力驱动，横向由「自行车模型 + 抓地上限」驱动，
// 垂直方向只处理「是否有路面支撑」与自由落体，用于跌落检测。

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

/** 默认车辆参数：0–100 km/h 约 2.4s，极速约 200 km/h */
export const DEFAULT_SPEC: VehicleSpec = {
  maxSpeed: 56,
  accel: 15.5,
  brakeDecel: 32,
  coastDecel: 4.2,
  wheelbase: 2.65,
  maxSteerAngle: 0.52,
  steerRate: 3.4,
  steerFalloff: 0.042,
  maxLatAccel: 13,
  halfWidth: 0.95,
  gravity: 24,
  fallLimitY: -18
}

export interface VehicleState {
  x: number
  y: number
  z: number
  /** 车头朝向（弧度）：0 表示朝 -Z；正值向左转 */
  heading: number
  /** 沿车头方向的速度（m/s，>= 0） */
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
}

export interface VehicleInput {
  throttle: boolean
  brake: boolean
  /** 转向：+1 左，-1 右 */
  steer: number
}

export interface SupportQuery {
  supportHeightAt(x: number, z: number): number | null
  resolveBarrier(x: number, z: number, carHalfWidth: number): { clampedX: number } | null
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
    braking: false
  }
}

export class VehiclePhysics {
  readonly spec: VehicleSpec
  readonly state: VehicleState

  constructor(spec: VehicleSpec = DEFAULT_SPEC, initial?: VehicleState) {
    this.spec = spec
    this.state = initial ?? createVehicleState(0, 0, 0)
  }

  /** 重置到指定位置（检查点 / 跌落恢复），速度与转向清零 */
  resetTo(x: number, z: number, heading = 0): void {
    const s = this.state
    s.x = x
    s.z = z
    s.y = 0
    s.heading = heading
    s.speed = 0
    s.steerAngle = 0
    s.yawRate = 0
    s.verticalVelocity = 0
    s.grounded = true
    s.wallContact = false
    s.braking = false
  }

  /** 当前是否处于跌落判定线以下 */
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
   * @param track 路面 / 护栏查询
   */
  step(dt: number, input: VehicleInput, track: SupportQuery): void {
    if (dt <= 0) return
    const s = this.state
    const spec = this.spec
    const grounded = s.grounded

    // ---------- 1. 转向：速度越高，允许的前轮转角越小（防止高速一打方向就甩尾） ----------
    const steerLimit = spec.maxSteerAngle / (1 + s.speed * spec.steerFalloff)
    const steerTarget = clamp(input.steer, -1, 1) * steerLimit
    const maxSteerDelta = spec.steerRate * dt
    s.steerAngle += clamp(steerTarget - s.steerAngle, -maxSteerDelta, maxSteerDelta)
    if (Math.abs(s.steerAngle) < 0.0005 && input.steer === 0) s.steerAngle = 0

    // ---------- 2. 偏航：自行车模型 + 横向抓地上限（高空时失去转向） ----------
    let omega = 0
    if (grounded && s.speed > 0.05) {
      const raw = (s.speed / spec.wheelbase) * Math.tan(s.steerAngle)
      const gripLimit = spec.maxLatAccel / Math.max(s.speed, 4)
      omega = clamp(raw, -gripLimit, gripLimit)
      // 极低速时转向效果线性衰减，静止时不能原地旋转
      omega *= Math.min(1, s.speed / 3)
    }
    s.yawRate = omega
    s.heading += omega * dt

    // ---------- 3. 纵向速度：油门 / 刹车 / 滑行阻力 ----------
    s.braking = grounded && input.brake && s.speed > 0.1
    if (grounded) {
      let accel = 0
      if (input.brake) {
        // 刹车优先级高于油门（同时按下时以刹车为准），能量回收式减速到 0 为止
        accel = -(spec.brakeDecel + s.speed * 0.15)
      } else if (input.throttle) {
        // 加速度随速度线性衰减，到达 maxSpeed 时自然为 0
        accel = spec.accel * (1 - s.speed / spec.maxSpeed)
      } else {
        accel = -(spec.coastDecel + s.speed * 0.035)
      }
      s.speed = clamp(s.speed + accel * dt, 0, spec.maxSpeed)
    }

    // ---------- 4. 水平位移 + 护栏碰撞 ----------
    const fx = -Math.sin(s.heading)
    const fz = -Math.cos(s.heading)
    let nx = s.x + fx * s.speed * dt
    let nz = s.z + fz * s.speed * dt

    const hit = track.resolveBarrier(nx, nz, spec.halfWidth)
    if (hit) {
      nx = hit.clampedX
      if (!s.wallContact) {
        // 首次撞击：一次性速度损失（角度越斜损失越明显，此处取简化固定系数）
        s.speed *= 0.72
      } else {
        // 持续贴着护栏刮擦：持续减速
        s.speed = Math.max(0, s.speed - s.speed * 2.2 * dt)
      }
      s.wallContact = true
    } else {
      s.wallContact = false
    }
    s.x = nx
    s.z = nz

    // ---------- 5. 垂直方向：路面支撑 / 自由落体 ----------
    const support = track.supportHeightAt(s.x, s.z)
    if (support !== null) {
      if (s.y <= support + 0.02 && s.verticalVelocity <= 0) {
        s.y = support
        s.verticalVelocity = 0
        s.grounded = true
      } else {
        // 位于路面上方空中（例如从更高处落到路面）
        s.grounded = false
        s.verticalVelocity -= spec.gravity * dt
        s.y += s.verticalVelocity * dt
        if (s.y <= support) {
          s.y = support
          s.verticalVelocity = 0
          s.grounded = true
        }
      }
    } else {
      // 悬空区域：自由落体，失去驱动与转向能力
      s.grounded = false
      s.verticalVelocity -= spec.gravity * dt
      s.y += s.verticalVelocity * dt
    }

    // ---------- 6. 车轮滚动角（纯视觉，用于轮毂旋转） ----------
    s.wheelSpin += (s.speed / 0.34) * dt
  }
}
