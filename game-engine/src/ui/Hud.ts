// HUD 控制器：只负责把引擎与车辆状态写入页面 DOM 节点，不参与任何 3D 渲染逻辑。
// 页面元素全部在 public/index.html 中定义；元素缺失时静默跳过，避免真机样式差异导致引擎崩溃。
export type HudState = 'ok' | 'warn' | 'fail' | undefined
export type StaticHudKey = 'webgl' | 'renderer' | 'three' | 'env'
export type RunHudKey = 'fps' | 'size' | 'vehicle'

export interface RunHudData {
  fps: number
  worstFrameMs: number
  drawCalls: number
  triangles: number
  canvasWidth: number
  canvasHeight: number
  pixelRatio: number
  speedKmh: number
  maxSpeedKmh: number
  cameraMode: 'chase' | 'cockpit'
  checkpointPassed: number
  checkpointTotal: number
  progressPercent: number
  finished: boolean
  vehicleText: string
}

interface BootWindow extends Window {
  __ER_BOOT__?: { ready: boolean; failed: boolean }
  __erBootFail?: (message: string) => void
}

export class Hud {
  private readonly staticNodes = new Map<StaticHudKey, HTMLElement>()
  private readonly runNodes = new Map<RunHudKey, HTMLElement>()
  private readonly bootEl: HTMLElement | null
  private readonly diagEl: HTMLElement | null
  private readonly chipEl: HTMLElement | null
  private readonly chipFps: HTMLElement | null
  private readonly chipView: HTMLElement | null
  private readonly chipCp: HTMLElement | null
  private readonly diagPanel: HTMLElement | null
  private readonly speedValueEl: HTMLElement | null
  private readonly speedFillEl: HTMLElement | null
  private readonly progressFillEl: HTMLElement | null
  private readonly progressTextEl: HTMLElement | null
  private readonly toastEl: HTMLElement | null
  private readonly pauseEl: HTMLElement | null
  private readonly resumeBtn: HTMLElement | null

  private lastSpeedShown = -1
  private toastTimer = 0
  private diagExpanded = false

  constructor() {
    const byId = (id: string): HTMLElement | null => document.getElementById(id)
    for (const key of ['webgl', 'renderer', 'three', 'env'] as StaticHudKey[]) {
      const el = byId('hud-' + key)
      if (el) this.staticNodes.set(key, el)
    }
    for (const key of ['fps', 'size', 'vehicle'] as RunHudKey[]) {
      const el = byId('hud-' + key)
      if (el) this.runNodes.set(key, el)
    }
    this.bootEl = byId('boot-status')
    this.diagEl = byId('diag-json')
    this.chipEl = byId('hud-chip')
    this.chipFps = byId('chip-fps')
    this.chipView = byId('chip-view')
    this.chipCp = byId('chip-cp')
    this.diagPanel = byId('diag-panel')
    this.speedValueEl = byId('speed-value')
    this.speedFillEl = byId('speed-fill')
    this.progressFillEl = byId('progress-fill')
    this.progressTextEl = byId('progress-text')
    this.toastEl = byId('toast')
    this.pauseEl = byId('pause-overlay')
    this.resumeBtn = byId('btn-resume')

    // 点击左上角状态胶囊：展开/收起诊断面板（仅此元素拦截触摸，其余 HUD 不拦截）
    this.chipEl?.addEventListener('click', (e) => {
      e.preventDefault()
      this.setDiagExpanded(!this.diagExpanded)
    })
  }

  /** 写入静态诊断字段（WebGL / 渲染器 / Three.js 版本 / 环境） */
  setStatic(key: StaticHudKey, text: string, state?: HudState): void {
    const el = this.staticNodes.get(key)
    if (!el) return
    el.textContent = text
    el.className = 'v' + (state ? ' ' + state : '')
  }

