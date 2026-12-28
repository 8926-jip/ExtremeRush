<template>
  <view class="er-screen settings-page">
    <image class="bg" src="/static/er008/head.webp" mode="aspectFill" />
    <view class="bg-mask" :class="{ dim: credits }" />
    <view class="er-bar">
      <view class="er-back back" role="button" aria-label="返回" hover-class="er-press" @click="goBack" />
      <text class="er-title">{{ credits ? '署名与许可' : '设置' }}</text>
    </view>

    <view v-if="!credits" class="panel">
      <view class="row">
        <view class="row-label">
          <text class="label">声音</text>
          <text class="desc">引擎、赛道音效与背景音乐</text>
        </view>
        <view class="seg" role="group" aria-label="声音">
          <view id="sound-on" class="seg-item" :class="{ on: sound }" role="button" :aria-pressed="sound" hover-class="er-press" @click="setSound(true)">开</view>
          <view id="sound-off" class="seg-item" :class="{ on: !sound }" role="button" :aria-pressed="!sound" hover-class="er-press" @click="setSound(false)">关</view>
        </view>
      </view>

      <view class="row">
        <view class="row-label">
          <text class="label">画质</text>
          <text class="desc">{{ qualityHint[quality] }}</text>
        </view>
        <view class="seg" role="group" aria-label="画质">
          <view v-for="(name, key) in qualityLabels" :key="key" :id="'quality-' + key"
            class="seg-item" :class="{ on: quality === key }" role="button" :aria-pressed="quality === key"
            hover-class="er-press" @click="setQuality(key)">{{ name }}</view>
        </view>
      </view>
      <view id="credits" class="row link" role="button" hover-class="er-press" @click="credits = true">
        <text class="label">署名与许可</text>
        <view class="chevron" />
      </view>
      <text class="tip">更改自动保存在本机，下场比赛生效。</text>
    </view>

    <scroll-view v-else scroll-y class="credits">
      <view class="credit">
        <text class="credit-title">ER-008 GT</text>
        <text selectable>Car Concept © 2024 Eric Chadwick / Darmstadt Graphics Group GmbH. Khronos glTF Sample Assets. CC BY 4.0.</text>
        <text selectable>ExtremeRush 改编了车身包围、空气动力学部件、灯组、车轮、仪表台、方向盘、绑定、材质和贴图，移除了原车标识。赛事及设置页图像由改编后的模型实际渲染。</text>
        <text selectable>https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept</text>
        <text selectable>https://creativecommons.org/licenses/by/4.0/</text>
      </view>
      <view class="credit">
        <text class="credit-title">Poly Haven · CC0 1.0</text>
        <text selectable>Kloofendal 48d Partly Cloudy (Pure Sky) — Greg Zaal, Jarod Guest</text>
        <text selectable>Aerial Asphalt 01 / Coast Sand Rocks 02 — Rob Tuytel</text>
      </view>
      <view class="credit">
        <text class="credit-title">字体与开源组件</text>
        <text selectable>Barlow Condensed © 2017 The Barlow Project Authors. ER Heading 基于 Noto Sans SC © 2014–2021 Adobe，提取标题字形并重命名。均按 SIL OFL 1.1 分发。</text>
        <text selectable>three.js © 2010–2026 three.js authors · MIT</text>
        <text selectable>uni.webview.js 1.5.8 © DCloud · Apache-2.0</text>
      </view>
      <view v-for="(license, index) of licenses" :key="license.title" class="license">
        <view class="expand" role="button" :aria-expanded="expanded === index" hover-class="er-press" @click="expanded = expanded === index ? -1 : index">
          <text>{{ license.title }}</text><text>{{ expanded === index ? '−' : '+' }}</text>
        </view>
        <text v-if="expanded === index" class="legal" selectable>{{ license.body }}</text>
      </view>
    </scroll-view>
  </view>
</template>

<script>
import threeLicense from '../../hybrid/html/game/assets/MIT-three.txt?raw'
import apacheLicense from '../../hybrid/html/game/assets/Apache-2.0.txt?raw'
import barlowLicense from '../../static/er008/type/OFL-Barlow.txt?raw'
import headingLicense from '../../static/er008/type/OFL-NotoSansSC.txt?raw'

// 设置页：音效开关与画质档位；保存在 uni storage（er_settings），游戏页加载 web-view 时通过 query 传入引擎
const SETTINGS_KEY = 'er_settings'
const DEFAULTS = { sound: true, quality: 'high' }

