<template>
  <!--
    游戏容器页：App 端用 web-view 加载本地 3D 页面（hybrid/html/game/index.html）。
    依据 uni-app 官方 web-view 文档：App 端本地网页及其 js/css 等资源必须放在
    项目根目录 hybrid/html 目录下，src 写为 /hybrid/html/game/index.html。
    uni-app 不参与每帧 3D 渲染；Vue 层与引擎只通过 query（进）+ uni.postMessage（出）通信。
  -->
  <web-view :src="gameUrl" @message="onWebMessage"></web-view>
</template>

<script>
// 游戏页：把设置 / 关卡 / 车辆与升级拼进 web-view 的 query；
// 接收引擎消息（exit 返回主菜单、result 回传成绩：最佳成绩、通关评级、金币入账）
import { loadProgress, saveProgress, applyResult } from '../../common/progress.js'
import { adSupported, hasRealAdpid, preloadInterstitial, showInterstitialAd } from '../../common/ad.js'
const SETTINGS_KEY = 'er_settings'
const BEST_KEY_PREFIX = 'er_best_'
const LEVEL_MAP = {
  '1': 'coast-straight',
  '2': 'stunt-skyway',
  '3': 'obstacle-foundry',
  '4': 'highway-riviera',
  '5': 'physics-canyon',
  'coast-straight': 'coast-straight',
  'stunt-skyway': 'stunt-skyway',
  'obstacle-foundry': 'obstacle-foundry',
  'highway-riviera': 'highway-riviera',
  'physics-canyon': 'physics-canyon'
}

// H5 端的消息监听必须是模块级单例：uni-app H5 的页面栈可能同时保留多个游戏页实例，
// 若每个实例各自 window.addEventListener('message')，同一个 result 会被多个旧实例重复结算（金币/通关次数翻倍）。
// 这里只装一次监听，并只把消息交给当前处于前台的游戏页实例；lastResultId 另做模块级去重兜底。
let h5ListenerInstalled = false
let h5ActivePage = null
let lastHandledResultId = ''
function ensureH5Listener() {
  if (h5ListenerInstalled || typeof window === 'undefined') return
  h5ListenerInstalled = true
  window.addEventListener('message', (e) => {
    const msg = e && e.data
    if (msg && msg.er === true && h5ActivePage) h5ActivePage.handleEngineMessage(msg)
  })
}

export default {
  data() {
    return { gameUrl: '/hybrid/html/game/index.html', lastResultId: '' }
  },
  onShow() {
    // #ifdef H5
    h5ActivePage = this
    // #endif
  },
  onLoad(options) {
    const rawLevel = String((options && options.level) || '1')
    const levelId = LEVEL_MAP[rawLevel] || 'coast-straight'

    let settings = { sound: true, quality: 'high' }
    try {
      const saved = uni.getStorageSync(SETTINGS_KEY)
      if (saved && typeof saved === 'object') {
        settings = {
          sound: saved.sound !== false,
          quality: saved.quality === 'medium' || saved.quality === 'low' ? saved.quality : 'high'
        }
      }
    } catch (err) {
      console.warn('[game] 读取设置失败，使用默认设置', err)
    }

    // 阶段 5：读取车库进度 → 当前车辆与升级等级（0–5）拼进 query，引擎据此构建本局车辆参数
    let car = 'starter'
    let upg = [0, 0, 0, 0]
    try {
      const progress = loadProgress()
      car = progress.car || 'starter'
      upg = (progress.upg && progress.upg[car]) || [0, 0, 0, 0]
    } catch (err) {
      console.warn('[game] 读取车库进度失败，使用初始车', err)
    }

    const query =
      '?level=' + encodeURIComponent(levelId) +
      '&sound=' + (settings.sound ? '1' : '0') +
      '&quality=' + encodeURIComponent(settings.quality) +
      '&car=' + encodeURIComponent(car) +
      '&upg=' + upg.join(',')
    this.gameUrl = '/hybrid/html/game/index.html' + query

    // 结算插屏预载：比赛要跑几十秒，进页时先加载好，结算时才不用等
    if (adSupported() && hasRealAdpid('interstitial')) preloadInterstitial()

    // #ifdef H5
    // uni-app H5 端的 web-view（iframe）不支持 @message（官方文档：H5 仅支持 load 事件），
    // 引擎在 H5 里改用 window.parent.postMessage 发送 { er: true, kind, ... }，
    // 由模块级单例监听转交给当前前台的游戏页实例（见文件顶部 ensureH5Listener）
    ensureH5Listener()
    h5ActivePage = this
    // #endif
  },
  onUnload() {
    // #ifdef H5
    if (h5ActivePage === this) h5ActivePage = null
    // #endif
  },
  methods: {
    onWebMessage(e) {
      // App / H5 的 @message 事件里 e.detail.data 通常为数组（每次 postMessage 一个元素），此处两种形态都兼容
      const raw = e && e.detail ? e.detail.data : null
      const list = Array.isArray(raw) ? raw : raw ? [raw] : []
      for (const msg of list) this.handleEngineMessage(msg)
    },
    handleEngineMessage(msg) {
      if (!msg || msg.er !== true) return
      if (msg.kind === 'exit') {
        uni.reLaunch({
          url: '/pages/index/index',
          fail: () => uni.navigateBack()
        })
        return
      }
      if (msg.kind === 'result') {
        // 同一次结算只处理一次（防止通道异常重复投递导致金币重复入账）；
        // 实例级 + 模块级双重去重（H5 页面栈保留旧实例时，跨实例也只入账一次）
        if (msg.resultId) {
          if (this.lastResultId === msg.resultId || lastHandledResultId === msg.resultId) return
          this.lastResultId = msg.resultId
          lastHandledResultId = msg.resultId
        }
        // 最佳成绩：仅在冲线成功时写入（引擎侧已给出含本局的最佳值 best）
        if (msg.success && typeof msg.best === 'number' && msg.best > 0 && msg.levelId) {
          const key = BEST_KEY_PREFIX + msg.levelId
          try {
            const prev = Number(uni.getStorageSync(key)) || 0
            if (prev <= 0 || msg.best < prev) uni.setStorageSync(key, msg.best)
          } catch (err) {
            console.warn('[game] 保存最佳成绩失败', err)
          }
        }
        // 阶段 5：成功才计金币与通关记录，并解锁下一关（失败不改动进度）
        if (msg.success) {
          try {
            const progress = loadProgress()
            const gain = applyResult(progress, msg)
            saveProgress(progress)
            console.log('[game] 结算入账', JSON.stringify(gain))
          } catch (err) {
            console.warn('[game] 进度结算失败', err)
          }
        }
        // 结算插屏：原生广告窗口层级高于 web-view，会盖在引擎的结算界面上。
        // 延迟 1.2 秒让玩家先看到成绩；加载失败一律静默（showInterstitialAd 内部已吞掉错误），
        // 不阻塞结算与返回主菜单。
        if (adSupported() && hasRealAdpid('interstitial')) {
          setTimeout(() => {
            showInterstitialAd().then((shown) => {
              if (shown) console.log('[game] 结算插屏已展示')
            })
          }, 1200)
        }
      }
    }
  }
}
</script>
