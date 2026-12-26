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
/* 全局基础样式：深色科技感底色，后续在阶段 3 扩展为统一视觉系统 */
page {
  background-color: #0b0f1a;
  color: #e8eefc;
  font-family: 'PingFang SC', 'Microsoft YaHei', 'Helvetica Neue', Arial, sans-serif;
}

view,
text,
button {
  box-sizing: border-box;
}
</style>
