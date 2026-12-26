<template>
  <!--
    ER-008 样板 A：车库改为全屏 3D 展厅（web-view 加载 /hybrid/html/game/showroom.html?mode=garage）。
    3D 实车展示、旋转、车辆购买 / 切换、性能改装均在展厅内完成，宿主页只负责进度持久化与返回跳转。
  -->
  <web-view :src="showroomUrl" @message="onWebMessage"></web-view>
</template>

<script>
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
    this.showroomUrl = buildShowroomUrl('garage')
  },
  onShow() {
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
        if (msg.to === 'back') {
          // 车库与主菜单都是全屏 3D 展厅（web-view）：返回统一 reLaunch 回主菜单，避免 H5 下同时保留两个 web-view 页面实例
          uni.reLaunch({ url: '/pages/index/index' })
        } else if (msg.to === 'levels') {
          uni.navigateTo({ url: '/pages/levels/levels' })
        } else if (msg.to === 'settings') {
          uni.navigateTo({ url: '/pages/settings/settings' })
        } else if (msg.to === 'menu') {
          uni.reLaunch({ url: '/pages/index/index' })
        }
      }
    }
  }
}
</script>
