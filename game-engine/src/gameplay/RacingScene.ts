// 基础赛车场景（阶段 2）：赛道 + 赛车 + 灯光天空 + 摄像机 + 输入 + 检查点/跌落/重置
// 统一控制链路：InputManager → VehiclePhysics → CarModel / CameraSystem → GameApp 渲染
import * as THREE from 'three'
import { CameraSystem, type CameraMode } from '../camera/CameraSystem'
import { createEnvironmentTexture, createSkyTexture } from '../core/ProceduralTextures'
import type { InputManager } from '../input/InputManager'
import { TRACK, Track } from '../track/Track'
import { CarModel } from '../vehicle/CarModel'
import { DEFAULT_SPEC, VehiclePhysics } from '../vehicle/VehiclePhysics'

export interface RacingSnapshot {
  vehicle: {
    x: number
    y: number
    z: number
    heading: number
    speedKmh: number
    steerAngle: number
    yawRate: number
    grounded: boolean
    wallContact: boolean
    braking: boolean
  }
  camera: CameraMode
  checkpointPassed: number
  checkpointTotal: number
  progressPercent: number
  finished: boolean
  falls: number
  resets: number
}

export interface RacingSceneOptions {
  input: InputManager
  /** 事件回调：用于 HUD 提示（检查点通过、跌落重置、视角切换等） */
  onEvent?: (message: string) => void
}

export class RacingScene {
  readonly camera: THREE.PerspectiveCamera

  private readonly scene: THREE.Scene
  private readonly input: InputManager
  private readonly onEvent: (message: string) => void

  private readonly track: Track
  private readonly car: CarModel
  private readonly physics: VehiclePhysics
  private readonly camSystem: CameraSystem
  private readonly skyTexture: THREE.Texture
  private readonly envRT: THREE.WebGLRenderTarget
  private readonly sun: THREE.DirectionalLight

