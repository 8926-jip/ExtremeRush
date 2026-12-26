// 引擎 → uni-app 宿主页面的消息桥
//
// 消息格式：{ er: true, kind: 'exit' | 'result', ...payload }
//   - exit  ：玩家在暂停菜单 / 结算界面点击「返回主菜单」，宿主页面 reLaunch / navigateBack 回主菜单
//   - result：冲线或失败时回传成绩，宿主写入 uni storage 供主菜单 / 关卡页展示最佳纪录
//
// 宿主通道（全部本地能力，不依赖任何网络或 CDN）：
//   1. App 端：window.uni.postMessage —— uni-app web-view 的官方消息接口。
//      App 的 web-view 不会向页面注入 window.uni，因此 index.html 会在 window.uni 缺失时
//      加载本地官方 SDK（./vendor/uni.webview.js，Apache-2.0）；该 SDK 在 App 端依赖
//      window.plus 走 plus.webview 把消息送到 App 的 @message 事件（实时）。
//      若宿主（或自动化测试）已预先注入 window.uni，则视为直接可用的注入通道。
//   2. H5 / 普通 iframe：uni-app H5 端 web-view 不支持 @message（官方文档注明），
//      因此直接 window.parent.postMessage({er:true, kind, ...}, '*')，由 game.vue 的
//      window message 监听接收（仅 H5 条件编译启用）；普通 iframe 嵌入同理。
//   3. plus.webview.currentWebview().close() —— App 端 SDK 未生效时的最后兜底（关闭游戏页）。
// 都没有（例如桌面浏览器直接打开 index.html）时 hosted=false，exit() 返回 false，由调用方决定重开。
//
// 注意：检测全部做成实时函数而不是启动时快照——App 端 window.plus 可能晚于脚本加载才注入
// （plusready），若在启动时缓存结果，退出时会误判成「无宿主」而把游戏重新开始。

export interface HostBridge {
  /** 是否存在可用的 uni.postMessage 通道（用于诊断与真机验证） */
  readonly hasUni: boolean
  /** 是否存在可用宿主（uni 通道或父窗口 iframe） */
  readonly hosted: boolean
  /** App 端是否具备 plus.webview（SDK 未就绪时的兜底关闭通道） */
  readonly hasAppWebview: boolean
  /** 向宿主发送消息 */
  post(kind: string, payload?: Record<string, unknown>): void
  /**
   * 请求宿主返回主菜单。
   * @returns true 表示已交给宿主处理；false 表示无任何宿主通道（调用方应自行重开本关）
   */
  exit(): boolean
}

interface UniLike {
  postMessage?: (arg: { data: unknown }) => void
  /** 官方 uni.webview.js 加载后一定存在该字段（用于区分 SDK 与自己注入的 uni） */
  webView?: unknown
}

interface PlusWebview {
  close?: () => void
}

interface PlusLike {
  webview?: {
    currentWebview?: () => PlusWebview | null
  }
}

type HostWindow = Window & { uni?: UniLike; plus?: PlusLike }

export function createPlatformBridge(): HostBridge {
  const win = window as HostWindow
  const inIframe = !!(window.parent && window.parent !== window)

  const uniObj = (): UniLike | undefined => win.uni
  const hasUniFn = (): boolean => !!(uniObj() && typeof uniObj()!.postMessage === 'function')
  const isSdkUni = (): boolean => !!(uniObj() && uniObj()!.webView)
  const hasPlus = (): boolean => !!(win.plus && win.plus.webview)

  // 通过 uni.postMessage 送达的通道：
  //   - 预注入的 uni（测试 / 特殊宿主，无 webView 字段）直接可用；
  //   - 官方 SDK 的 uni 只在 App（window.plus 存在，走 @message）时可用；H5 iframe 走下面的 message 兜底
  const hasUni = (): boolean => {
    if (!hasUniFn()) return false
    if (!isSdkUni()) return true
    return hasPlus()
  }
  const hosted = (): boolean => hasUni() || inIframe

  const post = (kind: string, payload?: Record<string, unknown>): void => {
    const data = { er: true, kind, ...(payload ?? {}) }
    if (hasUni() && win.uni?.postMessage) {
      try {
        win.uni.postMessage({ data })
        return
      } catch (err) {
        console.warn('[bridge] uni.postMessage 失败，尝试 iframe 兜底', err)
      }
    }
    if (inIframe) {
      try {
        window.parent.postMessage(data, '*')
      } catch (err) {
        console.warn('[bridge] 父窗口消息发送失败', err)
      }
    }
  }

  const exit = (): boolean => {
    if (hasUni() || inIframe) {
      post('exit')
      return true
    }
    // App 端兜底：SDK 未加载 / 未生效但存在 plus.webview 时，直接关闭承载游戏的 web-view
    try {
      const current = win.plus?.webview?.currentWebview?.()
      if (current && typeof current.close === 'function') {
        current.close()
        return true
      }
    } catch (err) {
      console.warn('[bridge] 关闭 web-view 失败', err)
    }
    return false
  }

  return {
    get hasUni() {
      return hasUni()
    },
    get hosted() {
      return hosted()
    },
    get hasAppWebview() {
      return hasPlus()
    },
    post,
    exit
  }
}
