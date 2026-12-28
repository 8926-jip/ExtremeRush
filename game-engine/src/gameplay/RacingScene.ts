// 赛车场景（阶段 4）：通用赛道模型 + 赛车 + 灯光天空 + 摄像机 + 输入 + 关卡流程 + 玩法机制
//
// 关卡流程状态机（阶段 3 起，所有玩法共用）：
//   countdown（3-2-1-GO，车辆静止、输入无效）
//     → racing（计时、检查点分段、冲线 / 超时 / 跌落上限判定、障碍与车流碰撞、金币收集）
//     → finished | failed（冻结车辆与计时，由 GameApp 弹出结算界面）
//   restart() 从任意状态回到 countdown，同时清空计时、分段、检查点拱门颜色、跌落、金币与动态实体。
//
// 四种玩法差异全部来自 LevelConfig + levelSpecs.ts 的赛道定义（直道/弯道/坡度/缺口/移动平台/实体），
// 本类只负责统一的每帧推进与判定，不写任何「按关卡分支」的特殊逻辑。
import * as THREE from 'three'
import type { Sfx } from '../audio/Sfx'
import { CameraSystem, type CameraMode } from '../camera/CameraSystem'
import { createEnvironmentTexture, createSkyTexture, type SkyTheme } from '../core/ProceduralTextures'
import { formatTime, loadBest, saveBest } from '../core/Settings'
import type { InputManager } from '../input/InputManager'
import { getTrackSpec } from '../track/levelSpecs'
import { COAST_LIGHT } from '../track/CoastMaps'
import { Track } from '../track/Track'
import { findCourse } from '../maps/Catalog'
import { World } from '../maps/World'
import { drawAtlas } from '../maps/Atlas'
import { crossed, fell, mayFinish, recovery } from '../maps/Rules'
import type { LevelKind, TrackSpec } from '../track/TrackModel'
import { createCarModel, type CarModelApi } from '../vehicle/GTAdapter'
import { createGTContact } from '../vehicle/GTContact'
import { trafficClearance } from '../vehicle/GTDimensions'
import { SceneFx, type FxQuality } from '../fx/Effects'
import { DEFAULT_SPEC, VehiclePhysics, type VehicleSpec } from '../vehicle/VehiclePhysics'
import { rankForTime, type LevelConfig, type Rank } from './Levels'

export type RacePhase = 'countdown' | 'racing' | 'finished' | 'failed'
export type FailReason = 'timeout' | 'falls'

/** 倒计时时长（秒）：3 → 2 → 1 → GO */
const COUNTDOWN_SECONDS = 3

interface Theme {
  sky: SkyTheme
  fogColor: number
  fogNear: number
  fogFar: number
  hemiSky: number
  hemiGround: number
  hemiIntensity: number
  sunColor: number
  sunIntensity: number
  envIntensity: number
}

