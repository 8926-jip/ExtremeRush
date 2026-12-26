// 游戏应用主类：负责 Three.js 渲染器生命周期、渲染循环、尺寸适配、资源释放。
// 阶段 1 只承载验证场景；阶段 2 起在此挂载赛车、赛道与摄像机系统。
import * as THREE from 'three'
import { FpsMeter } from './Diagnostics'
import { Hud } from '../ui/Hud'
import { createValidationScene, type SceneController } from '../debug/ValidationScene'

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
  private camera: THREE.PerspectiveCamera | null = null
  private controller: SceneController | null = null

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
    this.renderer.toneMappingExposure = 1.05

    this.container.appendChild(this.renderer.domElement)
    this.hud.set('renderer', this.shortRendererName(), 'ok')

    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 220)
    this.camera.position.set(0, 4.4, 9.2)
    this.camera.lookAt(0, 1.5, 0)

    this.controller = createValidationScene(this.scene, this.renderer)

    this.resize()
    window.addEventListener('resize', this.onResize)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    window.addEventListener('pagehide', this.onPageHide)
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost)
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored)

    this.lastTime = performance.now()
    this.rafId = requestAnimationFrame(this.loop)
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

  getRenderer(): THREE.WebGLRenderer {
    if (!this.renderer) throw new Error('渲染器尚未初始化')
    return this.renderer
  }

  /** 彻底释放 GPU 资源、事件监听与动画循环（页面退出 / 销毁时调用） */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true

    cancelAnimationFrame(this.rafId)
    this.rafId = 0

    window.removeEventListener('resize', this.onResize)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    window.removeEventListener('pagehide', this.onPageHide)

    if (this.renderer) {
      this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost)
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored)
    }

    this.controller?.dispose()
    this.controller = null

    if (this.renderer) {
      this.renderer.dispose()
      this.renderer.forceContextLoss()
      this.renderer.domElement.remove()
      this.renderer = null
    }

    this.scene = null
    this.camera = null
  }

  // ---------------- 渲染循环 ----------------

  private loop = (now: number): void => {
    if (this.disposed || this.paused) return
    this.rafId = requestAnimationFrame(this.loop)

    // 限制单帧步长，避免切后台恢复后出现大跨度跳变
    const delta = Math.min(Math.max((now - this.lastTime) / 1000, 0), 0.1)
    this.lastTime = now
    this.elapsed += delta

    this.fps.update(delta)
    this.controller?.update(delta, this.elapsed)
    this.renderer!.render(this.scene!, this.camera!)

    // HUD 每 250ms 刷新一次，避免每帧操作 DOM
    this.hudTimer += delta
    if (this.hudTimer >= 0.25) {
      this.hudTimer = 0
      this.updateHud()
    }
  }

  private updateHud(): void {
    const snapshot = this.getSnapshot()
    this.hud.set(
      'fps',
      `${snapshot.fps} FPS · ${snapshot.drawCalls} draw calls`,
      snapshot.fps >= 30 ? 'ok' : snapshot.fps > 0 ? 'warn' : undefined
    )
    this.hud.set(
      'size',
      `${snapshot.canvasWidth}×${snapshot.canvasHeight} · 像素比 ${snapshot.pixelRatio.toFixed(2)}`
    )
    this.hud.writeDiag({ ...this.diagBase, runtime: snapshot })
  }

  // ---------------- 尺寸与事件 ----------------

  private resize(): void {
    if (!this.renderer || !this.camera) return
    const width = Math.max(1, this.container.clientWidth || window.innerWidth)
    const height = Math.max(1, this.container.clientHeight || window.innerHeight)
    // 移动端限制像素比上限为 2，避免高分辨率屏过度消耗 GPU 填充率
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  private onResize = (): void => {
    this.resize()
  }

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.pauseLoop()
    } else {
      this.resumeLoop()
    }
  }

  private onPageHide = (): void => {
    this.dispose()
  }

  private pauseLoop(): void {
    if (this.paused || this.disposed) return
    this.paused = true
    cancelAnimationFrame(this.rafId)
    this.rafId = 0
  }

  private resumeLoop(): void {
    if (!this.paused || this.disposed || this.contextLost) return
    this.paused = false
    this.lastTime = performance.now()
    this.fps.reset()
    this.rafId = requestAnimationFrame(this.loop)
  }

  private onContextLost = (event: Event): void => {
    // 阻止浏览器默认行为（默认会永久丢失上下文且不恢复）
    event.preventDefault()
    this.contextLost = true
    this.pauseLoop()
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
