// 赛车场景（阶段 3）：赛道 + 赛车 + 灯光天空 + 摄像机 + 输入 + 关卡流程
//
// 关卡流程状态机：
//   countdown（3-2-1-GO，车辆静止、输入无效）
//     → racing（计时、检查点分段、冲线 / 超时 / 跌落上限判定）
//     → finished | failed（冻结车辆与计时，由 GameApp 弹出结算界面）
//   restart() 从任意状态回到 countdown，同时清空计时、分段、检查点拱门颜色与跌落计数。
//
// 统一控制链路：InputManager → VehiclePhysics → CarModel / CameraSystem → GameApp 渲染
import * as THREE from 'three'
import type { Sfx } from '../audio/Sfx'
import { CameraSystem, type CameraMode } from '../camera/CameraSystem'
import { createEnvironmentTexture, createSkyTexture } from '../core/ProceduralTextures'
import { formatTime, loadBest, saveBest } from '../core/Settings'
import type { InputManager } from '../input/InputManager'
import { TRACK, Track } from '../track/Track'
import { CarModel } from '../vehicle/CarModel'
import { DEFAULT_SPEC, VehiclePhysics } from '../vehicle/VehiclePhysics'
import { rankForTime, type LevelConfig, type Rank } from './Levels'

export type RacePhase = 'countdown' | 'racing' | 'finished' | 'failed'
export type FailReason = 'timeout' | 'falls'

/** 倒计时时长（秒）：3 → 2 → 1 → GO */
const COUNTDOWN_SECONDS = 3

export interface RaceResult {
  /** 是否挑战成功（冲线完成） */
  success: boolean
  /** 冲线用时；失败时为已用时间 */
  time: number
  /** 各检查点分段用时（秒，通过顺序） */
  splits: number[]
  /** 本局跌落次数 */
  falls: number
  /** 评级（仅成功时有） */
  rank: Rank | null
  /** 历史最佳（秒，含本局刷新后的记录；无记录时为 null） */
  best: number | null
  /** 本局是否刷新最佳记录 */
  newRecord: boolean
  /** 失败原因（仅失败时有） */
  reason: FailReason | null
}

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
  /** 兼容字段：等价于 phase === 'finished' */
  finished: boolean
  falls: number
  resets: number
  phase: RacePhase
  /** 倒计时剩余秒数（仅 countdown 阶段有意义，否则为 0） */
  countdown: number
  /** 比赛已用时间（秒） */
  raceTime: number
  splits: number[]
  rank: Rank | null
  failReason: FailReason | null
  bestTime: number | null
  timeLimit: number
  maxFalls: number
}

export interface RacingSceneOptions {
  input: InputManager
  level: LevelConfig
  /** 阴影贴图边长（由画质档位决定） */
  shadowMapSize: number
  sfx?: Sfx
  /** 事件回调：用于 HUD 提示（检查点通过、跌落重置、视角切换等） */
  onEvent?: (message: string) => void
  /** 倒计时回调：3/2/1 为准备，0 表示「GO!」进入比赛 */
  onCountdown?: (n: number) => void
  /** 结算回调：冲线成功或判负时触发一次 */
  onFinish?: (result: RaceResult) => void
}

export class RacingScene {
  readonly camera: THREE.PerspectiveCamera

  private readonly scene: THREE.Scene
  private readonly input: InputManager
  private readonly sfx: Sfx | undefined
  private readonly level: LevelConfig
  private readonly onEvent: (message: string) => void
  private readonly onCountdown: (n: number) => void
  private readonly onFinish: (result: RaceResult) => void

  private readonly track: Track
  private readonly car: CarModel
  private readonly physics: VehiclePhysics
  private readonly camSystem: CameraSystem
  private readonly skyTexture: THREE.Texture
  private readonly envRT: THREE.WebGLRenderTarget
  private readonly sun: THREE.DirectionalLight

  private phase: RacePhase = 'countdown'
  private countdownRemaining = COUNTDOWN_SECONDS
  private countdownShown = COUNTDOWN_SECONDS
  private raceTimeSeconds = 0
  private splits: number[] = []
  private rank: Rank | null = null
  private failReason: FailReason | null = null
  private bestTime: number | null = null

  private checkpointPassed = 0
  private falls = 0
  private resets = 0
  private wallTouchPrev = false

