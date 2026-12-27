// uni-ad 广告封装（仅 App 端）。
//
// 架构约束：主菜单 / 车库 / 比赛本体都是 web-view（hybrid/html/game/*.html），
// 原生广告 API 在 web-view 内的页面里调不到，只能挂在 uni-app 页面层
// （pages/levels、pages/game、pages/settings）。本模块供这些页面调用。
//
// 广告位 ID（adpid）在 uni-ad 后台「广告设置 → 应用详情 → 应用内广告位设置」新建后
// 填到下面的 ADPID。留空则回落到官方测试广告位——测试位只在 HBuilderX 标准基座里有效，
// 不产生收益，且在自定义基座 / 正式包里会直接报 -5002 无效广告位。
//
// 安全说明：激励视频的奖励目前按客户端 onClose(isEnded) 发放，本地做每日次数上限。
// 客户端凭据可被伪造（改时间 / 改存储即可刷金币），要根治需在 uni-ad 后台给广告位
// 开通「服务器回调」，由服务端确认播放完成后发奖。当前实现只防误触和过度自刷。

/** 正式广告位 ID：拿到后填这里，三个都要换成自己的 */
export const ADPID = {
  rewarded: '', // 激励视频：看广告领金币
  interstitial: '', // 插屏：比赛结算
  banner: '' // 信息流 / Banner：赛事选择页底部
}

/** 官方测试广告位（仅标准基座有效，无收益） */
const TEST_ADPID = {
  rewarded: '1507000689',
  interstitial: '1111111113',
  banner: '1111111111'
}

export function adpidOf(type) {
  return ADPID[type] || TEST_ADPID[type] || ''
}

/** 是否已换成正式广告位（未换时收益为 0，仅用于界面提示与日志） */
export function isTestAd() {
  return !ADPID.rewarded || !ADPID.interstitial || !ADPID.banner
}

/**
 * 该广告位是否已填**正式** adpid。
 * 界面层用它做闸门：填了才渲染激励按钮 / Banner / 结算插屏，没填就整块不出现——
 * 否则玩家一点就弹原生报错窗（未添加 ad 模块 / 无效广告位 -5002）。
 * 注意：DCloud 快捷广告（开屏、悬浮红包）不走 adpid，与此无关，由后台与打包勾选控制。
 */
export function hasRealAdpid(type) {
  return !!ADPID[type]
}

/** 看一次激励视频奖励的金币数与每日上限（上限防止单人反复观看拉低 CPM） */
export const REWARD_COINS = 100
export const REWARD_DAILY_LIMIT = 5

const DAILY_KEY = 'er_ad_daily'

function todayStr() {
  const d = new Date()
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate()
}

function readDaily() {
  const today = todayStr()
  try {
    const raw = uni.getStorageSync(DAILY_KEY)
    if (raw && typeof raw === 'object' && raw.date === today) {
      return { date: today, rewarded: Math.max(0, Math.floor(Number(raw.rewarded) || 0)) }
    }
  } catch (err) {
    console.warn('[ad] 读取每日次数失败', err)
  }
  return { date: today, rewarded: 0 }
}

function writeDaily(rec) {
  try {
    uni.setStorageSync(DAILY_KEY, rec)
  } catch (err) {
    console.warn('[ad] 写入每日次数失败', err)
  }
}

/** 今日剩余可看次数 */
export function rewardLeft() {
  return Math.max(0, REWARD_DAILY_LIMIT - readDaily().rewarded)
}

/**
 * 当前平台是否可用原生广告 API。
 * 用条件编译而非运行时探测：小程序端同样存在 createRewardedVideoAd，但走的是 adUnitId 那套参数，
 * 混用会拿 adpid 去请求小程序广告位而静默失败。
 */
export function adSupported() {
  // #ifdef APP-PLUS
  return typeof uni.createRewardedVideoAd === 'function' && typeof plus !== 'undefined'
  // #endif
  // #ifndef APP-PLUS
  return false
  // #endif
}

function errOf(code, message, raw) {
  return { code, message, raw: raw || null }
}

/** 广告错误码 → 用户可读文案（-5004 最常见：包里没有 uni-ad 模块） */
function friendlyErr(err) {
  const code = err && (err.errCode !== undefined ? err.errCode : err.code)
  switch (code) {
    case -5001:
    case -5002:
      return '广告位未配置或无效（请换成自己的 adpid）'
    case -5003:
      return '广告位尚未审核通过'
    case -5004:
      return '安装包缺少广告模块（需在 manifest 配置后重新打包）'
    case -5005:
    case -5007:
    case -5008:
      return '广告暂时没有库存，稍后再试'
    case -5006:
      return '广告已播放过，正在重新加载'
    default:
      return (err && (err.errMsg || err.message)) || '广告加载失败'
  }
}

// ---------------------------------------------------------------- 激励视频

let rewardedAd = null
let rewardedReady = false
/** 正在等待用户关闭广告的那次调用；只允许一个，避免并发重复发放 */
let rewardedPending = null

