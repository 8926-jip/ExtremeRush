// ER-008：3D 展厅（主菜单 / 车库）与 uni-app 宿主页面的桥接工具
// - 宿主把进度与最佳成绩序列化进 web-view query（showroom.html?mode=...&p=...&b=...）
// - 展厅通过 uni.postMessage / parent.postMessage 回传 {er:true, kind:'progress'|'navigate', ...}
// - H5 端使用模块级单例 message 监听（避免页面栈保留旧实例时重复处理），App 端走 web-view @message
import { loadProgress, saveProgress, sanitizeProgress, LEVEL_IDS } from './progress.js'
const BEST_KEY_PREFIX = 'er_best_'

export function buildShowroomUrl(mode) {
  const p = loadProgress()
  const b = {}
  let quality = 'high'
  try {
    const saved = uni.getStorageSync('er_settings')
    if (saved && ['low', 'medium'].includes(saved.quality)) quality = saved.quality
  } catch (err) {
    console.warn('[showroom] 画质读取失败', err)
  }
  for (const id of LEVEL_IDS) {
    try {
      const t = Number(uni.getStorageSync(BEST_KEY_PREFIX + id))
      if (t > 0) b[id] = t
    } catch (err) {
      // 读取单关最佳失败不影响展厅加载
    }
  }
  return (
    '/hybrid/html/game/showroom.html?mode=' + encodeURIComponent(mode) +
    '&quality=' + quality +
    '&p=' + encodeURIComponent(JSON.stringify(p)) +
    '&b=' + encodeURIComponent(JSON.stringify(b))
  )
}

/** 处理展厅回传消息：progress 落盘；navigate 交给调用方（页面跳转由各页面自己决定） */
export function applyShowroomProgress(msg) {
  if (!msg || msg.kind !== 'progress' || !msg.progress) return false
  try {
    const clean = sanitizeProgress(msg.progress)
    saveProgress(clean)
    return true
  } catch (err) {
    console.warn('[showroom] 保存展厅进度失败', err)
    return false
  }
}

// ---- H5 消息单例 ----
let installed = false
let activePage = null
export function bindShowroomH5(page) {
  activePage = page
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('message', (e) => {
    const msg = e && e.data
    if (msg && msg.er === true && activePage && typeof activePage.onShowroomMessage === 'function') {
      activePage.onShowroomMessage(msg)
    }
  })
}
export function activateShowroomPage(page) {
  activePage = page
}
export function deactivateShowroomPage(page) {
  if (activePage === page) activePage = null
}