  /** 调试用时限覆盖（?timeLimit=秒），仅用于自动化验证超时判负 */
  private readonly timeLimitOverride: number | null
  private disposed = false
  private readonly unsubscribe: Array<() => void> = []

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, options: RacingSceneOptions) {
    this.scene = scene
    this.input = options.input
    this.level = options.level
    this.sfx = options.sfx
    this.onEvent = options.onEvent ?? (() => undefined)
    this.onCountdown = options.onCountdown ?? (() => undefined)
    this.onFinish = options.onFinish ?? (() => undefined)

    const params = new URLSearchParams(location.search)
    const tl = Number(params.get('timeLimit'))
    this.timeLimitOverride = params.has('timeLimit') && Number.isFinite(tl) && tl > 0 ? tl : null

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
    this.sun.shadow.mapSize.set(options.shadowMapSize, options.shadowMapSize)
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
    this.bestTime = loadBest(this.level.id)

    // 自动化测试调试入口：?spawn=final 直接从最后一个检查点出发，便于快速验证冲线与结算
    const spawnFinal = params.get('spawn') === 'final'
    if (spawnFinal) {
      // 出生在最后一个检查点（索引 length-1）；checkpointPassed 表示「已通过数量」，
      // 初始设为 length-1，第一帧 z <= 该检查点即自动判定通过最后一个检查点
      this.checkpointPassed = TRACK.checkpoints.length - 1
      this.physics.resetTo(0, TRACK.checkpoints[TRACK.checkpoints.length - 1], 0)
      this.track.markCheckpointPassed(this.checkpointPassed - 1)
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
        this.sfx?.ui()
        this.onEvent(mode === 'chase' ? '视角：第三人称追尾' : '视角：第一人称驾驶舱')
      }),
      this.input.onEdge('reset', () => {
        this.resetVehicle('已重置到检查点')
      })
    )

    // ---------- 进入倒计时（车辆静止等待发车） ----------
    this.beginCountdown()
  }

  // ---------------- 对外接口 ----------------

  /** 容器尺寸变化时更新相机投影 */
  resize(width: number, height: number): void {
    this.camSystem.resize(width, height)
  }

  getPhase(): RacePhase {
    return this.phase
  }

  /** 结算 / 判负后冻结车辆与计时，由 GameApp 跳过 update */
  isFrozen(): boolean {
    return this.phase === 'finished' || this.phase === 'failed'
  }

  /** 比赛已用时间（秒） */
  getRaceTime(): number {
    return this.raceTimeSeconds
  }

  getTimeLimit(): number {
    return this.timeLimitOverride ?? this.level.timeLimit
  }

  /** 重新开始本关：清空全部对局状态并重新进入倒计时 */
  restart(): void {
    this.checkpointPassed = 0
    this.falls = 0
    this.resets = 0
    this.splits = []
    this.rank = null
    this.failReason = null
    this.wallTouchPrev = false
    this.track.resetCheckpoints()
    this.physics.resetTo(0, 0, 0)
    if (this.camSystem.getMode() === 'chase') {
      this.camSystem.snapChase(this.physics.state)
    }
    this.beginCountdown()
  }

  /** 车辆重置到最近通过的检查点（仅比赛中有效；无检查点时回到起点） */
  resetVehicle(message: string): void {
    // 倒计时 / 已结算阶段不允许重置（否则会破坏计时与结算状态）
    if (this.phase !== 'racing') return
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

  /** 每帧更新（暂停时由 GameApp 跳过调用；结算后由 GameApp 跳过调用） */
  update(dt: number, elapsed: number): void {
    if (this.disposed) return
    const state = this.physics.state

    // ---------- 阶段 1：倒计时（车辆静止、输入无效） ----------
    if (this.phase === 'countdown') {
      this.countdownRemaining -= dt
      if (this.countdownRemaining <= 0) {
        this.phase = 'racing'
        this.raceTimeSeconds = 0
        this.splits = []
        this.onCountdown(0)
        this.sfx?.countdown(0)
      } else {
        const shown = Math.ceil(this.countdownRemaining)
        if (shown !== this.countdownShown) {
          this.countdownShown = shown
          this.onCountdown(shown)
          this.sfx?.countdown(shown)
        }
      }
      this.car.update(state, dt)
      this.camSystem.update(dt, state, this.car, 0, elapsed)
      this.updateSun(state)
      return
    }

    // ---------- 阶段 2：已结算 / 已判负（兜底：不推进物理） ----------
    if (this.phase !== 'racing') {
      this.car.update(state, dt)
      this.camSystem.update(dt, state, this.car, 0, elapsed)
      this.updateSun(state)
      return
    }

    // ---------- 阶段 3：比赛中 ----------
    this.raceTimeSeconds += dt
    const hold = this.input.read()
    this.physics.step(dt, { throttle: hold.throttle, brake: hold.brake, steer: hold.steer }, this.track)

    // 撞墙音效：墙接触上升沿触发一次
    if (state.wallContact && !this.wallTouchPrev) this.sfx?.hit()
    this.wallTouchPrev = state.wallContact

    // 检查点推进 + 分段计时
    const nextZ = this.track.nextCheckpointZ(this.checkpointPassed)
    if (nextZ !== null && state.z <= nextZ) {
      this.checkpointPassed++
      this.splits.push(round2(this.raceTimeSeconds))
      this.track.markCheckpointPassed(this.checkpointPassed - 1)
      this.sfx?.checkpoint()
      this.onEvent(
        `检查点 ${this.checkpointPassed}/${TRACK.checkpoints.length} · ${formatTime(this.raceTimeSeconds)}`
      )
    }

    // 通关 / 失败判定（互斥，命中后本帧继续刷新外观后返回）
    if (state.z <= TRACK.finishLineZ) {
      this.finishRace()
    } else if (this.physics.hasFallen) {
      this.falls++
      if (this.falls >= this.level.maxFalls) {
        this.failRace('falls')
      } else {
        this.resetVehicle(`车辆坠落，已回到检查点（${this.falls}/${this.level.maxFalls}）`)
      }
    } else if (this.raceTimeSeconds >= this.getTimeLimit()) {
      this.failRace('timeout')
    }

    // 车辆外观与摄像机
    this.car.update(state, dt)
    const speedRatio = Math.min(1, state.speed / this.physics.spec.maxSpeed)
    this.camSystem.update(dt, state, this.car, speedRatio, elapsed)
    this.updateSun(state)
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
        x: round2(s.x),
        y: round2(s.y),
        z: round2(s.z),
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
      finished: this.phase === 'finished',
      falls: this.falls,
      resets: this.resets,
      phase: this.phase,
      countdown: this.phase === 'countdown' ? Math.max(0, Math.ceil(this.countdownRemaining)) : 0,
      raceTime: round2(this.raceTimeSeconds),
      splits: this.splits.slice(),
      rank: this.rank,
      failReason: this.failReason,
      bestTime: this.bestTime,
      timeLimit: this.getTimeLimit(),
      maxFalls: this.level.maxFalls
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

  // ---------------- 内部：流程 ----------------

  private beginCountdown(): void {
    this.phase = 'countdown'
    this.countdownRemaining = COUNTDOWN_SECONDS
    this.countdownShown = COUNTDOWN_SECONDS
    this.raceTimeSeconds = 0
    this.rank = null
    this.failReason = null
    this.onCountdown(COUNTDOWN_SECONDS)
    this.sfx?.countdown(COUNTDOWN_SECONDS)
  }

  private finishRace(): void {
    this.phase = 'finished'
    const time = round2(this.raceTimeSeconds)
    const rank = rankForTime(this.level, time)
    const prevBest = this.bestTime
    const newRecord = prevBest === null || time < prevBest
    if (newRecord) {
      this.bestTime = time
      saveBest(this.level.id, time)
    }
    this.rank = rank
    const result: RaceResult = {
      success: true,
      time,
      splits: this.splits.slice(),
      falls: this.falls,
      rank,
      best: this.bestTime,
      newRecord,
      reason: null
    }
    this.sfx?.finish()
    this.onFinish(result)
  }

  private failRace(reason: FailReason): void {
    this.phase = 'failed'
    this.failReason = reason
    const result: RaceResult = {
      success: false,
      time: round2(this.raceTimeSeconds),
      splits: this.splits.slice(),
      falls: this.falls,
      rank: null,
      best: this.bestTime,
      newRecord: false,
      reason
    }
    this.sfx?.fail()
    this.onFinish(result)
  }

  /** 阴影光源跟随车辆，保证阴影贴图始终覆盖车辆附近 */
  private updateSun(state: { x: number; z: number }): void {
    this.sun.position.set(state.x + 22, 34, state.z + 16)
    this.sun.target.position.set(state.x, 0, state.z)
    this.sun.target.updateMatrixWorld()
  }
}

function round(v: number, digits: number): number {
  const p = Math.pow(10, digits)
  return Math.round(v * p) / p
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}
