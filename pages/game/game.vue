<template>
  <!--
    游戏容器页：App 端用 web-view 加载本地 3D 页面（hybrid/html/game/index.html）。
    依据 uni-app 官方 web-view 文档：App 端本地网页及 js/css 等资源必须放在
    项目根目录 hybrid/html 目录下，src 写为 /hybrid/html/game/index.html。
    uni-app 不参与每帧 3D 渲染，所有渲染由页面内的 Three.js 引擎完成。
  -->
  <web-view src="/hybrid/html/game/index.html" @message="onWebMessage"></web-view>
</template>

<script>
export default {
  methods: {
    // 接收 3D 页面通过 uni.postMessage 发回的消息（阶段 3 起用于暂停/结算等通信）
    onWebMessage(e) {
      console.log('[game] web-view message:', JSON.stringify(e.detail))
    }
  }
}
</script>
