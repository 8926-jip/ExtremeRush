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
// 游戏页：把设置 / 关卡拼进 web-view 的 query；接收引擎消息（exit 返回主菜单、result 回传成绩）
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

export default {
  data() {
    return { gameUrl: '/hybrid/html/game/index.html', h5MessageHandler: null }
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

    const query =
      '?level=' + encodeURIComponent(levelId) +
      '&sound=' + (settings.sound ? '1' : '0') +
      '&quality=' + encodeURIComponent(settings.quality)
    this.gameUrl = '/hybrid/html/game/index.html' + query

    // #ifdef H5
    // uni-app H5 端的 web-view（iframe）不支持 @message（官方文档：H5 仅支持 load 事件），
    // 引擎在 H5 里改用 window.parent.postMessage 发送 { er: true, kind, ... }，这里监听并复用同一处理逻辑
    this.h5MessageHandler = (e) => {
      const msg = e && e.data
      if (msg && msg.er === true) this.handleEngineMessage(msg)
    }
    window.addEventListener('message', this.h5MessageHandler)
    // #endif
  },
  onUnload() {
    // #ifdef H5
    if (this.h5MessageHandler) {
      window.removeEventListener('message', this.h5MessageHandler)
      this.h5MessageHandler = null
    }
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
        // 仅在冲线成功且刷新最佳成绩时写入（引擎侧已判断 newRecord，best 为含本局的最佳值）
        if (msg.success && typeof msg.best === 'number' && msg.best > 0 && msg.levelId) {
          const key = BEST_KEY_PREFIX + msg.levelId
          try {
            const prev = Number(uni.getStorageSync(key)) || 0
            if (prev <= 0 || msg.best < prev) uni.setStorageSync(key, msg.best)
          } catch (err) {
            console.warn('[game] 保存最佳成绩失败', err)
          }
        }
      }
    }
  }
}
</script>
