// 游戏应用主类：负责 Three.js 渲染器生命周期、渲染循环、暂停、关卡流程衔接、尺寸适配与资源释放。
// 具体玩法（赛道 / 赛车 / 输入 / 计分）由 RacingScene 承载，界面由 Hud 承载，本类只做编排。
import * as THREE from 'three'
import type { Sfx } from '../audio/Sfx'
import { RacingScene, type RaceResult, type RacingSnapshot } from '../gameplay/RacingScene'
import type { LevelConfig } from '../gameplay/Levels'
import { InputManager } from '../input/InputManager'
import { Hud } from '../ui/Hud'
import { TouchControls } from '../ui/TouchControls'
import { FpsMeter, FrameBudget } from './Diagnostics'
import { PostPipeline, type PostQuality } from '../fx/PostPipeline'
import type { HostBridge } from './PlatformBridge'
import { formatTime, QUALITY_PROFILES, renderRatio, type GameSettings } from './Settings'
import type { VehicleQuery } from '../vehicle/Vehicles'

export interface AppSnapshot {
  fps: number
  worstFrameMs: number
  drawCalls: number
  triangles: number
  canvasWidth: number
  canvasHeight: number
  pixelRatio: number
  elapsedSeconds: number
  shadows: boolean
  shadowMapSize: number
  frames: number
  post?: ReturnType<PostPipeline['inspect']>
}

export interface GameAppDeps {
  settings: GameSettings
  level: LevelConfig
  bridge: HostBridge
  sfx: Sfx
  /** 阶段 5：本局车辆（车库所选车辆 + 升级），缺省使用初始车 0 级 */
  vehicle?: VehicleQuery
}

export class GameApp {
  private renderer: THREE.WebGLRenderer | null = null
  private scene: THREE.Scene | null = null
  private racing: RacingScene | null = null
  private input: InputManager | null = null
  private touch: TouchControls | null = null
  private post: PostPipeline | null = null
  /** ?post=high|low|off 显式指定档位时锁定，不再自适应降级（自动化截图 / 排查用） */
  private postLocked = false
  /** Sustained frame pressure. Post-processing can only step down from the selected tier. */
  private readonly frameBudget = new FrameBudget()
  private frames = 0
  private ratioCap = 2

  private readonly fps = new FpsMeter()
  private readonly container: HTMLElement
  private readonly hud: Hud
  private readonly diagBase: Record<string, unknown>
  private readonly deps: GameAppDeps

  private rafId = 0
  private lastTime = 0
  private elapsed = 0
  private hudTimer = 0
  private paused = false
  private disposed = false
  private contextLost = false
  private unsubscribePause: (() => void) | null = null

  constructor(container: HTMLElement, hud: Hud, diagBase: Record<string, unknown>, deps: GameAppDeps) {
    this.container = container
    this.hud = hud
    this.diagBase = diagBase
    this.deps = deps
  }

