<template>
  <view class="page">
    <view class="hero">
      <view class="badge">阶段 2 · 基础赛车原型</view>
      <text class="title">极速狂飙：极限赛道</text>
      <text class="subtitle">EXTREME RUSH · 3D RACING</text>

      <view class="actions">
        <button class="btn primary" hover-class="btn-hover" @click="openGame">
          开始驾驶
        </button>
      </view>

      <text class="hint">
        原型内容：高架直道 / 加速·刹车·转向 / 第三人称与驾驶舱视角 / 触屏操控（横屏游玩）
      </text>
    </view>
  </view>
</template>

<script>
// 首页：当前作为阶段 2 赛车原型入口；阶段 3 会替换为完整的游戏主菜单与关卡入口
export default {
  methods: {
    openGame() {
      uni.navigateTo({
        url: '/pages/game/game',
        fail: (err) => {
          console.error('[index] 打开游戏页失败', err)
          uni.showToast({ title: '无法打开游戏页', icon: 'none' })
        }
      })
    }
  }
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: radial-gradient(circle at 20% 20%, #16233d 0%, #0b0f1a 55%, #05070c 100%);
  padding: 24px 48px;
}

.hero {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  max-width: 760px;
}

.badge {
  font-size: 12px;
  letter-spacing: 2px;
  color: #7fd7ff;
  border: 1px solid rgba(127, 215, 255, 0.45);
  border-radius: 999px;
  padding: 4px 14px;
  margin-bottom: 18px;
}

.title {
  font-size: 40px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #f4f8ff;
  text-shadow: 0 0 24px rgba(64, 156, 255, 0.45);
}

.subtitle {
  margin-top: 8px;
  font-size: 13px;
  letter-spacing: 6px;
  color: #7d8aa8;
}

.actions {
  margin-top: 30px;
}

.btn.primary {
  background: linear-gradient(135deg, #ff5a1f 0%, #ff2d55 100%);
  color: #ffffff;
  font-size: 16px;
  font-weight: 600;
  border-radius: 10px;
  padding: 0 36px;
  height: 46px;
  line-height: 46px;
  border: none;
  box-shadow: 0 8px 24px rgba(255, 45, 85, 0.35);
}

.btn-hover {
  opacity: 0.85;
}

.hint {
  margin-top: 22px;
  font-size: 12px;
  color: #6b7894;
  line-height: 1.6;
}
</style>