  private checkpointPassed = 0
  private finished = false
  private falls = 0
  private resets = 0
  private disposed = false
  private readonly unsubscribe: Array<() => void> = []

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, options: RacingSceneOptions) {
    this.scene = scene
    this.input = options.input
    this.onEvent = options.onEvent ?? (() => undefined)

    // ---------- 天空与雾 ----------
    this.skyTexture = createSkyTexture()
    scene.background = this.skyTexture
    scene.fog = new THREE.Fog(0xc98a63, 150, 880)

    // ---------- 环境反射（PMREM 预滤波，一次性生成；为金属与清漆提供环境反光） ----------
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envSource = createEnvironmentTexture()
    this.envRT = pmrem.fromEquirectangular(envSource)
    envSource.dispose()
    pmrem.dispose()
    scene.environment = this.envRT.texture
    scene.environmentIntensity = 0.65

    // ---------- 灯光 ----------
    const hemi = new THREE.HemisphereLight(0x9cc4ff, 0x4a3a30, 0.55)
    scene.add(hemi)

    this.sun = new THREE.DirectionalLight(0xffd7ae, 2.4)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1024, 1024)
    this.sun.shadow.camera.near = 1
    this.sun.shadow.camera.far = 130
    this.sun.shadow.camera.left = -24
    this.sun.shadow.camera.right = 24
    this.sun.shadow.camera.top = 24
    this.sun.shadow.camera.bottom = -24
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 0.02
    scene.add(this.sun)
    scene.add(this.sun.target)

    const rim = new THREE.DirectionalLight(0x5c8dff, 0.75)
    rim.position.set(-30, 22, -28)
    scene.add(rim)

    // ---------- 赛道 ----------
    this.track = new Track(renderer.capabilities.getMaxAnisotropy())
    scene.add(this.track.group)

    // ---------- 赛车与物理 ----------
    this.car = new CarModel()
    scene.add(this.car.root)
    this.physics = new VehiclePhysics(DEFAULT_SPEC)
    // 自动化测试调试入口：?spawn=final 直接从最后一个检查点出发，便于快速验证终点与跌落逻辑
    const spawnFinal = new URLSearchParams(location.search).get('spawn') === 'final'
    if (spawnFinal) {
      // 出生在最后一个检查点（索引 length-1）；checkpointPassed 表示「已通过数量」，
      // 初始设为 length-1，第一帧 z <= 该检查点即自动判定通过最后一个检查点
      this.checkpointPassed = TRACK.checkpoints.length - 1
      this.physics.resetTo(0, TRACK.checkpoints[TRACK.checkpoints.length - 1], 0)
    } else {
      this.physics.resetTo(0, 0, 0)
    }

    // ---------- 摄像机 ----------
    this.camSystem = new CameraSystem()
    this.camera = this.camSystem.camera
    this.camSystem.snapChase(this.physics.state)

    // ---------- 输入动作 ----------
    this.unsubscribe.push(
      this.input.onEdge('camera', () => {
        const mode = this.camSystem.toggle(this.physics.state)
        this.car.setCockpitView(mode === 'cockpit')
        this.onEvent(mode === 'chase' ? '视角：第三人称追尾' : '视角：第一人称驾驶舱')
      }),
      this.input.onEdge('reset', () => {
        this.resetVehicle('已重置到检查点')
      })
    )
  }

  /** 容器尺寸变化时更新相机投影 */
  resize(width: number, height: number): void {
    this.camSystem.resize(width, height)
  }

  /** 车辆重置到最近通过的检查点（无检查点时回到起点） */
  resetVehicle(message: string): void {
    const state = this.physics.state
    const prevMode = this.camSystem.getMode()
    let z = 0
    if (this.checkpointPassed > 0) {
      z = TRACK.checkpoints[this.checkpointPassed - 1]
    }
    this.physics.resetTo(0, z, 0)
    this.resets++
    // 追尾视角需要立即对齐到新位置，避免从远端缓慢飞回
    if (prevMode === 'chase') this.camSystem.snapChase(state)
    this.onEvent(message)
  }

  /** 每帧更新（暂停时由 GameApp 跳过调用） */
  update(dt: number, elapsed: number): void {
    if (this.disposed) return
    const state = this.physics.state

    // 1) 输入 → 物理推进
    const hold = this.input.read()
    this.physics.step(dt, { throttle: hold.throttle, brake: hold.brake, steer: hold.steer }, this.track)

    // 2) 检查点推进
    const nextZ = this.track.nextCheckpointZ(this.checkpointPassed)
    if (nextZ !== null && state.z <= nextZ) {
      this.checkpointPassed++
      this.track.markCheckpointPassed(this.checkpointPassed - 1)
      this.onEvent(`检查点 ${this.checkpointPassed}/${TRACK.checkpoints.length}`)
    }

    // 3) 终点线（阶段 2 只记录并提示，正式通关判定在阶段 3 实现）
    if (!this.finished && state.z <= TRACK.finishLineZ) {
      this.finished = true
      this.onEvent('冲过终点线！')
    }

    // 4) 跌落检测：坠出桥面后低于判定线 → 重置到最近的检查点
    if (this.physics.hasFallen) {
      this.falls++
      this.resetVehicle('车辆坠落，已回到检查点')
    }

    // 5) 车辆外观与摄像机
    this.car.update(state, dt)
    const speedRatio = Math.min(1, state.speed / this.physics.spec.maxSpeed)
    this.camSystem.update(dt, state, this.car, speedRatio, elapsed)

    // 6) 阴影光源跟随车辆，保证 1024 阴影贴图始终覆盖车辆附近
    this.sun.position.set(state.x + 22, 34, state.z + 16)
    this.sun.target.position.set(state.x, 0, state.z)
    this.sun.target.updateMatrixWorld()
  }

  /** 每帧读取的轻量接口（避免为速度数字每帧创建快照对象） */
  getSpeedKmh(): number {
    return this.physics.speedKmh
  }

  getMaxSpeedKmh(): number {
    return this.physics.spec.maxSpeed * 3.6
  }

  getSnapshot(): RacingSnapshot {
    const s = this.physics.state
    const total = TRACK.checkpoints.length
    const nextZ = this.track.nextCheckpointZ(this.checkpointPassed)
    // 进度：以起点为 0%、终点线为 100%，按需要通过检查点位置线性推进
    const segmentStart = this.checkpointPassed === 0 ? TRACK.startLineZ : TRACK.checkpoints[this.checkpointPassed - 1]
    const segmentEnd = nextZ ?? TRACK.finishLineZ
    const span = segmentStart - segmentEnd
    const within = span > 0 ? (segmentStart - s.z) / span : 1
    const progress = Math.max(0, Math.min(1, (this.checkpointPassed + within) / (total + 1)))
    return {
      vehicle: {
        x: round(s.x, 2),
        y: round(s.y, 2),
        z: round(s.z, 2),
        heading: round(s.heading, 3),
        speedKmh: Math.round(this.physics.speedKmh),
        steerAngle: round(s.steerAngle, 3),
        yawRate: round(s.yawRate, 3),
        grounded: s.grounded,
        wallContact: s.wallContact,
        braking: s.braking
      },
      camera: this.camSystem.getMode(),
      checkpointPassed: this.checkpointPassed,
      checkpointTotal: total,
      progressPercent: Math.round(progress * 1000) / 10,
      finished: this.finished,
      falls: this.falls,
      resets: this.resets
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const off of this.unsubscribe) off()
    this.unsubscribe.length = 0
    this.car.dispose()
    this.track.dispose()
    this.skyTexture.dispose()
    this.envRT.dispose()
    this.scene.background = null
    this.scene.environment = null
    this.scene.fog = null
    this.scene.remove(this.sun, this.sun.target)
    this.sun.shadow.map?.dispose()
    // 半球光与轮廓光由场景整体回收（GameApp 释放渲染器后场景一并丢弃）
  }
}

function round(v: number, digits: number): number {
  const p = Math.pow(10, digits)
  return Math.round(v * p) / p
}
