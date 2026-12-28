// HUD 控制器：只负责把引擎与车辆状态写入页面 DOM 节点，不参与任何 3D 渲染逻辑。
// 页面元素全部在 public/index.html 中定义；元素缺失时静默跳过，避免真机样式差异导致引擎崩溃。
// 阶段 3 新增：比赛计时器、倒计时提示、暂停菜单（继续 / 重新开始 / 返回主菜单）、结算面板。
import { formatTime } from '../core/Settings'
import type { RacePhase } from '../gameplay/RacingScene'

export type HudState = 'ok' | 'warn' | 'fail' | undefined
export type StaticHudKey = 'webgl' | 'renderer' | 'three' | 'env' | 'settings' | 'car' | 'carModel' | 'host'
export type RunHudKey = 'fps' | 'size' | 'vehicle' | 'fx'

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
  phase: RacePhase
  vehicleText: string
  /** 阶段 6：特效与音景摘要（诊断面板「特效」行） */
  fxText: string
}

/** 结算界面展示数据（由 GameApp 在 onFinish 时组装） */
export interface ResultView {
  success: boolean
  levelName: string
  timeText: string
  bestText: string
  rank: string | null
  newRecord: boolean
  checkpointPassed: number
  checkpointTotal: number
  splits: number[]
  falls: number
  reason: 'timeout' | 'falls' | null
  /** 金币收集（无金币关卡 coinTotal = 0，结算面板隐藏该行） */
  coins: number
  coinTotal: number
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
  private readonly timerEl: HTMLElement | null
  private readonly coinHudEl: HTMLElement | null
  private readonly coinValueEl: HTMLElement | null
  private readonly countdownEl: HTMLElement | null
  private readonly toastEl: HTMLElement | null
  private readonly pauseEl: HTMLElement | null
  private readonly pauseInfoEl: HTMLElement | null
  private readonly resultEl: HTMLElement | null
  private readonly vignetteEl: HTMLElement | null
  private readonly speedoEl: HTMLElement | null

  private lastSpeedShown = -1
  private lastVignette = -1
  private lastDriftVisual = false
  private lastCoinCollected = -1
  private coinBumpTimer = 0
  private lastTimerBucket = -1
  private lastCoinText = ''
  private toastTimer = 0
  private countdownTimer = 0
  private diagExpanded = false