  /** 刷新运行期 HUD（由 GameApp 以约 4Hz 调用，避免频繁操作 DOM） */
  updateRun(data: RunHudData): void {
    if (this.chipFps) {
      this.chipFps.textContent = (data.fps > 0 ? data.fps : '--') + ' FPS'
      this.chipFps.className = data.fps >= 30 ? 'ok' : data.fps > 0 ? 'warn' : ''
    }
    if (this.chipView) this.chipView.textContent = data.cameraMode === 'chase' ? '追尾' : '驾驶舱'
    if (this.chipCp) {
      this.chipCp.textContent = data.finished
        ? '已冲线'
        : `检查点 ${data.checkpointPassed}/${data.checkpointTotal}`
    }

    const fpsEl = this.runNodes.get('fps')
    if (fpsEl) {
      fpsEl.textContent = `${data.fps} FPS · 最慢帧 ${data.worstFrameMs}ms · ${data.drawCalls} draw calls · ${data.triangles} 三角形`
      fpsEl.className = 'v' + (data.fps >= 30 ? ' ok' : data.fps > 0 ? ' warn' : '')
    }
    const sizeEl = this.runNodes.get('size')
    if (sizeEl) {
      sizeEl.textContent = `${data.canvasWidth}×${data.canvasHeight} · 像素比 ${data.pixelRatio.toFixed(2)}`
    }
    const vehEl = this.runNodes.get('vehicle')
    if (vehEl) vehEl.textContent = data.vehicleText

    if (this.progressFillEl) this.progressFillEl.style.width = data.progressPercent + '%'
    if (this.progressTextEl) this.progressTextEl.textContent = Math.round(data.progressPercent) + '%'
  }

  /** 实时速度表：仅当整数 km/h 变化时才写 DOM，避免每帧无谓重排 */
  updateSpeed(speedKmh: number, maxSpeedKmh: number): void {
    const shown = Math.round(speedKmh)
    if (shown !== this.lastSpeedShown) {
      this.lastSpeedShown = shown
      if (this.speedValueEl) this.speedValueEl.textContent = String(shown)
    }
    if (this.speedFillEl) {
      const ratio = Math.max(0, Math.min(1, speedKmh / Math.max(1, maxSpeedKmh)))
      this.speedFillEl.style.width = (ratio * 100).toFixed(1) + '%'
    }
  }

  /** 顶部临时提示（检查点、视角切换、重置等） */
  showToast(message: string): void {
    if (!this.toastEl) return
    this.toastEl.textContent = message
    this.toastEl.classList.add('show')
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => {
      this.toastEl?.classList.remove('show')
    }, 1600)
  }

  /** 暂停遮罩显示/隐藏 */
  setPaused(paused: boolean): void {
    if (!this.pauseEl) return
    this.pauseEl.classList.toggle('hidden', !paused)
    if (!paused) this.lastSpeedShown = -1
  }

  /** 注册「继续游戏」按钮回调 */
  onResumeClick(handler: () => void): void {
    this.resumeBtn?.addEventListener('click', (e) => {
      e.preventDefault()
      handler()
    })
  }

  setDiagExpanded(expanded: boolean): void {
    this.diagExpanded = expanded
    this.diagPanel?.classList.toggle('hidden', !expanded)
  }

  /** 引擎初始化完成：隐藏启动面板并通知兜底脚本 */
  markReady(): void {
    const win = window as BootWindow
    if (win.__ER_BOOT__) win.__ER_BOOT__.ready = true
    this.bootEl?.classList.add('hidden')
  }

  /** 显示失败面板（调用页面兜底脚本，保证与启动失败提示样式一致） */
  showBootError(message: string): void {
    const win = window as BootWindow
    if (win.__erBootFail) {
      win.__erBootFail(message)
    } else if (this.bootEl) {
      this.bootEl.classList.add('error')
      this.bootEl.textContent = message
    }
  }

  /** 运行时异常面板（引擎已启动后发生，如 WebGL 上下文丢失） */
  showRuntimeError(message: string): void {
    if (!this.bootEl) return
    this.bootEl.classList.remove('hidden')
    this.bootEl.classList.add('error')
    this.bootEl.innerHTML = '<strong>运行时异常</strong><span class="boot-detail"></span>'
    const detail = this.bootEl.querySelector('.boot-detail')
    if (detail) detail.textContent = message
  }

  /** 把诊断数据写入隐藏节点，便于自动化测试与真机问题排查读取 */
  writeDiag(data: unknown): void {
    if (!this.diagEl) return
    try {
      this.diagEl.textContent = JSON.stringify(data)
    } catch (err) {
      console.warn('[hud] 诊断数据序列化失败', err)
    }
  }
}
