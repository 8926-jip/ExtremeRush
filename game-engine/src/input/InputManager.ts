// 统一输入层：键盘（开发调试）与触屏按钮（手机主操作）共用同一套接口。
//
// 设计要点：
// 1. 每个动作维护「来源集合」(held[action] = Set<sourceId>)，按下加入、松开删除；
//    键盘与触屏各自独立，松开触屏不会误清键盘状态，反之亦然。
// 2. 触屏使用 Pointer Events：pointerdown 按下、pointerup/pointercancel/lostpointercapture
//    松开，并给按钮 setPointerCapture，手指滑出按钮仍能收到 up，杜绝「按钮卡住」。
// 3. 页面失焦（blur）、切后台（visibilitychange）、pagehide 时清空全部持续输入，
//    避免赛车一直加速（任务书第六节硬性要求）。
// 4. 单次动作（视角切换 / 重置 / 暂停）走 triggerEdge，只在按下瞬间触发一次，
//    连续点击或长按不会重复触发。

export type HoldAction = 'throttle' | 'brake' | 'left' | 'right'
export type EdgeAction = 'camera' | 'reset' | 'pause'

export interface HoldState {
  throttle: boolean
  brake: boolean
  left: boolean
  right: boolean
  /** 转向轴：左为 +1，右为 -1，同时按下抵消为 0 */
  steer: number
}

interface KeyBinding {
  action: HoldAction
}

interface EdgeKeyBinding {
  action: EdgeAction
}

// 使用 event.code（物理按键位置），不受输入法与键盘布局影响
const HOLD_KEYS: Record<string, KeyBinding> = {
  KeyW: { action: 'throttle' },
  ArrowUp: { action: 'throttle' },
  KeyS: { action: 'brake' },
  ArrowDown: { action: 'brake' },
  KeyA: { action: 'left' },
  ArrowLeft: { action: 'left' },
  KeyD: { action: 'right' },
  ArrowRight: { action: 'right' }
}

const EDGE_KEYS: Record<string, EdgeKeyBinding> = {
  KeyC: { action: 'camera' },
  KeyR: { action: 'reset' },
  Escape: { action: 'pause' }
}

export class InputManager {
  private readonly held: Record<HoldAction, Set<string>> = {
    throttle: new Set(),
    brake: new Set(),
    left: new Set(),
    right: new Set()
  }
  private readonly edgeListeners = new Map<EdgeAction, Array<() => void>>()
  private readonly bound = { keydown: false }

  constructor() {
    this.attach()
  }

  /** 触屏按钮按下/松开；pointerId 保证多点触控时每个手指独立跟踪 */
  setTouch(action: HoldAction, pointerId: number, pressed: boolean): void {
    const source = 'touch:' + action + ':' + pointerId
    if (pressed) {
      this.held[action].add(source)
    } else {
      this.held[action].delete(source)
    }
  }

  /** 触发单次动作（键盘 C/R/ESC 与触屏对应按钮共用） */
  triggerEdge(action: EdgeAction): void {
    const list = this.edgeListeners.get(action)
    if (!list || list.length === 0) return
    for (const fn of list) {
      try {
        fn()
      } catch (err) {
        console.error('[input] 动作处理器异常:', action, err)
      }
    }
  }

  /** 订阅单次动作，返回取消订阅函数 */
  onEdge(action: EdgeAction, handler: () => void): () => void {
    const list = this.edgeListeners.get(action) || []
    list.push(handler)
    this.edgeListeners.set(action, list)
    return () => {
      const arr = this.edgeListeners.get(action)
      if (!arr) return
      const idx = arr.indexOf(handler)
      if (idx >= 0) arr.splice(idx, 1)
    }
  }

  /** 读取当前持续输入状态（键盘 + 触屏合并） */
  read(): HoldState {
    const throttle = this.held.throttle.size > 0
    const brake = this.held.brake.size > 0
    const left = this.held.left.size > 0
    const right = this.held.right.size > 0
    return {
      throttle,
      brake,
      left,
      right,
      steer: (left ? 1 : 0) - (right ? 1 : 0)
    }
  }

  /** 清空全部持续输入（不触发边沿动作）；用于失焦、切后台、暂停 */
  clearAll(): void {
    this.held.throttle.clear()
    this.held.brake.clear()
    this.held.left.clear()
    this.held.right.clear()
  }

  /** 当前被按住的来源数量（诊断用） */
  snapshot(): Record<string, number> {
    return {
      throttle: this.held.throttle.size,
      brake: this.held.brake.size,
      left: this.held.left.size,
      right: this.held.right.size
    }
  }

  dispose(): void {
    this.clearAll()
    this.edgeListeners.clear()
    if (this.bound.keydown) {
      window.removeEventListener('keydown', this.onKeyDown)
      window.removeEventListener('keyup', this.onKeyUp)
      window.removeEventListener('blur', this.onBlur)
      window.removeEventListener('pagehide', this.onBlur)
      document.removeEventListener('visibilitychange', this.onVisibilityChange)
      this.bound.keydown = false
    }
  }

  // ---------------- 内部：事件绑定 ----------------

  private attach(): void {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    window.addEventListener('blur', this.onBlur)
    window.addEventListener('pagehide', this.onBlur)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.bound.keydown = true
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    const hold = HOLD_KEYS[e.code]
    if (hold) {
      // 方向键默认会滚动页面，这里阻止默认行为
      if (e.code.startsWith('Arrow')) e.preventDefault()
      if (e.repeat) return
      this.held[hold.action].add('key:' + e.code)
      return
    }
    const edge = EDGE_KEYS[e.code]
    if (edge) {
      if (e.repeat) return
      e.preventDefault()
      this.triggerEdge(edge.action)
    }
  }

  private onKeyUp = (e: KeyboardEvent): void => {
    const hold = HOLD_KEYS[e.code]
    if (!hold) return
    this.held[hold.action].delete('key:' + e.code)
  }

  private onBlur = (): void => {
    // 页面失焦：全部来源（键盘 + 触屏）一起清空
    this.clearAll()
  }

  private onVisibilityChange = (): void => {
    if (document.hidden) this.clearAll()
  }
}
