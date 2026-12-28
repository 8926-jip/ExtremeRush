// 摄像机系统：第三人称追尾视角 + 第一人称驾驶舱视角
// 两种视角共享同一车辆状态；切换视角只改变相机的位置/朝向求解方式，绝不改动车辆物理状态。
import * as THREE from 'three'
import type { VehicleState } from '../vehicle/VehiclePhysics'
import type { CarModelApi } from '../vehicle/GTAdapter'

export type CameraMode = 'chase' | 'cockpit'

const CHASE_BASE_FOV = 55
const CHASE_MAX_FOV = 64
const COCKPIT_FOV = 74

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt))
}

export class CameraSystem {
  readonly camera: THREE.PerspectiveCamera
  private mode: CameraMode = 'chase'

  // 第三人称平滑跟随用的内部状态
  private readonly chasePos = new THREE.Vector3(0, 3, 8)
  private readonly chaseLook = new THREE.Vector3(0, 1, 0)
  private lastX = 0
  private lastZ = 0
  private readonly tmpPos = new THREE.Vector3()
  private readonly tmpLook = new THREE.Vector3()
  private readonly tmpForward = new THREE.Vector3()
  private currentFov = CHASE_BASE_FOV
  private initialized = false

  constructor() {
    this.camera = new THREE.PerspectiveCamera(CHASE_BASE_FOV, 1, 0.12, 1300)
    this.camera.position.set(0, 3.2, 7.5)
    this.camera.lookAt(0, 1, -2)
  }

  getMode(): CameraMode {
    return this.mode
  }

  /** 切换视角：仅改求解方式，不触碰车辆位置/速度 */
  toggle(state: VehicleState): CameraMode {
    this.mode = this.mode === 'chase' ? 'cockpit' : 'chase'
    if (this.mode === 'chase') {
      this.snapChase(state)
    }
    return this.mode
  }

  /** 根据容器尺寸更新投影 */
  resize(width: number, height: number): void {
    this.camera.aspect = Math.max(1, width) / Math.max(1, height)
    this.camera.updateProjectionMatrix()
  }

  /** 立即对齐到第三人称追尾位置（车辆重置 / 初始化 / 从驾驶舱切回时调用） */
  snapChase(state: VehicleState): void {
    this.lastX = state.x
    this.lastZ = state.z
    this.solveChaseTarget(state, 0, this.tmpPos, this.tmpLook)
    this.chasePos.copy(this.tmpPos)
    this.chaseLook.copy(this.tmpLook)
    this.initialized = true
    this.applyCamera(this.tmpPos, this.tmpLook)
  }

  /**
   * 每帧更新相机。
   * @param dt 步长（秒）
   * @param state 车辆物理状态
   * @param car 车辆模型（第一人称使用座舱锚点位置）
   * @param speedRatio 0..1 速度占比（用于 FOV 速度感）
   * @param elapsed 全局时间（用于第一人称细微路感振动）
   */
  update(
    dt: number,
    state: VehicleState,
    car: CarModelApi,
    speedRatio: number,
    elapsed: number
  ): void {
    if (this.mode === 'chase') {
      this.updateChase(dt, state, speedRatio)
    } else {
      this.updateCockpit(car, speedRatio, elapsed)
    }
  }

  // ---------------- 第三人称追尾 ----------------

  private solveChaseTarget(
    state: VehicleState,
    speedRatio: number,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3
  ): void {
    const sin = Math.sin(state.heading)
    const cos = Math.cos(state.heading)
    // 车头方向（-Z 为前）
    const fx = -sin
    const fz = -cos
    // 车辆后方距离随速度略拉远，增强速度感
    const back = 5.94 + speedRatio * .43
    const height = 2.34 + speedRatio * .14
    outPos.set(state.x - fx * back, state.y + height, state.z - fz * back)
    // 视线落在车头前方，让车辆处于画面偏下位置
    outLook.set(state.x + fx * 4.8, state.y + .34, state.z + fz * 4.8)
    // 防止穿地：相机高度不得低于车辆所在路面 0.9m
    if (outPos.y < state.y + 0.9) outPos.y = state.y + 0.9
  }

  private updateChase(dt: number, state: VehicleState, speedRatio: number): void {
    if (!this.initialized) {
      this.snapChase(state)
    }
    this.solveChaseTarget(state, speedRatio, this.tmpPos, this.tmpLook)
    // Carry translation with the car. A world-space spring alone adds speed / k metres
    // to the camera distance, shrinking the vehicle by more than half at top speed.
    const dx = state.x-this.lastX, dz = state.z-this.lastZ
    this.chasePos.x += dx
    this.chasePos.z += dz
    this.chaseLook.x += dx
    this.chaseLook.z += dz
    this.lastX=state.x
    this.lastZ=state.z

    // 位置用较低阻尼（顺滑跟随），视线用较高阻尼（转向时提前看向弯心方向）
    const posK = 1 - Math.exp(-7 * dt)
    const lookK = 1 - Math.exp(-11 * dt)
    this.chasePos.lerp(this.tmpPos, posK)
    this.chaseLook.lerp(this.tmpLook, lookK)

    // 车辆快速下坠时相机不要跟着钻进地面：仍以车辆位置兜底
    if (this.chasePos.y < state.y + 0.75) this.chasePos.y = state.y + 0.75

    // Increase FOV gently, keeping the lower bumper clear of the controls.
    const targetFov = CHASE_BASE_FOV + (CHASE_MAX_FOV - CHASE_BASE_FOV) * speedRatio
    this.currentFov = damp(this.currentFov, targetFov, 3.2, dt)
    if (Math.abs(this.camera.fov - this.currentFov) > 0.01) {
      this.camera.fov = this.currentFov
      this.camera.updateProjectionMatrix()
    }
    this.applyCamera(this.chasePos, this.chaseLook)
  }

  // ---------------- 第一人称驾驶舱 ----------------

  private updateCockpit(car: CarModelApi, speedRatio: number, elapsed: number): void {
    // 更新世界矩阵后取座舱锚点的世界坐标，确保相机严格位于车内驾驶员位置
    car.root.updateMatrixWorld(true)
    this.tmpPos.setFromMatrixPosition(car.cockpitAnchor.matrixWorld)

    // 轻微路面振动：仅高速时出现且幅度极小（±5mm），避免画面抖动
    const vib = 0.005 * speedRatio
    this.tmpPos.y += Math.sin(elapsed * 34) * vib
    this.tmpPos.x += Math.sin(elapsed * 27 + 1.3) * vib * 0.6

    // Follow the root's damped road grade, independent of cabin roll and suspension pitch.
    this.tmpForward.set(0, 0, -1).transformDirection(car.root.matrixWorld)
    this.tmpLook.copy(this.tmpPos).addScaledVector(this.tmpForward, 10)
    this.tmpLook.y += -0.42 + Math.sin(elapsed * 34 + 0.6) * vib

    if (Math.abs(this.camera.fov - COCKPIT_FOV) > 0.01) {
      this.camera.fov = COCKPIT_FOV
      this.camera.updateProjectionMatrix()
    }
    this.applyCamera(this.tmpPos, this.tmpLook)
  }

  private applyCamera(pos: THREE.Vector3, look: THREE.Vector3): void {
    this.camera.position.copy(pos)
    this.camera.lookAt(look)
  }
}
