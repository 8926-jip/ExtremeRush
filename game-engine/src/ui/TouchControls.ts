// 触屏按钮绑定：把页面上的 DOM 按钮桥接到统一输入层 InputManager。
// 规律：
// - 持续动作按钮（左转/右转/油门/刹车）使用 data-hold 属性，按住期间保持输入，抬起/取消/失焦立即释放；
// - 单次动作按钮（视角/重置/暂停）使用 data-edge 属性，仅在按下瞬间触发一次；
// - 所有按钮都用 Pointer Events + setPointerCapture，多指同时按住互不干扰，
//   手指滑出按钮区域也能收到 pointerup，避免按钮「卡住」。
import type { EdgeAction, HoldAction, InputManager } from '../input/InputManager'

const HOLD_ACTIONS: HoldAction[] = ['throttle', 'brake', 'left', 'right']
const EDGE_ACTIONS: EdgeAction[] = ['camera', 'reset', 'pause']

export class TouchControls {
  private readonly input: InputManager
  private readonly cleanups: Array<() => void> = []
  private readonly activePointers = new Map<number, { action: HoldAction; el: HTMLElement }>()

  constructor(input: InputManager) {
    this.input = input
    // 窗口失焦时清掉按下视觉状态（InputManager 已同步清空全部持续输入）
    const onBlur = (): void => this.resetVisual()
    window.addEventListener('blur', onBlur)
    this.cleanups.push(() => window.removeEventListener('blur', onBlur))
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-hold]'))) {
      const action = el.dataset.hold as HoldAction
      if (!HOLD_ACTIONS.includes(action)) continue
      this.bindHold(el, action)
    }
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-edge]'))) {
      const action = el.dataset.edge as EdgeAction
      if (!EDGE_ACTIONS.includes(action)) continue
      this.bindEdge(el, action)
    }
  }

  /** 清除所有按钮的按下视觉状态（暂停 / 失焦时调用） */
  resetVisual(): void {
    for (const [pointerId, info] of this.activePointers) {
      this.input.setTouch(info.action, pointerId, false)
      info.el.classList.remove('active')
    }
    this.activePointers.clear()
    document.querySelectorAll<HTMLElement>('[data-hold].active').forEach((el) => el.classList.remove('active'))
  }

  dispose(): void {
    this.resetVisual()
    for (const off of this.cleanups) off()
    this.cleanups.length = 0
  }

  private bindHold(el: HTMLElement, action: HoldAction): void {
    const release = (e: PointerEvent): void => {
      const info = this.activePointers.get(e.pointerId)
      if (!info || info.action !== action) return
      this.activePointers.delete(e.pointerId)
      this.input.setTouch(action, e.pointerId, false)
      el.classList.remove('active')
    }
    const down = (e: PointerEvent): void => {
      e.preventDefault()
      // 同一根手指重复按下（异常事件序列）先释放旧状态
      const prev = this.activePointers.get(e.pointerId)
      if (prev) {
        this.input.setTouch(prev.action, e.pointerId, false)
        prev.el.classList.remove('active')
      }
      this.activePointers.set(e.pointerId, { action, el })
      this.input.setTouch(action, e.pointerId, true)
      el.classList.add('active')
      try {
        el.setPointerCapture(e.pointerId)
      } catch (err) {
        // 个别 WebView 在 pointerdown 之外无法 capture，忽略即可，仍有 pointerup 兜底
      }
    }
    const onContextMenu = (e: Event): void => e.preventDefault()
    const onLostCapture = (e: PointerEvent): void => release(e)

    el.addEventListener('pointerdown', down, { passive: false })
    el.addEventListener('pointerup', release)
    el.addEventListener('pointercancel', release)
    el.addEventListener('lostpointercapture', onLostCapture)
    el.addEventListener('contextmenu', onContextMenu)
    this.cleanups.push(() => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointerup', release)
      el.removeEventListener('pointercancel', release)
      el.removeEventListener('lostpointercapture', onLostCapture)
      el.removeEventListener('contextmenu', onContextMenu)
      // 仅移除本实例添加的监听，不影响元素本身被页面保留
    })
  }

  private bindEdge(el: HTMLElement, action: EdgeAction): void {
    const down = (e: PointerEvent): void => {
      e.preventDefault()
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return
      el.classList.add('active')
      this.input.triggerEdge(action)
      window.setTimeout(() => el.classList.remove('active'), 140)
    }
    const onContextMenu = (e: Event): void => e.preventDefault()
    el.addEventListener('pointerdown', down, { passive: false })
    el.addEventListener('contextmenu', onContextMenu)
    this.cleanups.push(() => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('contextmenu', onContextMenu)
    })
  }
}
