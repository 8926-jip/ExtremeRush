<template>
  <view class="page">
    <view class="frame">
      <view class="brand">
        <text class="kicker">EXTREME RUSH · 3D 闯关赛车</text>
        <text class="title">极速狂飙：极限赛道</text>
        <text class="ver">阶段 4 · 四种玩法（5 关全开）</text>
      </view>

      <view class="menu">
        <button class="btn primary" hover-class="btn-hover" @click="goLevels">开始游戏</button>
        <button class="btn" hover-class="btn-hover" @click="goSettings">设置</button>
      </view>

      <view class="record">
        <text class="record-label">海景直道 · 最佳纪录</text>
        <text class="record-value">{{ bestText }}</text>
      </view>

      <text class="hint">横屏游玩 · 手机触屏操控 · 第三人称 / 驾驶舱双视角 · 特技 / 障碍 / 竞速 / 物理 四种玩法 · 建议 Android 8.0 及以上</text>
    </view>
  </view>
</template>

<script>
// 主菜单：阶段 3 起作为游戏主界面，入口为关卡选择与设置；最佳成绩由游戏页回传后写入 uni storage
const BEST_KEY = 'er_best_coast-straight'

export default {
  data() {
    return { bestText: '--' }
  },
  onShow() {
    this.refreshBest()
  },
  methods: {
    refreshBest() {
      try {
        const t = Number(uni.getStorageSync(BEST_KEY))
        this.bestText = t > 0 ? this.formatTime(t) : '--'
      } catch (err) {
        console.warn('[index] 读取最佳成绩失败', err)
        this.bestText = '--'
      }
    },
    formatTime(seconds) {
      const total = Math.max(0, Number(seconds) || 0)
      const m = Math.floor(total / 60)
      const s = Math.floor(total % 60)
      const cs = Math.floor((total * 100) % 100)
      const pad = (n) => (n < 10 ? '0' + n : String(n))
      return pad(m) + ':' + pad(s) + '.' + pad(cs)
    },
    goLevels() {
      uni.navigateTo({
        url: '/pages/levels/levels',
        fail: (err) => {
          console.error('[index] 打开关卡页失败', err)
          uni.showToast({ title: '无法打开关卡页', icon: 'none' })
        }
      })
    },
    goSettings() {
      uni.navigateTo({
        url: '/pages/settings/settings',
        fail: (err) => {
          console.error('[index] 打开设置页失败', err)
          uni.showToast({ title: '无法打开设置页', icon: 'none' })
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
  padding: 16px 32px;
  box-sizing: border-box;
}

.frame {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  max-width: 860px;
}

.brand {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.kicker {
  font-size: 12px;
  letter-spacing: 4px;
  color: #7fd7ff;
  margin-bottom: 8px;
}

.title {
  font-size: 38px;
  font-weight: 700;
  letter-spacing: 3px;
  color: #f4f8ff;
  text-shadow: 0 0 24px rgba(64, 156, 255, 0.45);
}

.ver {
  margin-top: 6px;
  font-size: 12px;
  letter-spacing: 2px;
  color: #6b7894;
}

.menu {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 16px;
  margin-top: 22px;
}

.btn {
  min-width: 148px;
  height: 46px;
  line-height: 46px;
  padding: 0 26px;
  border-radius: 10px;
  font-size: 16px;
  font-weight: 600;
  color: #cfe2ff;
  background: rgba(16, 26, 44, 0.9);
  border: 1px solid rgba(111, 211, 255, 0.4);
  margin: 0;
}

.btn.primary {
  background: linear-gradient(135deg, #ff5a1f 0%, #ff2d55 100%);
  color: #ffffff;
  border: none;
  box-shadow: 0 8px 24px rgba(255, 45, 85, 0.35);
}

.btn::after {
  border: none;
}

.btn-hover {
  opacity: 0.82;
}

.record {
  display: flex;
  flex-direction: row;
  align-items: baseline;
  gap: 10px;
  margin-top: 18px;
  padding: 6px 18px;
  border-radius: 999px;
  background: rgba(12, 20, 36, 0.7);
  border: 1px solid rgba(111, 211, 255, 0.22);
}

.record-label {
  font-size: 12px;
  color: #7d8aa8;
}

.record-value {
  font-size: 18px;
  font-weight: 700;
  color: #ffd166;
  font-variant-numeric: tabular-nums;
}

.hint {
  margin-top: 12px;
  font-size: 12px;
  color: #6b7894;
  line-height: 1.6;
}
</style>