function ensureRewarded() {
  if (rewardedAd) return rewardedAd
  const adpid = adpidOf('rewarded')
  if (!adpid || !adSupported()) return null
  let ad
  try {
    ad = uni.createRewardedVideoAd({ adpid })
  } catch (err) {
    console.warn('[ad] 创建激励视频失败', err)
    return null
  }
  ad.onLoad(() => {
    rewardedReady = true
  })
  ad.onError((err) => {
    rewardedReady = false
    console.warn('[ad] 激励视频错误', err && err.errCode, err && err.errMsg)
    const p = rewardedPending
    rewardedPending = null
    if (p) p.reject(errOf('error', friendlyErr(err), err))
  })
  ad.onClose((res) => {
    // 关闭后 SDK 会自动预载下一条，重新触发 onLoad；此处先标记未就绪
    rewardedReady = false
    const p = rewardedPending
    rewardedPending = null
    if (p) p.resolve(!!(res && res.isEnded))
  })
  rewardedAd = ad
  return ad
}

/** 页面进入时预载，避免玩家点击后现等加载 */
export function preloadRewarded() {
  const ad = ensureRewarded()
  if (!ad || rewardedReady) return
  try {
    const r = ad.load && ad.load()
    if (r && typeof r.catch === 'function') r.catch(() => {})
  } catch (err) {
    console.warn('[ad] 预载激励视频失败', err)
  }
}

/**
 * 播放激励视频。resolve(true) 表示完整看完（此时已计入今日次数），resolve(false) 表示中途退出。
 * 广告不可用时 reject，调用方负责提示与降级。
 */
export function showRewardedAd() {
  return new Promise((resolve, reject) => {
    if (!adSupported()) return reject(errOf('unsupported', '当前平台不支持广告'))
    if (rewardLeft() <= 0) return reject(errOf('limit', '今日次数已用完，明天再来'))
    if (rewardedPending) return reject(errOf('busy', '广告正在播放'))
    const ad = ensureRewarded()
    if (!ad) return reject(errOf('noadpid', '广告位未配置'))

    rewardedPending = {
      resolve: (ended) => {
        if (ended) {
          const rec = readDaily()
          rec.rewarded += 1
          writeDaily(rec)
        }
        resolve(ended)
      },
      reject: (err) => reject(err)
    }

    uni.showLoading({ title: '广告加载中', mask: true })
    const finish = () => uni.hideLoading()
    const fail = (err) => {
      const p = rewardedPending
      rewardedPending = null
      finish()
      if (p) p.reject(errOf('error', friendlyErr(err), err))
    }

    const doShow = () => {
      const r = ad.show()
      if (r && typeof r.then === 'function') {
        r.then(finish).catch((err) => {
          // 尚未加载成功：显式 load 一次再 show（-5006 已展示过 / -5007 过期都走这里）
          const l = ad.load && ad.load()
          if (l && typeof l.then === 'function') {
            l.then(() => {
              const s = ad.show()
              if (s && typeof s.then === 'function') s.then(finish).catch(fail)
              else finish()
            }).catch(fail)
          } else {
            fail(err)
          }
        })
      } else {
        finish()
      }
    }

    try {
      doShow()
    } catch (err) {
      fail(err)
    }
  })
}

// ---------------------------------------------------------------- 插屏

let interstitialAd = null
let interstitialReady = false

function ensureInterstitial() {
  if (interstitialAd) return interstitialAd
  const adpid = adpidOf('interstitial')
  if (!adpid || !adSupported()) return null
  let ad
  try {
    ad = uni.createInterstitialAd({ adpid })
  } catch (err) {
    console.warn('[ad] 创建插屏失败', err)
    return null
  }
  ad.onLoad(() => {
    interstitialReady = true
  })
  ad.onError((err) => {
    interstitialReady = false
    console.warn('[ad] 插屏错误', err && err.errCode, err && err.errMsg)
  })
  ad.onClose(() => {
    interstitialReady = false
  })
  interstitialAd = ad
  return ad
}

export function preloadInterstitial() {
  const ad = ensureInterstitial()
  if (!ad || interstitialReady) return
  try {
    const r = ad.load && ad.load()
    if (r && typeof r.catch === 'function') r.catch(() => {})
  } catch (err) {
    console.warn('[ad] 预载插屏失败', err)
  }
}

/**
 * 展示插屏。纯曝光型广告，失败一律静默——不打断玩家流程，也不弹任何提示。
 * 返回 Promise<boolean>，仅用于调试日志。
 */
export function showInterstitialAd() {
  return new Promise((resolve) => {
    const ad = ensureInterstitial()
    if (!ad || !adSupported()) return resolve(false)
    const quiet = () => resolve(false)
    const show = () => {
      const s = ad.show()
      if (s && typeof s.then === 'function') s.then(() => resolve(true)).catch(quiet)
      else resolve(true)
    }
    if (interstitialReady) {
      try {
        show()
      } catch (err) {
        quiet()
      }
      return
    }
    // 未就绪：给最多 3 秒加载窗口，超时就不弹（结算流程不能被广告拖住）
    let settled = false
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true
        quiet()
      }
    }, 3000)
    try {
      const l = ad.load && ad.load()
      if (l && typeof l.then === 'function') {
        l.then(() => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          show()
        }).catch(() => {
          if (settled) return
          settled = true
          clearTimeout(timer)
          quiet()
        })
      } else {
        clearTimeout(timer)
        quiet()
      }
    } catch (err) {
      clearTimeout(timer)
      quiet()
    }
  })
}