export default {
  data() {
    return {
      sound: DEFAULTS.sound,
      quality: DEFAULTS.quality,
      qualityLabels: { high: '高', medium: '中', low: '低' },
      qualityHint: {
        high: '精细阴影与高光效果',
        medium: '兼顾画面细节和流畅度',
        low: '关闭实时阴影，优先流畅度'
      },
      credits: false,
      expanded: -1,
      licenses: [
        { title: 'three.js · MIT', body: threeLicense },
        { title: 'uni.webview.js · Apache-2.0', body: apacheLicense },
        { title: 'Barlow Condensed · SIL OFL 1.1', body: barlowLicense },
        { title: 'ER Heading · SIL OFL 1.1', body: headingLicense }
      ]
    }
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
  onBackPress() {
    if (!this.credits) return false
    this.credits = false
    this.expanded = -1
    return true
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
      if (this.credits) {
        this.credits = false
        this.expanded = -1
        return
      }
      uni.navigateBack({
        fail: () => uni.reLaunch({ url: '/pages/index/index' })
      })
    }
  }
}
</script>

<style scoped>
.bg { position: absolute; right: 0; top: 0; width: 68%; height: 100%; }
.bg-mask {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, #080e18 32%, #080e18ed 45%, #080e18aa 55%, #080e1800 74%),
    linear-gradient(180deg, #080e188c, transparent 39%, transparent 73%, #080e189c);
}
.bg-mask.dim { background: #080e18f0; }
.panel {
  position: absolute;
  left: var(--edge-l);
  top: calc(var(--edge-t) + var(--nav-h) + 3vh);
  bottom: var(--edge-b);
  display: flex;
  flex-direction: column;
  justify-content: center;
  width: min(45vw, 88vh);
  min-width: 290px;
  color: var(--muted);
  font-size: var(--small);
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1em;
  min-height: 17vh;
  padding: 1em 0;
  border-top: 1px solid #c4d2ec3b;
}
.row-label { display: grid; gap: 1vh; }
.label { color: #f8f8fa; font: 900 clamp(15px, 3vh, 36px)/1.26 var(--heading); transform: skew(-7deg); }
.desc, .tip { line-height: 1.5; }
.seg { display: flex; gap: 3px; }
.seg-item {
  display: grid;
  place-items: center;
  cursor: pointer;
  background: #273344;
  font: 900 var(--label)/1 var(--heading);
  width: clamp(42px, 6.3vw, 122px);
  height: clamp(42px, 7.8vh, 94px);
}
.seg-item.on { color: white; background: var(--accent); }
.link { cursor: pointer; min-height: 13vh; border-bottom: 1px solid #c4d2ec3b; }
.chevron {
  color: white;
  font-size: var(--label);
  margin-right: .72em;
  width: .62em;
  height: .62em;
  border: solid;
  border-width: .11em .11em 0 0;
  transform: rotate(45deg);
}
.tip { margin-top: 4vh; }
.credits {
  position: absolute;
  top: calc(var(--edge-t) + var(--nav-h) + 3vh);
  left: var(--edge-l);
  width: calc(100% - var(--edge-l) - var(--edge-r));
  height: calc(97vh - var(--edge-t) - var(--nav-h) - var(--edge-b));
  font-size: clamp(13px, 2.1vh, 22px);
  line-height: 1.55;
  color: var(--muted);
}
.credit { display: grid; gap: .24em; margin: 0 1em 1.1em 0; overflow-wrap: anywhere; }
.credit-title { color: white; font-size: 1.15em; font-weight: 800; }
.expand {
  cursor: pointer;
  color: white;
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 44px;
  padding: .66em 1em;
  background: #1b2838;
  border-bottom: 1px solid #080e18;
}
.legal { display: block; white-space: pre-wrap; padding: 1em; word-break: break-word; }
@media (max-height: 540px), (max-width: 860px) {
  .panel { width: min(50vw, 106vh); }
  .row { padding: 2.6vh 0; gap: .5em; }
  .row-label { gap: .25vh; }
  .link { min-height: 44px; }
  .desc { font-size: 10px; }
  .bg-mask:not(.dim) { background: linear-gradient(90deg, #080e18 32%, #080e18ed 45%, #080e18b5 56%, transparent 77%); }
}
</style>
