// 游戏应用主类：负责 Three.js 渲染器生命周期、渲染循环、暂停、尺寸适配与资源释放。
// 具体玩法（赛道 / 赛车 / 摄像机 / 输入）由 RacingScene 承载，本类不包含玩法逻辑。
import * as THREE from 'three'
import { FpsMeter } from './Diagnostics'
import { RacingScene, type RacingSnapshot } from '../gameplay/RacingScene'
import { InputManager } from '../input/InputManager'
import { Hud } from '../ui/Hud'
import { TouchControls } from '../ui/TouchControls'

export interface AppSnapshot {
  fps: number
  worstFrameMs: number
  drawCalls: number
  triangles: number
  canvasWidth: number
  canvasHeight: number
  pixelRatio: number
  elapsedSeconds: number
}

export class GameApp {
  private renderer: THREE.WebGLRenderer | null = null
  private scene: THREE.Scene | null = null
  private racing: RacingScene | null = null
  private input: InputManager | null = null
  private touch: TouchControls | null = null

  private readonly fps = new FpsMeter()
  private readonly container: HTMLElement
  private readonly hud: Hud
  private readonly diagBase: Record<string, unknown>

  private rafId = 0
  private lastTime = 0
  private elapsed = 0
  private hudTimer = 0
  private paused = false
  private disposed = false
  private contextLost = false
  private unsubscribePause: (() => void) | null = null

  constructor(container: HTMLElement, hud: Hud, diagBase: Record<string, unknown>) {
    this.container = container
    this.hud = hud
    this.diagBase = diagBase
  }

  /** 启动渲染器并进入渲染循环；初始化失败时抛出异常，由调用方显示错误提示 */
  start(): void {
    if (this.renderer) {
      throw new Error('引擎已初始化，禁止重复初始化')
    }

    // WebGLRenderer 在 Three.js r188 中仅支持 WebGL 2；不支持时会在此抛错
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false
    })
    this.renderer.shadowMap.enabled = true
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
      onEvent: (message) => this.hud.showToast(message)
    })
    this.touch = new TouchControls(this.input)

    // 暂停由应用层统一管理：冻结物理更新、清空持续输入、显示暂停遮罩
    this.unsubscribePause = this.input.onEdge('pause', () => this.togglePause())
    this.hud.onResumeClick(() => this.setPaused(false))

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
    }
    this.hud.setPaused(paused)
    // 立即同步一次 HUD / 诊断数据，保证暂停瞬间的读数与画面一致（暂停期间循环不更新 UI）
    this.syncUiNow()
    this.lastTime = performance.now()
    // 若此前因切后台停掉了渲染循环，恢复时需要重新启动循环（否则继续游戏后画面静止）
    if (!paused && !document.hidden && !this.contextLost && this.rafId === 0) {
      this.rafId = requestAnimationFrame(this.loop)
    }
  }

  togglePause(): void {
    this.setPaused(!this.paused)
  }

  isPaused(): boolean {
    return this.paused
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
      elapsedSeconds: Math.round(this.elapsed * 10) / 10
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
    if (this.disposed) return
    this.rafId = requestAnimationFrame(this.loop)

    const rawDelta = (now - this.lastTime) / 1000
    this.lastTime = now
    if (this.contextLost) return
    if (this.paused) {
      // 暂停期间只渲染不动物理，保留最后一帧画面
      if (this.scene && this.racing && this.renderer) {
        this.renderer.render(this.scene, this.racing.camera)
      }
      return
    }

    // 限制单帧步长，避免切后台恢复后出现大跨度跳变
    const delta = Math.min(Math.max(rawDelta, 0), 0.1)
    this.elapsed += delta

    this.fps.update(delta)
    this.racing!.update(delta, this.elapsed)
    this.renderer!.render(this.scene!, this.racing!.camera)

    // 速度表逐帧刷新（内部只在整数变化时写 DOM）
    this.hud.updateSpeed(this.racing!.getSpeedKmh(), this.racing!.getMaxSpeedKmh())

    // 诊断 HUD 每 250ms 刷新一次，避免每帧操作 DOM
    this.hudTimer += delta
    if (this.hudTimer >= 0.25) {
      this.hudTimer = 0
      this.updateHud()
    }
  }

  /** 立即把速度与诊断数据刷新到 DOM（暂停 / 恢复时调用） */
  private syncUiNow(): void {
    if (!this.racing) return
    this.hud.updateSpeed(this.racing.getSpeedKmh(), this.racing.getMaxSpeedKmh())
    this.updateHud()
  }

  private updateHud(): void {
    if (!this.racing) return
    const snapshot = this.getSnapshot()
    const racing = this.racing.getSnapshot()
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
      finished: racing.finished,
      vehicleText: this.describeVehicle(racing)
    })
    this.hud.writeDiag({
      ...this.diagBase,
      runtime: snapshot,
      racing,
      input: this.input ? { held: this.input.snapshot(), paused: this.paused } : null
    })
  }

  private describeVehicle(r: RacingSnapshot): string {
    const v = r.vehicle
    const state = v.grounded ? '着地' : '空中'
    const wall = v.wallContact ? ' · 擦墙' : ''
    const brake = v.braking ? ' · 刹车' : ''
    return `${v.speedKmh} km/h · x=${v.x.toFixed(1)} z=${v.z.toFixed(1)} · ${state}${wall}${brake} · 跌落${r.falls} 重置${r.resets}`
  }

  // ---------------- 尺寸与事件 ----------------

  private resize(): void {
    if (!this.renderer || !this.racing) return
    const width = Math.max(1, this.container.clientWidth || window.innerWidth)
    const height = Math.max(1, this.container.clientHeight || window.innerHeight)
    // 移动端限制像素比上限为 2，避免高分辨率屏过度消耗 GPU 填充率
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)
    this.racing.resize(width, height)
  }

  private onResize = (): void => {
    this.resize()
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
