<template>
  <view class="page">
    <view class="frame">
      <view class="brand">
        <text class="kicker">EXTREME RUSH · 3D 闯关赛车</text>
        <text class="title">极速狂飙：极限赛道</text>
        <text class="ver">阶段 6 · 视觉与音效完善</text>
      </view>

      <view class="wallet">
        <view class="wallet-item">
          <text class="wallet-label">金币</text>
          <text class="wallet-value" id="home-coins">{{ coins }}</text>
        </view>
        <view class="wallet-item">
          <text class="wallet-label">当前赛车</text>
          <text class="wallet-value car">{{ carName }}</text>
        </view>
      </view>

      <view class="menu">
        <button class="btn primary" hover-class="btn-hover" @click="goLevels">开始游戏</button>
        <button class="btn" hover-class="btn-hover" @click="openGarage">车库改装</button>
        <button class="btn" hover-class="btn-hover" @click="goSettings">设置</button>
      </view>

      <view class="record">
        <text class="record-label">海景直道 · 最佳纪录</text>
        <text class="record-value">{{ bestText }}</text>
      </view>

      <text class="hint">闯关解锁：通关前一关才开放下一关；金币来自赛道收集与评级奖励，可在车库购买车辆与升级 · 横屏游玩 · 触屏操控</text>
    </view>
  </view>
</template>

<script>
// 主菜单（阶段 6）：入口为关卡选择、车库改装与设置；金币 / 当前赛车 / 最佳成绩在 onShow 时从本地进度刷新
import { loadProgress, carById } from '../../common/progress.js'
const BEST_KEY = 'er_best_coast-straight'

export default {
  data() {
    return { bestText: '--', coins: 0, carName: '疾风 GT' }
  },
  onShow() {
    this.refreshAll()
  },
  methods: {
    refreshAll() {
      this.refreshBest()
      try {
        const p = loadProgress()
        this.coins = p.coins
        this.carName = carById(p.car).name
      } catch (err) {
        console.warn('[index] 读取进度失败', err)
      }
    },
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
    openGarage() {
      uni.navigateTo({
        url: '/pages/garage/garage',
        fail: (err) => {
          console.error('[index] 打开车库页失败', err)
          uni.showToast({ title: '无法打开车库页', icon: 'none' })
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
  max-width: 900px;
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
  font-size: 36px;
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

.wallet {
  display: flex;
  flex-direction: row;
  gap: 12px;
  margin-top: 14px;
}

.wallet-item {
  display: flex;
  flex-direction: row;
  align-items: baseline;
  gap: 8px;
  padding: 5px 16px;
  border-radius: 999px;
  background: rgba(12, 20, 36, 0.78);
  border: 1px solid rgba(255, 209, 102, 0.3);
}

.wallet-label {
  font-size: 12px;
  color: #8b97b3;
}

.wallet-value {
  font-size: 17px;
  font-weight: 700;
  color: #ffd166;
  font-variant-numeric: tabular-nums;
}

.wallet-value.car {
  font-size: 14px;
  color: #9fe0ff;
}

.menu {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 14px;
  margin-top: 16px;
}

.btn {
  min-width: 136px;
  height: 44px;
  line-height: 44px;
  padding: 0 22px;
  border-radius: 10px;
  font-size: 15px;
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
  margin-top: 14px;
  padding: 5px 18px;
  border-radius: 999px;
  background: rgba(12, 20, 36, 0.7);
  border: 1px solid rgba(111, 211, 255, 0.22);
}

.record-label {
  font-size: 12px;
  color: #7d8aa8;
}

.record-value {
  font-size: 17px;
  font-weight: 700;
  color: #ffd166;
  font-variant-numeric: tabular-nums;
}

.hint {
  margin-top: 11px;
  font-size: 12px;
  color: #6b7894;
  line-height: 1.6;
}

/* 阶段 6：主菜单入场与按钮动效 */
@keyframes er-fade-down { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: translateY(0); } }
@keyframes er-rise { from { opacity: 0; transform: translateY(14px) scale(0.97); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes er-glow { 0%, 100% { box-shadow: 0 8px 24px rgba(255, 45, 85, 0.3); } 50% { box-shadow: 0 10px 34px rgba(255, 110, 60, 0.55); } }
.brand { animation: er-fade-down 0.45s ease-out both; }
.wallet { animation: er-rise 0.45s 0.08s ease-out both; }
.menu .btn { animation: er-rise 0.42s ease-out both; transition: transform 0.08s ease, filter 0.12s ease; }
.menu .btn:nth-child(1) { animation-delay: 0.14s; }
.menu .btn:nth-child(2) { animation-delay: 0.2s; }
.menu .btn:nth-child(3) { animation-delay: 0.26s; }
.record { animation: er-rise 0.45s 0.3s ease-out both; }
.hint { animation: er-rise 0.45s 0.36s ease-out both; }
.btn.primary { animation: er-rise 0.42s 0.14s ease-out both, er-glow 2.4s 0.7s ease-in-out infinite; }
.btn-hover { opacity: 0.86; transform: scale(0.97); }
.title { background: linear-gradient(90deg, #f4f8ff 0%, #ffe2c8 45%, #9fe0ff 100%); -webkit-background-clip: text; background-clip: text; }

</style>
