<script>
// 应用生命周期：仅负责全局级别事件记录，不在这里做每帧渲染
export default {
  onLaunch() {
    console.log('[ExtremeRush] App launch')
  },
  onShow() {
    console.log('[ExtremeRush] App show')
  },
  onHide() {
    console.log('[ExtremeRush] App hide')
  }
}
</script>

<style>
/* 全局基础样式（ER-008 统一视觉系统）：极速暗夜底色 + 统一字体栈 + 盒模型 */
page {
  background-color: #05070b;
  color: #eef4ff;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
}

view,
text,
button,
image {
  box-sizing: border-box;
}

button::after {
  border: none;
}
</style>
