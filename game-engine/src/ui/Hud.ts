// HUD 控制器：只负责把引擎诊断数据写入页面固定节点，不参与任何 3D 渲染逻辑
export type HudState = 'ok' | 'warn' | 'fail' | undefined
export type HudKey = 'webgl' | 'renderer' | 'three' | 'fps' | 'assets' | 'size' | 'env'

interface BootWindow extends Window {
  __ER_BOOT__?: { ready: boolean; failed: boolean }
  __erBootFail?: (message: string) => void
}

export class Hud {
  private readonly nodes = new Map<HudKey, HTMLElement>()
  private readonly bootEl: HTMLElement | null
  private readonly diagEl: HTMLElement | null

  constructor() {
    const keys: HudKey[] = ['webgl', 'renderer', 'three', 'fps', 'assets', 'size', 'env']
    for (const key of keys) {
      const el = document.getElementById('hud-' + key)
      if (el) this.nodes.set(key, el)
    }
    this.bootEl = document.getElementById('boot-status')
    this.diagEl = document.getElementById('diag-json')
  }

  /** 更新某个 HUD 字段 */
  set(key: HudKey, text: string, state?: HudState): void {
    const el = this.nodes.get(key)
    if (!el) return
    el.textContent = text
    el.className = 'v' + (state ? ' ' + state : '')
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
