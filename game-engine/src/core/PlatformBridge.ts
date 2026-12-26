// 引擎 → uni-app 宿主页面的消息桥
//
// 消息格式：{ er: true, kind: 'exit' | 'result', ...payload }
//   - exit  ：玩家在暂停菜单 / 结算界面点击「返回主菜单」，宿主页面 navigateBack / reLaunch 到首页
//   - result：冲线或失败时回传成绩，宿主写入 uni storage 供主菜单 / 关卡页展示最佳纪录
//
// 发送通道（按可用性依次尝试，全部本地能力，不依赖任何网络或 CDN）：
//   1. window.uni.postMessage —— App 端 web-view 由运行时注入；H5 端 web-view 内嵌 iframe 也可用
//   2. window.parent.postMessage —— H5 / 普通 iframe 嵌入场景的兜底
//   3. exit 时若前两者都没有宿主可送达，且存在 plus.webview（App 端），尝试直接关闭当前 web-view
// 宿主未注入任何通道时（例如桌面浏览器直接打开 index.html）不报错，仅记录 hosted=false。

export interface HostBridge {
  /** 宿主是否注入 uni.postMessage（用于诊断与真机验证） */
  readonly hasUni: boolean
  /** 是否存在可用宿主（uni 或父窗口 iframe） */
  readonly hosted: boolean
  /** 向宿主发送消息 */
  post(kind: string, payload?: Record<string, unknown>): void
  /** 请求宿主返回主菜单 */
  exit(): void
}

interface UniLike {
  postMessage?: (arg: { data: unknown }) => void
}

interface PlusLike {
  webview?: { currentWebview?: () => { close?: () => void } | null }
}

type HostWindow = Window & { uni?: UniLike; plus?: PlusLike }

export function createPlatformBridge(): HostBridge {
  const win = window as HostWindow
  const hasUni = !!(win.uni && typeof win.uni.postMessage === 'function')
  const inIframe = !!(window.parent && window.parent !== window)

  const post = (kind: string, payload?: Record<string, unknown>): void => {
    const data = { er: true, kind, ...(payload ?? {}) }
    if (hasUni && win.uni?.postMessage) {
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

  const exit = (): void => {
    if (hasUni || inIframe) {
      post('exit')
      return
    }
    // App 端兜底：个别旧版 WebView 未注入 uni 时，直接关闭承载游戏的 web-view
    try {
      win.plus?.webview?.currentWebview?.()?.close?.()
    } catch (err) {
      console.warn('[bridge] 关闭 web-view 失败', err)
    }
  }

  return { hasUni, hosted: hasUni || inIframe, post, exit }
}