const THEMES: Record<LevelKind, Theme> = {
  coast: {
    sky: 'day',
    fogColor: 0xb6d5ec,
    fogNear: 65,
    fogFar: 820,
    hemiSky: 0xc7e3ff,
    hemiGround: 0x85765f,
    hemiIntensity: 0.72,
    sunColor: 0xffedd3,
    sunIntensity: 3.2,
    envIntensity: 0.9
  },
  stunt: {
    sky: 'day',
    fogColor: 0xa9d0f2,
    fogNear: 240,
    fogFar: 1600,
    hemiSky: 0xd4e8ff,
    hemiGround: 0x8fa6c0,
    hemiIntensity: 0.85,
    sunColor: 0xfff4dd,
    sunIntensity: 2.75,
    envIntensity: 0.8
  },
  obstacle: {
    sky: 'industrial',
    fogColor: 0x4b3a36,
    fogNear: 70,
    fogFar: 560,
    hemiSky: 0xffc9a0,
    hemiGround: 0x2a2024,
    hemiIntensity: 0.5,
    sunColor: 0xffc192,
    sunIntensity: 2.05,
    envIntensity: 0.55
  },
  highway: {
    sky: 'dusk',
    fogColor: 0xc98a63,
    fogNear: 200,
    fogFar: 1100,
    hemiSky: 0x9cc4ff,
    hemiGround: 0x4a3a30,
    hemiIntensity: 0.55,
    sunColor: 0xffd7ae,
    sunIntensity: 2.4,
    envIntensity: 0.65
  },
  physics: {
    sky: 'canyon',
    fogColor: 0xd6a77a,
    fogNear: 140,
    fogFar: 900,
    hemiSky: 0xd8e6ff,
    hemiGround: 0x6b4a34,
    hemiIntensity: 0.6,
    sunColor: 0xffe2b8,
    sunIntensity: 2.5,
    envIntensity: 0.6
  }
}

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
  /** 本局收集金币数 / 关卡金币总数（无金币关卡均为 0） */
  coins: number
  coinTotal: number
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
    /** 赛道弧长进度与横向偏移 */
    s: number
    d: number
    grade: number
    drifting: boolean
    /** 是否在倒车（速度 < 0） */
    reversing: boolean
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
  /** 金币收集进度 */
  coins: number
  coinTotal: number
  /** 模拟时钟（秒，驱动巨锤 / 挡板 / 平台 / 车流） */
  simTime: number
  /** 关卡玩法类型 */
  kind: LevelKind
  /** 赛道总长 / 终点弧长 */
  trackLength: number
  finishS: number
  /** 本局车辆极速（km/h，随车辆 / 升级变化） */
  maxSpeedKmh: number
  /** 阶段 6：特效统计（活跃粒子数 / 速度线段数 / 速度线透明度） */
  fx: { particles: number; lines: number; lineOpacity: number }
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
  /** 阶段 6：特效粒子密度档位（与画质设置一致） */
  fxQuality?: FxQuality
  /** 结算回调：冲线成功或判负时触发一次 */
  onFinish?: (result: RaceResult) => void
  /** 本局车辆参数（阶段 5：按车库所选车辆与升级计算；缺省为 DEFAULT_SPEC） */
  vehicleSpec?: VehicleSpec
  /** 车漆颜色（阶段 5：车库车辆外观区分） */
  carColor?: number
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

  private readonly track: Track | World
  private readonly world?: World
  private readonly spec: TrackSpec
  private readonly car: CarModelApi
  private readonly physics: VehiclePhysics
  private readonly camSystem: CameraSystem
  private readonly fx: SceneFx
  private readonly skyTexture: THREE.Texture | null
  private envRT: THREE.WebGLRenderTarget
  private readonly contact = createGTContact()
  private readonly sun: THREE.DirectionalLight

  private phase: RacePhase = 'countdown'
  private countdownRemaining = COUNTDOWN_SECONDS
  private countdownShown = COUNTDOWN_SECONDS
  private raceTimeSeconds = 0
  private simTime = 0
  private splits: number[] = []
  private rank: Rank | null = null
  private failReason: FailReason | null = null
  private bestTime: number | null = null

  private checkpointPassed = 0
  private falls = 0
  private resets = 0
  private coins = 0
  private hazardCooldown = 0
  private wallTouchPrev = false
  private prevGrounded = true
  private smokeAcc = 0
  private sparkAcc = 0
  /** 是否正顶住前车（车流阻挡的接触沿：仅用于首次接触提示 / 音效） */
  private trafficTouch = false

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

    // ---------- 赛道定义（按关卡 id 选择） ----------
    const course=findCourse(this.level.id)
    this.spec = course?.spec ?? getTrackSpec(this.level.id)
    // 调试参数 ?notraffic=1（仅用于自动化验证护栏等与车流无关的项目，正常游玩不传）
    if (params.get('notraffic') === '1' && this.spec.traffic) {
      this.spec = { ...this.spec, traffic: undefined }
    }
    const theme = THEMES[this.spec.kind] ?? THEMES.coast

    // ---------- 天空与雾 ----------
    this.skyTexture = course || this.spec.kind === 'coast' ? null : createSkyTexture(theme.sky)
    scene.background = this.skyTexture
    scene.fog = new THREE.Fog(theme.fogColor, theme.fogNear, theme.fogFar)

    scene.environmentIntensity = theme.envIntensity

    // ---------- 灯光 ----------
    const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity)
    scene.add(hemi)

    this.sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity)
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
    if (this.spec.kind === 'coast') {
      // 海景道路两侧的棕榈须在阴影范围内。
      this.sun.shadow.camera.far = 220
      this.sun.shadow.camera.left = -26
      this.sun.shadow.camera.right = 26
      this.sun.shadow.camera.top = 26
      this.sun.shadow.camera.bottom = -26
    }
    scene.add(this.sun)
    scene.add(this.sun.target)

    if(course)this.sun.shadow.camera.far=190
    const rim = new THREE.DirectionalLight(0x5c8dff, 0.75)
    rim.position.set(-30, 22, -28)
    scene.add(rim)

    // ---------- 赛道与交互实体 ----------
    const aniso=renderer.capabilities.getMaxAnisotropy()
    if(course)this.world=new World(course,aniso,options.fxQuality==='low')
    this.track = this.world ?? new Track(this.spec,aniso)
    scene.add(this.track.group)
    this.track.applySceneAtmosphere(scene)
    const bakedEnv = this.track.createSceneEnvironment(renderer)
    if (bakedEnv) {
      this.envRT = bakedEnv
    } else {
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envSource = createEnvironmentTexture()
      this.envRT = pmrem.fromEquirectangular(envSource)
      envSource.dispose()
      pmrem.dispose()
    }
    scene.environment = this.envRT.texture

    // ---------- 赛车与物理 ----------
    this.car = createCarModel(options.carColor ?? 0xff5a1f, options.vehicleSpec?.maxSpeed)
    this.car.setCockpitView(false)
    this.car.root.add(this.contact.mesh)
    scene.add(this.car.root)
    this.physics = new VehiclePhysics(options.vehicleSpec ?? DEFAULT_SPEC)
    this.bestTime = loadBest(this.level.id)

    // 自动化测试调试入口：?spawn=final 直接从最后一个检查点出发，便于快速验证冲线与结算
    const spawnFinal = params.get('spawn') === 'final'
    if (!course && spawnFinal && this.spec.checkpointsS.length > 0) {
      const cps = this.spec.checkpointsS
      this.checkpointPassed = cps.length - 1
      this.placeVehicleAt(cps[cps.length - 1])
      this.track.markCheckpointPassed(this.checkpointPassed - 1)
    } else {
      this.placeVehicleAt(this.spec.spawnS)
    }

    // ---------- 摄像机 ----------
    this.camSystem = new CameraSystem()
    this.camera = this.camSystem.camera
    this.camSystem.snapChase(this.physics.state)

    // ---------- 阶段 6：速度线 + 粒子特效（漂移烟雾 / 碰撞火花 / 金币闪光） ----------
    // 速度线挂在相机下，需要把相机加入场景图才会被渲染
    scene.add(this.camera)
    this.fx = new SceneFx(this.camera, options.fxQuality ?? 'high')
    for (const g of this.fx.groups) scene.add(g)

    // ---------- 输入动作 ----------
    this.unsubscribe.push(
      this.input.onEdge('camera', () => {
        const mode = this.camSystem.toggle(this.physics.state)
        this.car.setCockpitView(mode === 'cockpit')
        this.fx.setCockpit(mode === 'cockpit')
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
  resize(width: number, height: number, pixelHeight?: number): void {
    this.camSystem.resize(width, height)
    if (pixelHeight && pixelHeight > 0) this.fx.setPixelHeight(pixelHeight)
  }

  getCameraMode(): CameraMode {
    return this.camSystem.getMode()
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

  /** 重新开始本关：清空全部对局状态与动态实体并重新进入倒计时 */
  restart(): void {
    this.checkpointPassed = 0
    this.falls = 0
    this.resets = 0
    this.coins = 0
    this.hazardCooldown = 0
    this.splits = []
    this.rank = null
    this.failReason = null
    this.wallTouchPrev = false
    this.trafficTouch = false
    this.prevGrounded = true
    this.smokeAcc = 0
    this.sparkAcc = 0
    this.fx.reset()
    this.sfx?.setDrift(false)
    this.simTime = 0
    this.track.resetCheckpoints()
    this.track.entities.reset()
    this.track.updateDynamic(0, this.camera)
    this.placeVehicleAt(this.spec.spawnS)
    if (this.camSystem.getMode() === 'chase') {
      this.camSystem.snapChase(this.physics.state)
    }
    this.beginCountdown()
  }

  /** 车辆重置到最近通过的检查点（仅比赛中有效；无检查点时回到起点） */
  resetVehicle(message: string): void {
    // 倒计时 / 已结算阶段不允许重置（否则会破坏计时与结算状态）
    if (this.phase !== 'racing') return
    const cps = this.spec.checkpointsS
    const s = this.world ? recovery(this.world.course,this.checkpointPassed) :
      this.checkpointPassed > 0 ? cps[this.checkpointPassed - 1] : this.spec.spawnS
    this.placeVehicleAt(s)
    this.trafficTouch = false
    this.prevGrounded = true
    this.fx.reset()
    this.sfx?.setDrift(false)
    this.resets++
    // 追尾视角需要立即对齐到新位置，避免从远端缓慢飞回
    if (this.camSystem.getMode() === 'chase') this.camSystem.snapChase(this.physics.state)
    this.onEvent(message)
  }

  /** 调试 / 测试：把车辆瞬移到赛道坐标 (s, d) 并设置速度（仅 ?debug=1 时由 GameApp 暴露） */
  debugTeleport(s: number, d = 0, speedKmh = 0): void {
    const clampedS = Math.max(0, Math.min(this.spec.pieces.reduce((a, p) => a + p.length, 0), s))
    this.placeVehicleAt(clampedS, d)
    this.physics.state.speed = Math.max(0, Math.min(this.physics.spec.maxSpeed, speedKmh / 3.6))
    this.camSystem.snapChase(this.physics.state)
    this.fx.reset()
  }

  /** 调试 / 测试：按当前状态直接结算（用于快速验证结算面板） */
  debugForceFinish(): void {
    if (this.phase === 'racing') this.finishRace()
  }

  /** 调试 / 测试：查询赛道在弧长 s、横向偏移 d 处的位姿与可通行带（供自动化驾驶脚本做纯追踪） */
  debugProbe(s: number, d = 0): Record<string, unknown> {
    const clamped = Math.max(0, Math.min(this.track.model.totalLength, s))
    const p = this.track.model.pointAt(clamped, d)
    if(this.world){
      const model=this.world.model
      const r=model.section(clamped,model.lane,this.simTime)
      const point=model.pointAt(clamped,d,model.lane,this.simTime)
      return {s:clamped,...point,halfWidth:r.half,hasSurface:!r.gap,bandMin:-r.half,bandMax:r.half,
        lane:model.lane,main:model.guide(clamped,0),alternate:model.guide(clamped,1)}
    }
    const piece = this.track.model.pieceAt(clamped)
    const sp = this.track.model.sampleAt(clamped)
    const slide = piece.spec.slide
    return {
      s: clamped,
      x: p.x,
      y: p.y,
      z: p.z,
      heading: p.heading,
      grade: p.grade,
      halfWidth: piece.halfWidth,
      hasSurface: sp.hasSurface,
      bandMin: sp.bandMin,
      bandMax: sp.bandMax,
      slideAmp: slide ? slide.amp : 0,
      slideOmega: slide ? slide.omega : 0,
      slidePhase: slide ? slide.phase ?? 0 : 0
    }
  }

  /** 每帧更新（暂停时由 GameApp 跳过调用；结算后由 GameApp 跳过调用） */
  update(dt: number, elapsed: number): void {
    if (this.disposed) return
    const state = this.physics.state

    // ---------- 阶段 1：倒计时（车辆静止、输入无效；场景动态元素照常运转展示） ----------
    if (this.phase === 'countdown') {
      this.simTime += dt
      this.countdownRemaining -= dt
      if (this.countdownRemaining <= 0) {
        this.phase = 'racing'
        this.raceTimeSeconds = 0
        this.splits = []
        this.onCountdown(0)
        this.sfx?.countdown(0)
        this.sfx?.setMusic(true)
      } else {
        const shown = Math.ceil(this.countdownRemaining)
        if (shown !== this.countdownShown) {
          this.countdownShown = shown
          this.onCountdown(shown)
          this.sfx?.countdown(shown)
        }
      }
      this.track.updateDynamic(this.simTime, this.camera)
      this.contact.mesh.visible = state.grounded
      this.car.update(state, dt, false)
      this.fx.update(dt, { speedRatio: 0, drifting: false, racing: false })
      this.camSystem.update(dt, state, this.car, 0, elapsed)
      this.updateSun(state)
      return
    }

    // ---------- 阶段 2：已结算 / 已判负（兜底：不推进物理与动态实体） ----------
    if (this.phase !== 'racing') {
      this.car.update(state, dt, false)
      this.fx.update(dt, { speedRatio: 0, drifting: false, racing: false })
      this.camSystem.update(dt, state, this.car, 0, elapsed)
      this.updateSun(state)
      return
    }

    // ---------- 阶段 3：比赛中 ----------
    this.simTime += dt
    this.raceTimeSeconds += dt
    const hold = this.input.read()
    const prevS = state.s
    this.physics.step(dt, { throttle: hold.throttle, brake: hold.brake, steer: hold.steer }, this.track.model, this.simTime)

    // 车流阻挡（顶住前车 / 被前车顶住）：接触期间把车辆压在前车保险杠后，速度被限制为前车速度，不能穿过
    if(this.world){
      const hit=this.world.step(this.physics,prevS,this.simTime,dt,this.onEvent)
      if(hit){
        if(hit==='hammer')this.sfx?.hammer()
        else this.sfx?.impact(.7)
        this.fx.emitSparks(state.x,state.y+.44,state.z,14,[1,.62,.28])
      }
    }else this.resolveTraffic(prevS)

    // 撞墙音效 + 火花：墙接触上升沿触发一次撞击与火花，持续擦墙期间按频率迸发小火花
    if (state.wallContact) {
      const side = state.d >= 0 ? 1 : -1
      const rx = Math.cos(state.heading)
      const rz = -Math.sin(state.heading)
      const wx = state.x + rx * this.physics.spec.halfWidth * side
      const wz = state.z + rz * this.physics.spec.halfWidth * side
      if (!this.wallTouchPrev) {
        this.sfx?.hit()
        this.fx.emitSparks(wx, state.y + 0.42, wz, 16, [1, 0.76, 0.36])
      }
      this.sparkAcc += dt * 34
      while (this.sparkAcc >= 1) {
        this.sparkAcc -= 1
        this.fx.emitSparks(wx, state.y + 0.38, wz, 1, [1, 0.7, 0.3])
      }
    } else {
      this.sparkAcc = 0
    }
    this.wallTouchPrev = state.wallContact

    // 检查点推进 + 分段计时（需着地：跳跃中的检查点落地后才算通过，即「落地检查点」）
    const cps = this.spec.checkpointsS
    const nextCpS = this.checkpointPassed < cps.length ? cps[this.checkpointPassed] : null
    if (nextCpS !== null && (this.world ? crossed(prevS,state.s,nextCpS,state.grounded)
      : state.s >= nextCpS && state.grounded)) {
      this.checkpointPassed++
      this.splits.push(round2(this.raceTimeSeconds))
      this.track.markCheckpointPassed(this.checkpointPassed - 1)
      this.sfx?.checkpoint()
      this.onEvent(`检查点 ${this.checkpointPassed}/${cps.length} · ${formatTime(this.raceTimeSeconds)}`)
    }

    // 金币收集
    const got = this.track.entities.collectCoins(state.x, state.y + 0.9, state.z)
    if (got > 0) {
      this.coins += got
      this.sfx?.coin()
      for (const p of this.track.entities.drainPickups()) {
        this.fx.emitCoinBurst(p.x, p.y + 0.1, p.z)
      }
    }

    // 障碍 / 车流碰撞（统一冷却，避免同一瞬间被连续多次判定）
    this.hazardCooldown = Math.max(0, this.hazardCooldown - dt)
    if (this.hazardCooldown <= 0) this.applyHazards(dt)

    // 通关 / 失败判定（互斥，命中后本帧继续刷新外观后返回）
    if (state.s >= this.spec.finishS && state.grounded &&
        (!this.world || mayFinish(this.world.course,this.checkpointPassed))) {
      this.finishRace()
    } else if (this.world ? fell(this.world.model,state.s,state.y) : state.y < this.spec.fallY) {
      this.falls++
      if (this.falls >= this.level.maxFalls) {
        this.failRace('falls')
      } else {
        this.resetVehicle(`车辆坠落，已回到检查点（${this.falls}/${this.level.maxFalls}）`)
      }
    } else if (this.raceTimeSeconds >= this.getTimeLimit()) {
      this.failRace('timeout')
    }

    // 动态实体视觉与车辆外观、摄像机
    this.track.updateDynamic(this.simTime, this.camera)
    const holdThrottle = hold.throttle
    this.contact.mesh.visible = state.grounded
    this.car.update(state, dt, holdThrottle)
    const speedRatio = Math.min(1, Math.max(0, state.speed) / this.physics.spec.maxSpeed)
    const drifting = state.drifting && state.grounded

    // ---------- 阶段 6：漂移烟雾 / 胎噪、落地扬尘、速度线 ----------
    this.sfx?.setDrift(drifting, speedRatio)
    if (drifting && state.speed > 6) {
      this.smokeAcc += dt * 46
      while (this.smokeAcc >= 1) {
        this.smokeAcc -= 1
        const left = Math.random() < 0.5
        const w = this.wheelWorld(left ? -.893 : .893, 1.613)
        this.fx.emitSmoke(w.x, w.y + 0.1, w.z, 1)
      }
    } else {
      this.smokeAcc = 0
    }
    if (state.grounded && !this.prevGrounded) {
      // 落地扬尘（含跳台落地）
      this.fx.emitDust(state.x, state.y, state.z, 8)
    }
    this.prevGrounded = state.grounded
    this.fx.update(dt, { speedRatio, drifting, racing: true })

    this.camSystem.update(dt, state, this.car, speedRatio, elapsed)
    this.updateSun(state)
  }

  /** 每帧读取的轻量接口（避免为速度数字每帧创建快照对象） */
  getSpeedKmh(): number {
    // 速度表 / 引擎声只关心速度大小；倒车方向由 snapshot.vehicle.reversing 表示
    return Math.abs(this.physics.speedKmh)
  }

  getMaxSpeedKmh(): number {
    return this.physics.spec.maxSpeed * 3.6
  }

  getCoins(): number {
    return this.coins
  }

  getCoinTotal(): number {
    return this.track.entities.coinTotal
  }

  /** 赛道结构摘要（写进诊断数据，便于自动化测试核对关卡配置） */
  drawRoute(canvas:HTMLCanvasElement){
    if(this.world)drawAtlas(canvas,this.world.model,this.physics.state.s)
  }
  getRouteNote(){return this.world?.note(this.physics.state.s)}

  getTrackInfo(): Record<string, unknown> {
    return {
      kind: this.spec.kind,
      totalLength: Math.round(this.track.model.totalLength),
      spawnS: this.spec.spawnS,
      startLineS: this.spec.startLineS,
      finishS: this.spec.finishS,
      checkpointsS: this.spec.checkpointsS.slice(),
      fallY: this.spec.fallY,
      pieces: this.track.model.pieces.length,
      world:this.world?.stats()
    }
  }

  /** 动态实体快照（金币 / 巨锤 / 挡板 / 路障 / 车流位置），供诊断与测试使用 */
  getCarSnapshot(): Record<string, unknown> {
    return this.car.inspect()
  }

  getEntitySnapshot(): Record<string, unknown> {
    return this.track.entities.snapshot(this.simTime)
  }

  getSnapshot(): RacingSnapshot {
    const s = this.physics.state
    const cps = this.spec.checkpointsS
    const total = cps.length
    const nextS = this.checkpointPassed < total ? cps[this.checkpointPassed] : null
    const segmentStart = this.checkpointPassed === 0 ? this.spec.spawnS : cps[this.checkpointPassed - 1]
    const segmentEnd = nextS ?? this.spec.finishS
    const span = Math.max(1e-6, segmentEnd - segmentStart)
    const within = Math.max(0, Math.min(1, (s.s - segmentStart) / span))
    const progress = this.world
      ? Math.max(0, Math.min(1,(s.s-this.spec.spawnS)/(this.spec.finishS-this.spec.spawnS)))
      : Math.max(0, Math.min(1, (this.checkpointPassed + within) / (total + 1)))
    return {
      vehicle: {
        x: round2(s.x),
        y: round2(s.y),
        z: round2(s.z),
        heading: round(s.heading, 3),
        speedKmh: Math.round(Math.abs(this.physics.speedKmh)),
        steerAngle: round(s.steerAngle, 3),
        yawRate: round(s.yawRate, 3),
        grounded: s.grounded,
        wallContact: s.wallContact,
        braking: s.braking,
        s: round2(s.s),
        d: round2(s.d),
        grade: round(s.grade, 3),
        drifting: s.drifting,
        reversing: s.speed < -0.3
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
      maxFalls: this.level.maxFalls,
      coins: this.coins,
      coinTotal: this.track.entities.coinTotal,
      simTime: round2(this.simTime),
      kind: this.spec.kind,
      trackLength: Math.round(this.track.model.totalLength),
      finishS: this.spec.finishS,
      maxSpeedKmh: Math.round(this.physics.spec.maxSpeed * 3.6),
      fx: this.fx.getCounts()
    }
  }

  /** 阶段 6：HUD 速度氛围（速度比 0..1 与是否漂移），每帧轻量读取 */
  getSpeedRatio(): number {
    return Math.min(1, Math.max(0, Math.abs(this.physics.state.speed) / this.physics.spec.maxSpeed))
  }

  isDrifting(): boolean {
    return this.phase === 'racing' && this.physics.state.drifting && this.physics.state.grounded
  }

  /** 车体局部坐标 → 世界坐标（用于在车轮位置生成烟雾） */
  private wheelWorld(lx: number, lz: number): { x: number; y: number; z: number } {
    const s = this.physics.state
    const c = Math.cos(s.heading)
    const sn = Math.sin(s.heading)
    return { x: s.x + lx * c + lz * sn, y: s.y, z: s.z - lx * sn + lz * c }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const off of this.unsubscribe) off()
    this.unsubscribe.length = 0
    this.fx.dispose()
    this.scene.remove(this.camera)
    this.contact.dispose()
    this.car.dispose()
    this.track.dispose()
    this.skyTexture?.dispose()
    this.envRT.dispose()
    this.scene.background = null
    this.scene.environment = null
    this.scene.fog = null
    this.scene.remove(this.sun, this.sun.target)
    this.sun.shadow.map?.dispose()
    // 半球光与轮廓光由场景整体回收（GameApp 释放渲染器后场景一并丢弃）
  }

  // ---------------- 内部：流程 ----------------

  private placeVehicleAt(s: number, d = 0): void {
    this.world?.restore(s)
    const p = this.world ? this.world.model.pointAt(s, d, 0, this.simTime) : this.track.model.pointAt(s, d)
    this.physics.resetTo(p.x, p.z, p.heading, p.y, s, d, p.grade)
  }

  private beginCountdown(): void {
    this.sfx?.setMusic(false)
    this.sfx?.setDrift(false)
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
      reason: null,
      coins: this.coins,
      coinTotal: this.track.entities.coinTotal
    }
    this.sfx?.setMusic(false)
    this.sfx?.setDrift(false)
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
      reason,
      coins: this.coins,
      coinTotal: this.track.entities.coinTotal
    }
    this.sfx?.setMusic(false)
    this.sfx?.setDrift(false)
    this.sfx?.fail()
    this.onFinish(result)
  }

  // ---------------- 内部：车流阻挡 / 障碍碰撞 ----------------

  /**
   * 车流阻挡（阶段 5 起，取代原「横推 + ×0.55 闪退」）：
   * 车身与前车重叠时，按两车半长和及 5 cm 间距分隔，
   * 并把速度限制为不超过前车速度——顶着车前进不了，也不会被弹开；转向变道离开重叠后即可超越。
   */
  private resolveTraffic(prevS: number): void {
    const state = this.physics.state
    const entities = this.track.entities
    if (entities.trafficCount === 0) return
    const block = entities.trafficBlock(state, this.simTime)
    if (!block) {
      this.trafficTouch = false
      return
    }
    const GAP = trafficClearance.longitudinal + .05
    // 用本帧移动前的位置判断在前车后方还是前方：避免玩家从后面顶上来、本帧越过前车中心时被误判成「在前方」而瞬移到车头
    const behind = prevS <= block.s + 0.05
    const limitS = behind ? block.s - GAP : block.s + GAP
    if (behind ? state.s > limitS : state.s < limitS) {
      const p = this.track.model.pointAt(limitS, state.d)
      state.x = p.x
      state.z = p.z
      state.y = p.y
      state.s = limitS
      state.grade = p.grade
      state.grounded = true
      state.verticalVelocity = 0
    }
    if (behind) {
      // 顶住前车：前进速度不能超过前车（可倒车脱离）
      if (state.speed > block.speed) state.speed = block.speed
    } else if (state.speed < block.speed) {
      // 极少数被前车追尾的情况：被推着走
      state.speed = block.speed
    }
    if (!this.trafficTouch) {
      this.trafficTouch = true
      this.sfx?.impact(0.55)
      const rx = Math.cos(state.heading)
      const rz = -Math.sin(state.heading)
      const fx2 = -Math.sin(state.heading)
      const fz2 = -Math.cos(state.heading)
      this.fx.emitSparks(state.x + fx2 * 1.5, state.y + 0.5, state.z + fz2 * 1.5, 12, [1, 0.78, 0.4], -fx2, -fz2)
      void rx
      void rz
      this.onEvent('顶住前车！变道超车')
    }
  }

  private applyHazards(dt: number): void {
    const state = this.physics.state
    const entities = this.track.entities

    // 1) 旋转巨锤：扫中后被击飞（横向冲量把车甩出无护栏的路面边缘 → 坠落）
    if (entities.hammerCount > 0) {
      const hit = entities.hammerHit(state, this.simTime)
      if (hit) {
        const p = this.track.model.pointAt(state.s, 0)
        const fx = -Math.sin(p.heading)
        const fz = -Math.cos(p.heading)
        const rx = Math.cos(p.heading)
        const rz = -Math.sin(p.heading)
        const KNOCK = 24
        this.physics.applyKnock(
          (fx * hit.pushS + rx * hit.pushD) * KNOCK,
          (fz * hit.pushS + rz * hit.pushD) * KNOCK
        )
        state.speed *= 0.85
        this.sfx?.hammer()
        this.fx.emitSparks(state.x, state.y + 0.55, state.z, 30, [1, 0.68, 0.26], rx * Math.sign(hit.pushD || 1), rz * Math.sign(hit.pushD || 1))
        this.fx.emitDust(state.x, state.y, state.z, 7)
        this.onEvent('被旋转巨锤击飞！')
        this.hazardCooldown = 1.1
        return
      }
    }

    // 2) 移动挡板：撞上后被顶回并大幅减速
    if (entities.sliderCount > 0) {
      const hit = entities.sliderHit(state, this.simTime)
      if (hit) {
        const backS = Math.max(this.spec.spawnS, state.s - 2.0)
        this.fx.emitSparks(state.x, state.y + 0.5, state.z, 16, [1, 0.74, 0.32])
        this.repositionAt(backS, state.d, 0.35)
        this.sfx?.impact(0.85)
        this.onEvent('撞上移动挡板，被顶回！')
        this.hazardCooldown = 0.9
        return
      }
    }

    // 3) 路障桶：撞上掉速
    if (entities.barrelCount > 0) {
      const hit = entities.barrelHit(state)
      if (hit >= 0) {
        state.speed *= 0.55
        this.sfx?.impact(0.7)
        this.fx.emitSparks(state.x, state.y + 0.45, state.z, 14, [1, 0.6, 0.25])
        this.fx.emitDust(state.x, state.y, state.z, 5)
        this.onEvent('撞到路障桶，减速！')
        this.hazardCooldown = 0.6
        return
      }
    }
    void dt
  }

  /** 在赛道坐标处重新落位（保留当前朝向以外的物理量由 resetTo 清零，再按系数恢复速度） */
  private repositionAt(s: number, d: number, speedFactor: number): void {
    const state = this.physics.state
    const speed = state.speed * speedFactor
    const heading = state.heading
    const p = this.track.model.pointAt(s, d)
    this.physics.resetTo(p.x, p.z, heading, p.y, s, d, p.grade)
    this.physics.state.speed = speed
    if (this.camSystem.getMode() === 'chase') {
      // 位置突变时立即对齐追尾相机，避免相机从旧位置缓慢飞过来
      this.camSystem.snapChase(this.physics.state)
    }
  }

  /** 阴影光源跟随车辆，保证阴影贴图始终覆盖车辆附近；海景赛道使用前方偏左的低角度夕阳 */
  private updateSun(state: { x: number; y: number; z: number }): void {
    if (this.spec.kind === 'coast' || this.world) {
      this.sun.position.set(state.x, state.y, state.z).add(COAST_LIGHT)
    } else {
      this.sun.position.set(state.x + 22, state.y + 34, state.z + 16)
    }
    this.sun.target.position.set(state.x, state.y, state.z)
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