  constructor() {
    const byId = (id: string): HTMLElement | null => document.getElementById(id)
    for (const key of ['webgl', 'renderer', 'three', 'env', 'settings', 'car', 'carModel', 'host'] as StaticHudKey[]) {
      const el = byId('hud-' + key)
      if (el) this.staticNodes.set(key, el)
    }
    for (const key of ['fps', 'size', 'vehicle', 'fx'] as RunHudKey[]) {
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
    this.timerEl = byId('timer-value')
    this.coinHudEl = byId('coin-hud')
    this.coinValueEl = byId('coin-value')
    this.countdownEl = byId('countdown')
    this.toastEl = byId('toast')
    this.pauseEl = byId('pause-overlay')
    this.pauseInfoEl = byId('pause-info')
    this.resultEl = byId('result-overlay')
    this.vignetteEl = byId('fx-vignette')
    this.speedoEl = byId('speedo')

    // 点击左上角计时与检查点：展开/收起诊断面板（仅此元素拦截触摸，其余 HUD 不拦截）
    this.chipEl?.addEventListener('click', (e) => {
      e.preventDefault()
      this.setDiagExpanded(!this.diagExpanded)
    })
  }

  // ---------------- 静态 / 运行期 HUD ----------------

  /** 写入静态诊断字段（WebGL / 渲染器 / Three.js 版本 / 环境 / 设置） */
  setStatic(key: StaticHudKey, text: string, state?: HudState): void {
    const el = this.staticNodes.get(key)
    if (!el) return
    el.textContent = text
    el.className = 'v' + (state ? ' ' + state : '')
  }

  /** 刷新运行期 HUD（由 GameApp 以约 4Hz 调用，避免频繁操作 DOM） */
  updateRoute(note:{zone:string;index:number;total:number;hint:string}):void {
    document.getElementById('navigator')?.classList.remove('hidden')
    const label=document.getElementById('district'),pace=document.getElementById('pace')
    if(label)label.textContent=String(note.index).padStart(2,'0')+' / '+note.total+'   ·   '+note.zone
    if(pace)pace.textContent=note.hint
  }

  updateRun(data: RunHudData): void {
    if (this.chipFps) {
      this.chipFps.textContent = (data.fps > 0 ? data.fps : '--') + ' FPS'
      this.chipFps.className = data.fps >= 30 ? 'ok' : data.fps > 0 ? 'warn' : ''
    }
    if (this.chipView) this.chipView.textContent = data.cameraMode === 'chase' ? '追尾' : '驾驶舱'
    if (this.chipCp) {
      const cpText = `检查点 ${data.checkpointPassed}/${data.checkpointTotal}`
      this.chipCp.textContent =
        data.phase === 'countdown'
          ? '准备发车'
          : data.phase === 'racing'
            ? cpText
            : data.phase === 'finished'
              ? '已完赛'
              : '挑战失败'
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
    const fxEl = this.runNodes.get('fx')
    if (fxEl) fxEl.textContent = data.fxText

    if (this.progressFillEl) this.progressFillEl.style.width = data.progressPercent + '%'
    if (this.progressTextEl) this.progressTextEl.textContent = Math.round(data.progressPercent) + '%'
  }

  /** 实时速度表：仅当整数 km/h 变化时才写 DOM，避免每帧无谓重排；
   *  同时驱动速度氛围（高速暗角随速度加深、漂移时橙色染色），每帧只改一次 CSS 变量。 */
  updateSpeed(speedKmh: number, maxSpeedKmh: number, speedRatio?: number, drifting = false): void {
    const shown = Math.round(speedKmh)
    if (shown !== this.lastSpeedShown) {
      this.lastSpeedShown = shown
      if (this.speedValueEl) this.speedValueEl.textContent = String(shown)
    }
    const ratio = speedRatio !== undefined ? Math.max(0, Math.min(1, speedRatio)) : Math.max(0, Math.min(1, speedKmh / Math.max(1, maxSpeedKmh)))
    if (this.speedFillEl) {
      this.speedFillEl.style.width = (ratio * 100).toFixed(1) + '%'
    }
    if (this.speedoEl) {
      const fast = ratio > 0.8
      if (fast !== this.speedoEl.classList.contains('fast')) this.speedoEl.classList.toggle('fast', fast)
    }
    if (this.vignetteEl) {
      // 55% 极速以下无暗角，之后随速度加深；漂移时额外 0.12
      const v = Math.max(0, (ratio - 0.55) / 0.45) * 0.72 + (drifting ? 0.12 : 0)
      const rounded = Math.round(Math.min(1, v) * 100) / 100
      if (rounded !== this.lastVignette) {
        this.lastVignette = rounded
        this.vignetteEl.style.setProperty('--v', String(rounded))
      }
      if (drifting !== this.lastDriftVisual) {
        this.lastDriftVisual = drifting
        this.vignetteEl.classList.toggle('drift', drifting)
      }
    }
  }

  /** 比赛计时器（每帧调用）：按 1/20 秒分桶写 DOM，约 20Hz 刷新 */
  updateTimer(seconds: number): void {
    if (!this.timerEl) return
    const bucket = Math.floor(seconds * 20)
    if (bucket === this.lastTimerBucket) return
    this.lastTimerBucket = bucket
    this.timerEl.textContent = formatTime(seconds, 2)
  }

  /** 金币计数（阶段 4）：仅在关卡有金币时显示；数字变化时才写 DOM */
  updateCoins(collected: number, total: number): void {
    if (!this.coinHudEl || !this.coinValueEl) return
    if (total <= 0) {
      if (this.lastCoinText !== 'hidden') {
        this.lastCoinText = 'hidden'
        this.coinHudEl.classList.add('hidden')
      }
      return
    }
    const text = `${collected}/${total}`
    if (text === this.lastCoinText) return
    if (this.lastCoinText === 'hidden' || this.lastCoinText === '') this.coinHudEl.classList.remove('hidden')
    // 拾取时数字跳动一下（重置关卡时收集数变小不触发）
    if (collected > this.lastCoinCollected && this.lastCoinCollected >= 0) {
      this.coinHudEl.classList.remove('bump')
      void this.coinHudEl.offsetWidth
      this.coinHudEl.classList.add('bump')
      window.clearTimeout(this.coinBumpTimer)
      this.coinBumpTimer = window.setTimeout(() => this.coinHudEl?.classList.remove('bump'), 260)
    }
    this.lastCoinCollected = collected
    this.lastCoinText = text
    this.coinValueEl.textContent = text
  }

  /** 倒计时大字：n=3/2/1 显示数字（由下一个数字替换），n=0 显示「GO!」并在 0.85s 后隐藏 */
  showCountdown(n: number): void {
    if (!this.countdownEl) return
    window.clearTimeout(this.countdownTimer)
    const el = this.countdownEl
    el.textContent = n > 0 ? String(n) : 'GO!'
    el.classList.toggle('go', n <= 0)
    el.classList.remove('hidden')
    // 重置 CSS 动画：移除类 → 强制回流 → 加回类
    el.classList.remove('pop')
    void el.offsetWidth
    el.classList.add('pop')
    // 数字跟随倒计时进度由下一次调用替换（避免首帧卡顿造成数字提前消失的空档）；只有 GO 需要定时隐藏
    if (n <= 0) {
      this.countdownTimer = window.setTimeout(() => el.classList.add('hidden'), 850)
    }
  }

  /** 顶部临时提示（检查点、视角切换、重置等） */
  showToast(message: string): void {
    if (!this.toastEl) return
    this.toastEl.textContent = message
    // 阶段 6：按内容区分提示色（检查点绿色 / 碰撞与危险橙色 / 其余默认青色）
    this.toastEl.classList.remove('cp', 'warn')
    if (message.startsWith('检查点')) this.toastEl.classList.add('cp')
    else if (/击飞|顶住|撞|坠落|重置/.test(message)) this.toastEl.classList.add('warn')
    this.toastEl.classList.add('show')
    window.clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => {
      this.toastEl?.classList.remove('show')
    }, 1600)
  }

  // ---------------- 暂停菜单 ----------------

  /** 暂停遮罩显示/隐藏；info 为暂停时展示的进度摘要（用时 · 检查点） */
  setPaused(paused: boolean, info?: string): void {
    if (!this.pauseEl) return
    this.pauseEl.classList.toggle('hidden', !paused)
    document.body.classList.toggle('has-overlay',paused)
    if (paused && info !== undefined && this.pauseInfoEl) this.pauseInfoEl.textContent = info
    if (!paused) this.lastSpeedShown = -1
  }

  /** 暂停菜单「继续游戏」 */
  onResumeClick(handler: () => void): void {
    this.bindClick('btn-resume', handler)
  }

  /** 暂停菜单「重新开始」 */
  onRestartClick(handler: () => void): void {
    this.bindClick('btn-restart', handler)
  }

  /** 暂停菜单「返回主菜单」 */
  onMenuClick(handler: () => void): void {
    this.bindClick('btn-menu', handler)
  }

  // ---------------- 结算面板 ----------------

  /** 显示结算界面（冲线成功 / 超时 / 跌落过多共用） */
  showResult(view: ResultView): void {
    const el = this.resultEl
    if (!el) return
    const set = (id: string, text: string): void => {
      const node = document.getElementById(id)
      if (node) node.textContent = text
    }
    set('result-time', view.timeText)
    set('result-best', view.bestText)
    set('result-cp', `${view.checkpointPassed}/${view.checkpointTotal}`)
    set('result-falls', String(view.falls))
    set('result-title', view.success ? '冲线完成' : view.reason === 'timeout' ? '挑战超时' : '跌落过多')
    set(
      'result-sub',
      view.success
        ? view.levelName
        : view.reason === 'timeout'
          ? `${view.levelName} · 超过时限，未能完赛`
          : `${view.levelName} · 跌落达到上限`
    )

    const badge = document.getElementById('result-badge')
    if (badge) {
      badge.textContent = view.success ? (view.rank ?? 'C') : '×'
      badge.className = 'result-badge ' + (view.success ? 'rank-' + (view.rank ?? 'C').toLowerCase() : 'rank-fail')
    }
    const record = document.getElementById('result-record')
    if (record) record.classList.toggle('hidden', !(view.success && view.newRecord))
    // 金币行：仅限有金币收集的关卡（A 特技飞车）
    const coinStat = document.getElementById('result-coins-stat')
    const coinVal = document.getElementById('result-coins')
    if (coinStat) coinStat.classList.toggle('hidden', view.coinTotal <= 0)
    if (coinVal) coinVal.textContent = `${view.coins}/${view.coinTotal}`

    // 检查点分段用时
    const splitsEl = document.getElementById('result-splits')
    if (splitsEl) {
      splitsEl.textContent = ''
      splitsEl.classList.toggle('long',view.splits.length>6)
      if (view.splits.length > 0) {
        view.splits.forEach((t, i) => {
          const item = document.createElement('span')
          item.className = 'split-item'
          item.textContent = `CP${i + 1} ${formatTime(t, 2)}`
          // 分段成绩依次弹入（CSS 动画 split-in，延迟逐条递增）
          item.style.animationDelay = `${Math.min(400, 60 + i * 55)}ms`
          splitsEl.appendChild(item)
        })
      } else {
        const empty = document.createElement('span')
        empty.className = 'split-item muted'
        empty.textContent = '未通过任何检查点'
        splitsEl.appendChild(empty)
      }
    }

    document.body.classList.add('has-overlay')
    el.classList.toggle('failed', !view.success)
    el.classList.remove('hidden')
  }

  hideResult(): void {
    document.body.classList.remove('has-overlay')
    this.resultEl?.classList.add('hidden')
  }

  /** 结算界面「再来一次 / 重新开始」 */
  onRetryClick(handler: () => void): void {
    this.bindClick('btn-retry', handler)
  }

  /** 结算界面「返回主菜单」 */
  onResultExitClick(handler: () => void): void {
    this.bindClick('btn-result-exit', handler)
  }

  // ---------------- 诊断 / 启动 ----------------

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

  // ---------------- 内部 ----------------

  private bindClick(id: string, handler: () => void): void {
    const el = document.getElementById(id)
    if (!el) return
    el.addEventListener('click', (e) => {
      e.preventDefault()
      handler()
    })
  }
}
