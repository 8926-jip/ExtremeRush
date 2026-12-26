<template>
  <view class="page">
    <image class="bg" src="/static/previews/1-coast.jpg" mode="aspectFill" />
    <view class="bg-mask" />
    <view class="topbar">
      <view class="back" hover-class="tap" @click="goBack">
        <text class="chev">‹</text><text>返回</text>
      </view>
      <view class="heading">
        <text class="h-main">设置</text>
        <text class="h-sub">SETTINGS · 修改后立即保存，下次进入关卡生效</text>
      </view>
    </view>

    <view class="panel">
      <view class="row">
        <view class="row-label">
          <text class="label">音效</text>
          <text class="desc">引擎声、风噪、撞击、巨锤、金币与原创背景音乐（首次触屏后开启）</text>
        </view>
        <view class="seg">
          <view class="seg-item" :class="{ on: sound }" hover-class="seg-hover" @click="setSound(true)">开</view>
          <view class="seg-item" :class="{ on: !sound }" hover-class="seg-hover" @click="setSound(false)">关</view>
        </view>
      </view>

      <view class="row">
        <view class="row-label">
          <text class="label">画质</text>
          <text class="desc">高：最高分辨率 + 阴影 + 完整特效；中：1.5 倍分辨率 + 阴影 + 60% 粒子；低：1 倍分辨率、关阴影、30% 粒子（性能优先）</text>
        </view>
        <view class="seg">
          <view class="seg-item" :class="{ on: quality === 'high' }" hover-class="seg-hover" @click="setQuality('high')">高</view>
          <view class="seg-item" :class="{ on: quality === 'medium' }" hover-class="seg-hover" @click="setQuality('medium')">中</view>
          <view class="seg-item" :class="{ on: quality === 'low' }" hover-class="seg-hover" @click="setQuality('low')">低</view>
        </view>
      </view>
    </view>

    <view class="tip">
      <text>设置保存在本机；游戏内暂停菜单可重新开始或返回主菜单。当前为 ER-008 视觉整改版本</text>
    </view>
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
  position: relative;
  min-height: 100vh;
  width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  background: #05070b;
  color: #eef4ff;
  padding: 0;
  overflow: hidden;
}
.bg { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.3; }
.bg-mask {
  position: absolute; inset: 0;
  background: linear-gradient(90deg, rgba(4, 6, 10, 0.94) 0%, rgba(4, 6, 10, 0.82) 55%, rgba(4, 6, 10, 0.9) 100%);
}
.topbar {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 14px;
  padding: calc(10px + env(safe-area-inset-top, 0px)) calc(20px + env(safe-area-inset-right, 0px)) 0 calc(20px + env(safe-area-inset-left, 0px));
}
.back {
  display: flex; flex-direction: row; align-items: center; gap: 4px;
  height: 32px; padding: 0 12px 0 8px;
  background: rgba(10, 15, 24, 0.72);
  border: 1px solid rgba(150, 200, 255, 0.34);
  color: #dceaff; font-size: 13px; font-weight: 700;
  clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
}
.back .chev { font-size: 18px; line-height: 1; margin-top: -2px; }
.tap { opacity: 0.75; }
.heading { display: flex; flex-direction: column; }
.h-main { font-size: 20px; font-weight: 900; font-style: italic; letter-spacing: 3px; color: #fff; }
.h-sub { font-size: 10px; letter-spacing: 1.6px; color: #7e8ea9; margin-top: 2px; }

.panel {
  position: relative;
  z-index: 2;
  margin: clamp(8px, 2vh, 20px) clamp(20px, 5vw, 70px) 0;
  border: 1px solid rgba(140, 180, 230, 0.18);
  background: rgba(8, 12, 20, 0.74);
  backdrop-filter: blur(6px);
}
.row {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 16px;
  padding: clamp(8px, 1.7vh, 14px) clamp(12px, 2vw, 20px);
  border-bottom: 1px solid rgba(140, 180, 230, 0.12);
}
.row:last-child { border-bottom: none; }
.row-label { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.label { font-size: clamp(13px, 2vh, 16px); font-weight: 800; font-style: italic; letter-spacing: 1px; color: #fff; }
.desc { font-size: clamp(9px, 1.4vh, 11px); line-height: 1.45; color: #8b9ab3; }
.seg { display: flex; flex-direction: row; gap: 6px; flex: 0 0 auto; }
.seg-item {
  min-width: clamp(38px, 5vw, 54px);
  height: clamp(28px, 4.6vh, 38px);
  line-height: clamp(28px, 4.6vh, 38px);
  text-align: center;
  font-size: clamp(12px, 1.8vh, 14px);
  font-weight: 800;
  color: #a9b8cf;
  background: rgba(14, 20, 32, 0.85);
  border: 1px solid rgba(140, 180, 230, 0.22);
  clip-path: polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%);
  transition: transform 0.08s ease, background 0.14s ease, color 0.14s ease;
}
.seg-item.on {
  background: linear-gradient(135deg, #ff8a3c, #ff5a1f);
  color: #1a0a02;
  border-color: transparent;
  box-shadow: 0 4px 14px rgba(255, 106, 42, 0.32);
}
.seg-hover { transform: scale(0.95); }
.tip {
  position: relative;
  z-index: 2;
  margin: clamp(8px, 1.8vh, 16px) clamp(20px, 5vw, 70px) 0;
  font-size: clamp(9px, 1.4vh, 11px);
  color: #7e8ea9;
  letter-spacing: 0.5px;
}
@media (max-height: 430px) {
  .h-sub { display: none; }
  .back { height: 28px; }
}
</style>
