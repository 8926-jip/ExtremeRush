<template>
  <view class="page">
    <view class="topbar">
      <view class="back" hover-class="back-hover" @click="goBack">
        <text class="back-arrow">‹</text>
        <text class="back-text">返回</text>
      </view>
      <view class="topbar-title">
        <text class="topbar-main">设置</text>
        <text class="topbar-sub">修改后立即保存，下次进入关卡时生效</text>
      </view>
    </view>

    <view class="panel">
      <view class="row">
        <view class="row-label">
          <text class="label">音效</text>
          <text class="desc">引擎声、检查点、冲线等程序化合成音效（首次触屏后开启）</text>
        </view>
        <view class="seg">
          <view class="seg-item" :class="{ on: sound }" hover-class="seg-hover" @click="setSound(true)">开</view>
          <view class="seg-item" :class="{ on: !sound }" hover-class="seg-hover" @click="setSound(false)">关</view>
        </view>
      </view>

      <view class="row">
        <view class="row-label">
          <text class="label">画质</text>
          <text class="desc">高：最高分辨率 + 阴影；中：1.5 倍分辨率 + 阴影；低：1 倍分辨率、关闭阴影（性能优先）</text>
        </view>
        <view class="seg">
          <view class="seg-item" :class="{ on: quality === 'high' }" hover-class="seg-hover" @click="setQuality('high')">高</view>
          <view class="seg-item" :class="{ on: quality === 'medium' }" hover-class="seg-hover" @click="setQuality('medium')">中</view>
          <view class="seg-item" :class="{ on: quality === 'low' }" hover-class="seg-hover" @click="setQuality('low')">低</view>
        </view>
      </view>
    </view>

    <text class="tip">说明：设置保存在本机；游戏内暂停菜单可重新开始或返回主菜单。</text>
  </view>
</template>

<script>
// 设置页：音效开关与画质档位；保存在 uni storage（er_settings），游戏页加载 web-view 时通过 query 传入引擎
const SETTINGS_KEY = 'er_settings'
const DEFAULTS = { sound: true, quality: 'high' }

export default {
  data() {
    return { sound: DEFAULTS.sound, quality: DEFAULTS.quality }
  },
  onLoad() {
    try {
      const saved = uni.getStorageSync(SETTINGS_KEY)
      if (saved && typeof saved === 'object') {
        this.sound = saved.sound !== false
        this.quality = saved.quality === 'medium' || saved.quality === 'low' ? saved.quality : 'high'
      }
    } catch (err) {
      console.warn('[settings] 读取设置失败，使用默认值', err)
    }
  },
  methods: {
    persist() {
      try {
        uni.setStorageSync(SETTINGS_KEY, { sound: this.sound, quality: this.quality })
      } catch (err) {
        console.warn('[settings] 保存设置失败', err)
        uni.showToast({ title: '保存设置失败', icon: 'none' })
      }
    },
    setSound(v) {
      this.sound = v
      this.persist()
    },
    setQuality(v) {
      this.quality = v
      this.persist()
    },
    goBack() {
      uni.navigateBack({
        fail: () => uni.reLaunch({ url: '/pages/index/index' })
      })
    }
  }
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: radial-gradient(circle at 15% 15%, #16233d 0%, #0b0f1a 58%, #05070c 100%);
  padding: 14px 22px 10px;
}

.topbar {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 18px;
}

.back {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 4px;
  height: 36px;
  padding: 0 14px 0 8px;
  border-radius: 18px;
  background: rgba(16, 26, 44, 0.9);
  border: 1px solid rgba(111, 211, 255, 0.35);
}

.back-hover {
  opacity: 0.78;
}

.back-arrow {
  font-size: 24px;
  line-height: 24px;
  color: #9fd9ff;
}

.back-text {
  font-size: 14px;
  color: #cfe2ff;
}

.topbar-title {
  display: flex;
  flex-direction: column;
}

.topbar-main {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 2px;
  color: #f4f8ff;
}

.topbar-sub {
  margin-top: 2px;
  font-size: 12px;
  color: #6b7894;
}

.panel {
  margin-top: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-width: 760px;
}

.row {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 12px 16px;
  border-radius: 12px;
  background: rgba(13, 22, 40, 0.92);
  border: 1px solid rgba(111, 211, 255, 0.3);
}

.row-label {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.label {
  font-size: 16px;
  font-weight: 700;
  color: #f0f6ff;
}

.desc {
  margin-top: 3px;
  font-size: 12px;
  line-height: 1.5;
  color: #8ea1c0;
}

.seg {
  display: flex;
  flex-direction: row;
  flex-shrink: 0;
}

.seg-item {
  min-width: 52px;
  height: 34px;
  line-height: 34px;
  text-align: center;
  font-size: 14px;
  color: #9fb2cf;
  background: rgba(10, 18, 32, 0.85);
  border: 1px solid rgba(111, 211, 255, 0.28);
  margin-left: -1px;
}

.seg-item:first-child {
  border-radius: 8px 0 0 8px;
}

.seg-item:last-child {
  border-radius: 0 8px 8px 0;
}

.seg-item.on {
  color: #1a0d04;
  font-weight: 700;
  background: linear-gradient(135deg, #ff9a4a, #ff7a2f);
  border-color: #ffc08f;
  position: relative;
  z-index: 1;
}

.seg-hover {
  opacity: 0.85;
}

.tip {
  margin-top: 12px;
  font-size: 12px;
  color: #6b7894;
}

/* 阶段 6：设置项入场与分段按钮过渡 */
@keyframes er-set-in { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
.panel { animation: er-set-in 0.36s ease-out both; }
.row { transition: background 0.15s ease; }
.seg-item { transition: transform 0.1s ease, background 0.15s ease, color 0.15s ease; }
.seg-hover { transform: scale(0.95); }
.tip { animation: er-set-in 0.36s 0.12s ease-out both; }

</style>
