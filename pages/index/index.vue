<template>
  <!--
    ER-008 样板 A：主菜单改为全屏 3D 展厅（web-view 加载 /hybrid/html/game/showroom.html?mode=menu）。
    真正的 3D 赛车展示、旋转交互、品牌视觉与菜单 UI 都在展厅页面内；本页只负责传进度与转发跳转。
  -->
  <web-view :src="showroomUrl" @message="onWebMessage"></web-view>
</template>

<script>
// 主菜单宿主页：进页面 / 返回本页时用最新进度重建展厅 URL；处理展厅回传的 progress 与 navigate 消息
import {
  buildShowroomUrl,
  applyShowroomProgress,
  bindShowroomH5,
  activateShowroomPage,
  deactivateShowroomPage
} from '../../common/showroomBridge.js'

export default {
  data() {
    return { showroomUrl: '' }
  },
  onLoad() {
    this.showroomUrl = buildShowroomUrl('menu')
  },
  onShow() {
    // 从车库 / 关卡 / 设置 / 游戏返回后刷新进度（URL 变化才会触发 web-view 重载，避免无谓重绘）
    try {
      const url = buildShowroomUrl('menu')
      if (url !== this.showroomUrl) this.showroomUrl = url
    } catch (err) {
      console.warn('[index] 刷新展厅地址失败', err)
    }
    // #ifdef H5
    bindShowroomH5(this)
    // #endif
  },
  onHide() {
    // #ifdef H5
    deactivateShowroomPage(this)
    // #endif
  },
  onUnload() {
    // #ifdef H5
    deactivateShowroomPage(this)
    // #endif
  },
  methods: {
    onWebMessage(e) {
      const raw = e && e.detail ? e.detail.data : null
      const list = Array.isArray(raw) ? raw : raw ? [raw] : []
      for (const msg of list) this.onShowroomMessage(msg)
    },
    onShowroomMessage(msg) {
      if (!msg || msg.er !== true) return
      if (msg.kind === 'progress') {
        applyShowroomProgress(msg)
        return
      }
      if (msg.kind === 'navigate') {
        if (msg.to === 'levels') uni.navigateTo({ url: '/pages/levels/levels' })
        else if (msg.to === 'garage') uni.redirectTo({ url: '/pages/garage/garage' })
        else if (msg.to === 'settings') uni.navigateTo({ url: '/pages/settings/settings' })
      }
    }
  }
}
</script>
