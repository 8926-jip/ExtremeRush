// 游戏设置与本地记录（运行在 web-view 内，与 uni-app 页面存储相互独立）
// - 设置由 uni-app 设置页写入，进入游戏页时通过 URL query 传入（sound / quality / level），
//   引擎只读取、不修改，保证「设置页改动 → 下次进入生效」的单一来源。
// - 最佳成绩保存在 web-view 的 localStorage，同时通过 PlatformBridge 回传给宿主页面，
//   由 uni-app 页面写入 uni storage 供主菜单 / 关卡页展示。

export type QualityLevel = 'high' | 'medium' | 'low'

export interface GameSettings {
  /** 音效总开关 */
  sound: boolean
  /** 画质档位 */
  quality: QualityLevel
}

export interface QualityProfile {
  /** renderer 像素比上限（基于 devicePixelRatio 取较小值） */
  pixelRatioCap: number
  /** 是否开启实时阴影 */
  shadows: boolean
  /** 阴影贴图边长 */
  shadowMapSize: number
}

/** 画质档位参数：高端机可开高画质，中低端机通过降低分辨率与关闭阴影保帧率 */
export const QUALITY_PROFILES: Record<QualityLevel, QualityProfile> = {
  high: { pixelRatioCap: 2, shadows: true, shadowMapSize: 1024 },
  medium: { pixelRatioCap: 1.5, shadows: true, shadowMapSize: 512 },
  low: { pixelRatioCap: 1, shadows: false, shadowMapSize: 512 }
}

export const DEFAULT_SETTINGS: GameSettings = { sound: true, quality: 'high' }

/** Limit per-frame fill cost on high-DPR phones and tablets, in physical pixels. */
export function renderRatio(width: number, height: number, cap: number): number {
  const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent)
  const limit = mobile ? Math.min(1.5, Math.sqrt(1600000 / Math.max(1, width * height))) : 2
  return Math.min(window.devicePixelRatio || 1, cap, limit)
}

/**
 * 从页面 query 解析设置：?sound=0|1&quality=high|medium|low
 * 非法或缺失值回退到默认设置（音效开、高画质），避免宿主传参异常导致黑屏 / 无声音。
 */
export function parseSettingsFromQuery(search: string): GameSettings {
  const q = new URLSearchParams(search)
  const sound = q.get('sound') !== '0'
  const rawQuality = q.get('quality')
  const quality: QualityLevel =
    rawQuality === 'low' || rawQuality === 'medium' || rawQuality === 'high' ? rawQuality : DEFAULT_SETTINGS.quality
  return { sound, quality }
}

// ---------------- 最佳成绩 ----------------

const BEST_PREFIX = 'er_best_'

/** 读取某关最佳成绩（秒）；无记录或存储不可用时返回 null */
export function loadBest(levelId: string): number | null {
  try {
    const raw = localStorage.getItem(BEST_PREFIX + levelId)
    if (raw === null) return null
    const value = Number(raw)
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

/** 保存最佳成绩：仅当优于历史记录时写入；返回是否刷新纪录 */
export function saveBest(levelId: string, time: number): boolean {
  if (!Number.isFinite(time) || time <= 0) return false
  const prev = loadBest(levelId)
  if (prev !== null && prev <= time) return false
  try {
    localStorage.setItem(BEST_PREFIX + levelId, String(time))
  } catch {
    // 隐私模式 / 存储配额异常：忽略写入失败，仍返回 true 让本次会话显示新纪录
  }
  return true
}

/**
 * 计时格式化：mm:ss.cc（digits=2，默认）或 mm:ss.c（digits=1）。
 * 超过 99 分钟时分钟位自然增长，不截断。
 */
export function formatTime(seconds: number, digits: 1 | 2 = 2): string {
  // Keep the live clock truncated, without losing a centisecond on e.g. a saved 18.99.
  const scale = digits === 1 ? 10 : 100
  const ticks = Math.floor(Math.max(0, seconds) * scale + 1e-8)
  const m = Math.floor(ticks / (60 * scale))
  const s = Math.floor(ticks / scale) % 60
  const frac = ticks % scale
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  const ff = String(frac).padStart(digits, '0')
  return `${mm}:${ss}.${ff}`
}