  /** 启动渲染器并进入渲染循环；初始化失败时抛出异常，由调用方显示错误提示 */
  start(): void {
    if (this.renderer) {
      throw new Error('引擎已初始化，禁止重复初始化')
    }
    const quality = QUALITY_PROFILES[this.deps.settings.quality]
    this.ratioCap = quality.pixelRatioCap
    const params = new URLSearchParams(location.search)
    const postParam = params.get('post')
    this.postLocked = postParam === 'high' || postParam === 'low' || postParam === 'off'
    const postQuality: PostQuality = this.postLocked
      ? (postParam as PostQuality)
      : this.deps.settings.quality === 'high' ? 'high' : this.deps.settings.quality === 'medium' ? 'low' : 'off'

    // WebGLRenderer 在 Three.js r188 中仅支持 WebGL 2；不支持时会在此抛错
    this.renderer = new THREE.WebGLRenderer({
      // MSAA belongs on the scene target. A second multisampled canvas wastes memory.
      antialias: postQuality === 'off' && !/Android|iPhone|iPad/i.test(navigator.userAgent),
      powerPreference: 'high-performance',
      alpha: false
    })
    // 画质档位：低画质关闭实时阴影，保中低端机帧率
    this.renderer.shadowMap.enabled = quality.shadows && !(params.get('debug') === '1' && params.get('shadows') === '0')
    // Three.js r188 已移除 PCFSoftShadowMap，使用移动端更稳的 PCF 阴影过滤
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.02

    this.container.appendChild(this.renderer.domElement)
    this.hud.setStatic('renderer', this.shortRendererName(), 'ok')

    this.scene = new THREE.Scene()
    this.input = new InputManager()
    this.racing = new RacingScene(this.scene, this.renderer, {
      input: this.input,
      level: this.deps.level,
      shadowMapSize: quality.shadowMapSize,
      sfx: this.deps.sfx,
      vehicleSpec: this.deps.vehicle?.spec,
      carColor: this.deps.vehicle?.def.color,
      fxQuality: this.deps.settings.quality,
      onEvent: (message) => this.hud.showToast(message),
      onCountdown: (n) => this.hud.showCountdown(n),
      onFinish: (result) => this.handleFinish(result)
    })
    this.touch = new TouchControls(this.input)

    // ---------- ER-008f：后期处理链（HDR → Bloom → ACES → 暗角 / 色差 / 颗粒 / 径向速度模糊） ----------
    this.post = new PostPipeline(this.renderer, this.scene, this.racing.camera, {
      bloomStrength: this.racing.getRouteNote() ? .105 : this.deps.level.kind === 'coast' ? 0.16 : 0.38,
      bloomRadius: 0.6,
      bloomThreshold: 0.9,
      maxLuma: 2.0,
      vignette: 0.26,
      chromatic: 0.00038,
      grain: 0.007,
      msaaSamples: /Android|iPhone|iPad/i.test(navigator.userAgent) ? 2 : 4,
      quality: postQuality
    })
    // 后期链一帧会渲染多次（场景 + 若干全屏 Pass），自动重置会把 draw call 统计成最后一个 Pass 的 1 次
    this.renderer.info.autoReset = false

    // 暂停由应用层统一管理：冻结物理更新、清空持续输入、显示暂停遮罩
    this.unsubscribePause = this.input.onEdge('pause', () => this.togglePause())
    this.hud.onResumeClick(() => this.setPaused(false))
    this.hud.onRestartClick(() => this.restart())
    this.hud.onMenuClick(() => this.exitToMenu())
    this.hud.onRetryClick(() => this.restart())
    this.hud.onResultExitClick(() => this.exitToMenu())

    // 首次用户手势解锁 Web Audio（浏览器 / WebView 音频自动播放限制）
    window.addEventListener('pointerdown', this.onUserGesture, { capture: true, passive: true })
    window.addEventListener('keydown', this.onUserGesture, true)

    this.resize()
    window.addEventListener('resize', this.onResize)
    window.addEventListener('orientationchange', this.onResize)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    window.addEventListener('pagehide', this.onPageHide)
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost)
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored)

    this.lastTime = performance.now()
    this.rafId = requestAnimationFrame(this.loop)
  }

  /** 暂停 / 继续游戏（冻结物理与动画，但仍保持最后一帧画面） */
  setPaused(paused: boolean): void {
    if (this.disposed || this.paused === paused) return
    this.paused = paused
    // 暂停时清空全部持续输入，避免恢复后赛车「带着油门」冲出去
    if (paused) {
      this.input?.clearAll()
      this.touch?.resetVisual()
      this.deps.sfx.setEngine(0, false, false)
      this.deps.sfx.setDrift(false)
      this.deps.sfx.setPaused(true)
      this.hud.setPaused(true, this.describePauseInfo())
      const atlas=document.getElementById('route-atlas')
      if(atlas instanceof HTMLCanvasElement)this.racing?.drawRoute(atlas)
    } else {
      this.input?.clearAll()
      this.deps.sfx.setPaused(false)
      this.hud.setPaused(false)
    }
    // 立即同步一次 HUD / 诊断数据，保证暂停瞬间的读数与画面一致（暂停期间循环不更新 UI）
    this.syncUiNow()
    this.lastTime = performance.now()
    // 若此前因切后台停掉了渲染循环，恢复时需要重新启动循环（否则继续游戏后画面静止）
    if (!paused && !document.hidden && !this.contextLost && this.rafId === 0) {
      this.rafId = requestAnimationFrame(this.loop)
    }
  }

  togglePause(): void {
    // 已冲线 / 已判负时结算界面覆盖屏幕，ESC 不再叠加暂停菜单
    if (this.racing?.isFrozen()) return
    this.setPaused(!this.paused)
  }

  isPaused(): boolean {
    return this.paused
  }

  /** 重新开始本关（暂停菜单 / 结算界面共用）：清空计时、检查点、跌落并重新倒计时 */
  restart(): void {
    if (this.disposed || !this.racing) return
    if (this.paused) this.setPaused(false)
    this.hud.hideResult()
    this.input?.clearAll()
    this.touch?.resetVisual()
    this.racing.restart()
    this.syncUiNow()
    this.lastTime = performance.now()
    if (!document.hidden && !this.contextLost && !this.paused && this.rafId === 0) {
      this.rafId = requestAnimationFrame(this.loop)
    }
  }

  /** 调试 / 测试接口（仅 query 带 debug=1 时由 main.ts 暴露）：瞬移到赛道坐标并设置速度 */
  debugTeleport(s: number, d = 0, speedKmh = 0): void {
    this.racing?.debugTeleport(s, d, speedKmh)
    this.syncUiNow()
  }

  debugForceFinish(): void {
    this.racing?.debugForceFinish()
  }

  /** 调试 / 测试：查询赛道中心线位姿（供 ?debug=1 的自动化驾驶脚本使用） */
  debugProbe(s: number, d = 0): Record<string, unknown> | null {
    return this.racing ? this.racing.debugProbe(s, d) : null
  }

  /** 调试快照：合并渲染统计、比赛快照、赛道与实体状态（供 ?debug=1 的自动化脚本读取） */
  getDebugSnapshot(): Record<string, unknown> {
    return {
      display: this.getSnapshot(),
      model: this.racing?.getCarSnapshot() ?? null,
      resources: this.renderer ? { ...this.renderer.info.memory, programs: this.renderer.info.programs?.length } : null,
      racing: this.racing ? this.racing.getSnapshot() : null,
      track: this.racing ? this.racing.getTrackInfo() : null,
      entities: this.racing ? this.racing.getEntitySnapshot() : null,
      paused: this.paused
    }
  }

  /** 获取当前运行快照（用于诊断输出） */
  getSnapshot(): AppSnapshot {
    const renderer = this.renderer
    const info = renderer ? renderer.info.render : { calls: 0, triangles: 0 }
    return {
      fps: this.fps.fps,
      worstFrameMs: Math.round(this.fps.worstFrameMs * 10) / 10,
      drawCalls: info.calls,
      triangles: info.triangles,
      canvasWidth: renderer ? renderer.domElement.width : 0,
      canvasHeight: renderer ? renderer.domElement.height : 0,
      pixelRatio: renderer ? renderer.getPixelRatio() : 1,
      elapsedSeconds: Math.round(this.elapsed * 10) / 10,
      shadows: renderer ? renderer.shadowMap.enabled : false,
      shadowMapSize: renderer?.shadowMap.enabled ? QUALITY_PROFILES[this.deps.settings.quality].shadowMapSize : 0,
      frames: this.frames,
      post: this.post?.inspect()
    }
  }

  /** 彻底释放 GPU 资源、事件监听与动画循环（页面退出 / 销毁时调用） */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true

    cancelAnimationFrame(this.rafId)
    this.rafId = 0

    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('orientationchange', this.onResize)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    window.removeEventListener('pagehide', this.onPageHide)
    window.removeEventListener('pointerdown', this.onUserGesture, true)
    window.removeEventListener('keydown', this.onUserGesture, true)

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost)
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored)
    }

    this.unsubscribePause?.()
    this.unsubscribePause = null
    this.touch?.dispose()
    this.touch = null
    this.input?.dispose()
    this.input = null

    this.racing?.dispose()
    this.racing = null
    this.post?.dispose()
    this.post = null

    this.deps.sfx.dispose()

    if (this.renderer) {
      this.renderer.dispose()
      this.renderer.forceContextLoss()
      this.renderer.domElement.remove()
      this.renderer = null
    }

    this.scene = null
  }

  // ---------------- 渲染循环 ----------------

  private loop = (now: number): void => {
    this.rafId = 0
    if (this.disposed || this.contextLost || document.hidden) return

    const rawDelta = (now - this.lastTime) / 1000
    this.lastTime = now
    if (this.paused || this.racing?.isFrozen()) {
      // Present once on pause, resize or foreground return. No repeating draws behind overlays.
      this.renderFrame(0)
      return
    }

    // 限制单帧步长，避免切后台恢复后出现大跨度跳变
    const delta = Math.min(Math.max(rawDelta, 0), 0.1)
    this.elapsed += delta
    this.adaptQuality(delta)

    const racing = this.racing as RacingScene
    this.fps.update(Math.max(0, rawDelta))

    // 结算 / 判负后冻结车辆与计时（结算界面覆盖，场景保持最后一帧）
    racing.update(delta, this.elapsed)
    if (!racing.isFrozen()) {
      this.rafId = requestAnimationFrame(this.loop)
      const hold = this.input ? this.input.read() : { throttle: false }
      const ratio = racing.getSpeedKmh() / Math.max(1, racing.getMaxSpeedKmh())
      this.deps.sfx.setEngine(ratio, hold.throttle, true)
    }
    this.renderFrame(delta)

    // 速度表逐帧刷新（内部只在整数变化时写 DOM）；同时驱动速度氛围（暗角 / 漂移染色）
    this.hud.updateSpeed(racing.getSpeedKmh(), racing.getMaxSpeedKmh(), racing.getSpeedRatio(), racing.isDrifting())
    this.hud.updateCoins(racing.getCoins(), racing.getCoinTotal())
    if (racing.getPhase() === 'countdown') {
      this.hud.updateTimer(0)
    } else if (racing.getPhase() === 'racing') {
      this.hud.updateTimer(racing.getRaceTime())
    }

    // 诊断 HUD 每 250ms 刷新一次，避免每帧操作 DOM
    this.hudTimer += delta
    if (this.hudTimer >= 0.25 || racing.isFrozen()) {
      this.hudTimer = 0
      this.updateHud()
    }
  }

  /**
   * 渲染一帧：走后期链，或在最低档直接渲染（省掉全部全屏 Pass）。
   * 仅追尾视角在高速时使用径向模糊，保留驾驶舱内的数字与方向盘细节。
   */
  private renderFrame(dt: number): void {
    const renderer = this.renderer
    const scene = this.scene
    const racing = this.racing
    if (!renderer || !scene || !racing) return
    this.frames++
    renderer.info.reset()
    const post = this.post
    if (post && post.currentQuality !== 'off') {
      const ratio = racing.getCameraMode() === 'chase' ? racing.getSpeedRatio() : 0
      const boost = Math.max(0, (ratio - 0.62) / 0.38)
      post.setRadialBlur(boost * boost * 0.034)
      post.render(dt)
    } else {
      renderer.render(scene, racing.camera)
    }
  }

  /**
   * 运行时熔断：比赛是常驻高负载画面，中低端机开满后期会持续掉帧。
   * 每 2.5 秒测一次平均帧耗时，超过 24ms 降一档，避免阈值附近来回抖动。
   */
  private adaptQuality(dt: number): void {
    if (this.postLocked || !this.post) return
    if (this.post.currentQuality === 'off' && (this.renderer?.getPixelRatio() ?? 1) <= 1) return
    if (!this.frameBudget.observe(dt)) return
    if (this.post.currentQuality === 'high') this.post.setQuality('low')
    else if (this.post.currentQuality === 'low') this.post.setQuality('off')
    else {
      this.ratioCap = 1
      this.resize()
    }
  }

  /** 立即把速度、计时与诊断数据刷新到 DOM（暂停 / 恢复 / 结算时调用） */
  private syncUiNow(): void {
    if (!this.racing) return
    this.hud.updateSpeed(
      this.racing.getSpeedKmh(),
      this.racing.getMaxSpeedKmh(),
      this.racing.getSpeedRatio(),
      this.racing.isDrifting()
    )
    this.hud.updateCoins(this.racing.getCoins(), this.racing.getCoinTotal())
    if (this.racing.getPhase() === 'countdown') {
      this.hud.updateTimer(0)
    } else {
      this.hud.updateTimer(this.racing.getRaceTime())
    }
    this.updateHud()
  }

  private updateHud(): void {
    if (!this.racing) return
    const snapshot = this.getSnapshot()
    const racing = this.racing.getSnapshot()
    const note=this.racing.getRouteNote()
    if(note)this.hud.updateRoute(note)
    this.hud.updateRun({
      fps: snapshot.fps,
      worstFrameMs: snapshot.worstFrameMs,
      drawCalls: snapshot.drawCalls,
      triangles: snapshot.triangles,
      canvasWidth: snapshot.canvasWidth,
      canvasHeight: snapshot.canvasHeight,
      pixelRatio: snapshot.pixelRatio,
      speedKmh: racing.vehicle.speedKmh,
      maxSpeedKmh: this.racing.getMaxSpeedKmh(),
      cameraMode: racing.camera,
      checkpointPassed: racing.checkpointPassed,
      checkpointTotal: racing.checkpointTotal,
      progressPercent: racing.progressPercent,
      phase: racing.phase,
      vehicleText: this.describeVehicle(racing),
      fxText: `粒子 ${racing.fx.particles} · 速度线 ${Math.round(racing.fx.lineOpacity * 100)}% · 音景 ${this.deps.sfx.status().music ? '音乐开' : '音乐关'}`
    })
    this.hud.writeDiag({
      ...this.diagBase,
      runtime: snapshot,
      racing,
      race: {
        phase: racing.phase,
        levelId: this.deps.level.id,
        levelIndex: this.deps.level.index,
        levelName: this.deps.level.name,
        kind: this.deps.level.kind,
        timeLimit: racing.timeLimit,
        maxFalls: racing.maxFalls,
        coins: racing.coins,
        coinTotal: racing.coinTotal
      },
      vehicle: this.deps.vehicle
        ? {
            carId: this.deps.vehicle.carId,
            name: this.deps.vehicle.def.name,
            upgrades: this.deps.vehicle.upgrades.slice(),
            maxSpeedKmh: Math.round(this.deps.vehicle.spec.maxSpeed * 36) / 10,
            accel: Math.round(this.deps.vehicle.spec.accel * 100) / 100,
            grip: Math.round(this.deps.vehicle.spec.maxLatAccel * 100) / 100,
            brake: Math.round(this.deps.vehicle.spec.brakeDecel * 100) / 100
          }
        : null,
      track: this.racing.getTrackInfo(),
      entities: this.racing.getEntitySnapshot(),
      audio: this.deps.sfx.status(),
      input: this.input ? { held: this.input.snapshot(), paused: this.paused } : null
    })
  }

  private describeVehicle(r: RacingSnapshot): string {
    const v = r.vehicle
    const state = v.grounded ? '着地' : '空中'
    const wall = v.wallContact ? ' · 擦墙' : ''
    const brake = v.braking ? ' · 刹车' : ''
    const drift = v.drifting ? ' · 漂移' : ''
    const rev = v.reversing ? ' · 倒车' : ''
    return `${v.speedKmh} km/h · s=${v.s.toFixed(1)} d=${v.d.toFixed(1)} · ${state}${wall}${brake}${drift}${rev} · 跌落${r.falls} 重置${r.resets}`
  }

  private describePauseInfo(): string {
    if (!this.racing) return ''
    const snap = this.racing.getSnapshot()
    const progress =
      snap.phase === 'countdown'
        ? '发车倒计时'
        : `用时 ${formatTime(this.racing.getRaceTime())} · 检查点 ${snap.checkpointPassed}/${snap.checkpointTotal}`
    return `${this.deps.level.name} · ${progress}`
  }

  // ---------------- 关卡结算 / 退出 ----------------

  /** 冲线或判负时：弹出结算界面并把成绩回传宿主页面 */
  private handleFinish(result: RaceResult): void {
    this.input?.clearAll()
    this.touch?.resetVisual()
    this.deps.sfx.setEngine(0, false, false)
    this.deps.sfx.setDrift(false)
    this.deps.sfx.setMusic(false)
    const snap = this.racing ? this.racing.getSnapshot() : null
    this.hud.showResult({
      success: result.success,
      levelName: this.deps.level.name,
      timeText: formatTime(result.time),
      bestText: result.best !== null ? formatTime(result.best) : '--',
      rank: result.rank,
      newRecord: result.newRecord,
      checkpointPassed: snap ? snap.checkpointPassed : 0,
      checkpointTotal: snap ? snap.checkpointTotal : 0,
      splits: result.splits,
      falls: result.falls,
      reason: result.reason,
      coins: result.coins,
      coinTotal: result.coinTotal
    })
    // resultId：宿主据此去重（H5 与 App 通道异常重复投递时不会重复发金币）
    this.deps.bridge.post('result', {
      resultId: `${this.deps.level.id}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`,
      levelId: this.deps.level.id,
      levelIndex: this.deps.level.index,
      success: result.success,
      time: result.time,
      best: result.best,
      rank: result.rank,
      newRecord: result.newRecord,
      coins: result.coins,
      coinTotal: result.coinTotal,
      falls: result.falls,
      reason: result.reason
    })
    this.syncUiNow()
  }

  /** 返回主菜单：通知宿主页面退出游戏页；仅当确认没有任何宿主通道（桌面直接打开）时才重新开始本关 */
  private exitToMenu(): void {
    this.input?.clearAll()
    this.touch?.resetVisual()
    this.deps.sfx.setEngine(0, false, false)
    this.deps.sfx.setDrift(false)
    this.deps.sfx.setMusic(false)
    if (this.deps.bridge.exit()) return
    this.restart()
  }

  // ---------------- 尺寸与事件 ----------------

  private resize(): void {
    if (!this.renderer || !this.racing) return
    const width = Math.max(1, this.container.clientWidth || window.innerWidth)
    const height = Math.max(1, this.container.clientHeight || window.innerHeight)
    // 移动端按画质档位限制像素比上限，避免高分辨率屏过度消耗 GPU 填充率
    const pixelRatio = renderRatio(width, height, this.ratioCap)
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)
    this.post?.setSize(width, height, pixelRatio)
    // 粒子点尺寸按绘制缓冲实际像素高度换算（CSS 尺寸 × 像素比）
    this.racing.resize(width, height, this.renderer.domElement.height)
  }

  private onResize = (): void => {
    this.resize()
    if (!this.disposed && !document.hidden && !this.contextLost && !this.rafId) {
      this.rafId = requestAnimationFrame(this.loop)
    }
  }

  private onUserGesture = (): void => {
    this.deps.sfx.unlock()
  }

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      // 切后台：清空输入并停止渲染循环（页面不可见时渲染无意义且耗电）
      this.input?.clearAll()
      this.touch?.resetVisual()
      this.pauseLoop()
    } else {
      this.resumeLoop()
    }
  }

  private onPageHide = (): void => {
    this.dispose()
  }

  private pauseLoop(): void {
    if (this.disposed || this.contextLost) return
    this.deps.sfx.setEngine(0, false, false)
    cancelAnimationFrame(this.rafId)
    this.rafId = 0
  }

  private resumeLoop(): void {
    if (this.disposed || this.contextLost) return
    this.lastTime = performance.now()
    this.fps.reset()
    cancelAnimationFrame(this.rafId)
    this.rafId = requestAnimationFrame(this.loop)
  }

  private onContextLost = (event: Event): void => {
    // 阻止浏览器默认行为（默认会永久丢失上下文且不恢复）
    event.preventDefault()
    this.contextLost = true
    this.input?.clearAll()
    this.touch?.resetVisual()
    this.deps.sfx.setEngine(0, false, false)
    cancelAnimationFrame(this.rafId)
    this.rafId = 0
    console.error('[engine] WebGL 上下文丢失')
    this.hud.showRuntimeError('WebGL 上下文丢失（可能是系统回收了 GPU 资源），请退出后重新进入')
  }

  private onContextRestored = (): void => {
    this.contextLost = false
    console.warn('[engine] WebGL 上下文已恢复')
    this.hud.showRuntimeError('渲染上下文已恢复，但需要退出本页面后重新进入以重新初始化引擎')
  }

  private shortRendererName(): string {
    const raw = this.diagBase.glRenderer
    const text = typeof raw === 'string' && raw.length > 0 ? raw : 'WebGL 2 渲染器'
    return text.length > 46 ? text.slice(0, 46) + '…' : text
  }
}
