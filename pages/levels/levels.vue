<template>
  <!-- ER-008 样板 C：赛事选择（全屏实景预览 + 赛事信息 + 右侧赛道列表） -->
  <view class="lv-page">
    <image class="lv-bg" :src="cur.preview" mode="aspectFill" />
    <view class="lv-bg-mask" />

    <view class="lv-top">
      <view class="lv-back" hover-class="tap" @click="goBack">
        <text class="chev">‹</text><text>返回</text>
      </view>
      <view class="lv-heading">
        <text class="lv-title">赛事选择</text>
        <text class="lv-sub">SELECT EVENT · 闯关解锁</text>
      </view>
      <view class="lv-top-right">
        <view v-if="adOn" class="lv-reward" id="btn-watch-ad" hover-class="tap" @click="watchAd">
          <text class="rw-main">看广告 +{{ rewardCoins }}</text>
          <text class="rw-sub">今日剩 {{ rewardLeft }} 次</text>
        </view>
        <view class="lv-wallet">
          <view class="coin" />
          <text class="wallet-num">{{ progress.coins }}</text>
        </view>
      </view>
    </view>

    <view class="lv-main" :class="{ 'with-ad': adOn && bannerAdpid }">
      <!-- 左侧：当前选中赛事的信息 -->
      <view class="lv-hero">
        <view class="hero-badges">
          <text class="badge idx">STAGE {{ cur.index }}</text>
          <text class="badge type" :style="{ borderColor: cur.accent, color: cur.accent }">{{ cur.tag }}</text>
          <text class="badge diff">难度 {{ cur.stars }}</text>
        </view>
        <text class="hero-name">{{ cur.name }}</text>
        <text class="hero-tag">{{ cur.tagline }}</text>
        <view class="hero-grid">
          <view class="cell"><text class="k">时限</text><text class="v">{{ cur.timeLimit }}s</text></view>
          <view class="cell"><text class="k">跌落上限</text><text class="v">{{ cur.maxFalls }} 次</text></view>
          <view class="cell"><text class="k">金币</text><text class="v gold">{{ cur.coins }} 枚</text></view>
          <view class="cell wide"><text class="k">评级 S / A / B</text><text class="v">{{ cur.rankS }} / {{ cur.rankA }} / {{ cur.rankB }}s</text></view>
        </view>
        <view class="hero-best">
          <view class="best-l">
            <text class="k">最佳纪录</text>
            <text class="best-val">{{ bestText }}</text>
          </view>
          <view v-if="cur.rank" class="rank-badge" :class="'r-' + cur.rank">{{ cur.rank }}</view>
          <text v-else class="best-none">暂无纪录</text>
        </view>
        <view class="hero-actions">
          <view
            class="btn-start"
            :class="{ locked: !cur.unlocked }"
            :id="cur.unlocked ? 'btn-start-level' : 'btn-locked-level'"
            hover-class="btn-hover"
            @click="startCur"
          >
            <text class="btn-main">{{ cur.unlocked ? '开始比赛' : '未解锁' }}</text>
            <text class="btn-en">{{ cur.unlocked ? 'START RACE' : 'LOCKED' }}</text>
          </view>
          <text v-if="!cur.unlocked" class="lock-hint">通关「{{ cur.prevName }}」后解锁</text>
          <text v-else class="lock-hint">已解锁 · 点击开始进入 3D 赛道</text>
        </view>
      </view>

      <!-- 右侧：5 条赛道列表（缩略实景图） -->
      <view class="lv-rail">
        <view
          v-for="lv in levels"
          :key="lv.id"
          class="lv-tab"
          :class="{ active: lv.id === selectedId, locked: !lv.unlocked }"
          :data-id="lv.id"
          hover-class="tab-hover"
          @click="select(lv)"
        >
          <image class="tab-img" :src="lv.preview" mode="aspectFill" />
          <view class="tab-shade" />
          <text class="tab-no">{{ lv.index }}</text>
          <view class="tab-info">
            <text class="tab-name">{{ lv.name }}</text>
            <text class="tab-tag">{{ lv.tag }} · 难度 {{ lv.stars }}</text>
          </view>
          <view class="tab-right">
            <view v-if="lv.rank" class="tab-rank" :class="'r-' + lv.rank">{{ lv.rank }}</view>
            <text v-if="!lv.unlocked" class="tab-locked">未解锁</text>
            <text v-else-if="!lv.rank" class="tab-open">可挑战</text>
            <text v-if="lv.best > 0" class="tab-best">{{ fmt(lv.best) }}</text>
          </view>
        </view>
      </view>
    </view>

    <!-- 底部 Banner（仅 App 端有广告模块时渲染；H5 / 小程序端 adOn 为 false 不显示） -->
    <view v-if="adOn && bannerAdpid" class="lv-ad">
      <ad style="width: 100%" :adpid="bannerAdpid" @error="onBannerError"></ad>
    </view>
  </view>
</template>

<script>
// ER-008 样板 C：赛事选择页
// - 背景与卡片使用 static/previews/*.jpg（由真实引擎在 5 关现场渲染的截图，见 docs/ER008_VISUAL_REDESIGN.md）
// - 左侧展示所选赛事的玩法 / 难度 / 时限 / 跌落上限 / 金币 / 评级线 / 最佳成绩 / 解锁状态
// - 右侧 5 条赛道缩略图列表可直接点选；未解锁赛事可查看详情但「开始比赛」按钮锁定并提示
import { loadProgress, saveProgress, levelUnlocked } from '../../common/progress.js'
import {
  adSupported,
  hasRealAdpid,
  adpidOf,
  preloadRewarded,
  showRewardedAd,
  rewardLeft,
  REWARD_COINS
} from '../../common/ad.js'

const BEST_KEY_PREFIX = 'er_best_'

const META = [
  {
    id: 'coast-straight',
    index: 1,
    name: '海景直道',
    tag: '基础驾驶',
    stars: 1,
    tagline: '黄金时刻的海岸大道：学会走线、控速与收集金币，感受夕阳下的第一次冲线',
    timeLimit: 55,
    maxFalls: 5,
    coins: 12,
    rankS: 22,
    rankA: 26,
    rankB: 33,
    accent: '#ff8a3c',
    preview: '/static/previews/1-coast.jpg'
  },
  {
    id: 'stunt-skyway',
    index: 2,
    name: '云端回环',
    tag: 'A 特技飞车',
    stars: 4,
    tagline: '无护栏高空赛道：控制速度飞越巨型跳台，沿螺旋环塔上行，收集空中金币',
    timeLimit: 75,
    maxFalls: 5,
    coins: 28,
    rankS: 43,
    rankA: 52,
    rankB: 66,
    accent: '#3ad7ff',
    preview: '/static/previews/2-stunt.jpg'
  },
  {
    id: 'obstacle-foundry',
    index: 3,
    name: '钢构回廊',
    tag: 'B 障碍挑战',
    stars: 4,
    tagline: '无护栏工业高台：读准旋转巨锤与移动挡板的节奏，避开断裂路面与移动平台',
    timeLimit: 45,
    maxFalls: 3,
    coins: 18,
    rankS: 19,
    rankA: 23,
    rankB: 30,
    accent: '#ffb347',
    preview: '/static/previews/3-obstacle.jpg'
  },
  {
    id: 'highway-riviera',
    index: 4,
    name: '山海长路',
    tag: 'C 公路竞速',
    stars: 3,
    tagline: '城市高速转盘山弯道再到沿海公路：顶住车流就变道，漂移过弯抢时间',
    timeLimit: 70,
    maxFalls: 5,
    coins: 18,
    rankS: 42,
    rankA: 50,
    rankB: 62,
    accent: '#7fe6ff',
    preview: '/static/previews/4-highway.jpg'
  },
  {
    id: 'physics-canyon',
    index: 5,
    name: '峡谷试炼',
    tag: 'D 物理挑战',
    stars: 4,
    tagline: '陡坡掉速、下坡冲刺、无护栏窄桥与坡道飞跃：掌控惯性与落点',
    timeLimit: 58,
    maxFalls: 4,
    coins: 15,
    rankS: 25,
    rankA: 30,
    rankB: 38,
    accent: '#ff9a5a',
    preview: '/static/previews/5-physics.jpg'
  }
]

export default {
  data() {
    return {
      progress: { coins: 0, cleared: {} },
      selectedId: 'coast-straight',
      levels: [],
      // 广告入口：仅 App 端 + 已填正式 adpid 才渲染（未填时整块不出现，避免点了弹报错窗）
      adOn: adSupported() && hasRealAdpid('rewarded'),
      bannerAdpid: hasRealAdpid('banner') ? adpidOf('banner') : '',
      rewardCoins: REWARD_COINS,
      rewardLeft: 0,
      adBusy: false
    }
  },
  computed: {
    cur() {
      return this.levels.find((l) => l.id === this.selectedId) || this.levels[0] || META[0]
    },
    bestText() {
      return this.cur && this.cur.best > 0 ? this.fmt(this.cur.best) : '--'
    }
  },
  onShow() {
    this.refresh()
    if (this.adOn) {
      this.rewardLeft = rewardLeft()
      preloadRewarded()
    }
  },
  methods: {
    /** 看激励视频领金币：只有完整播完（isEnded）才发奖，中途退出不发 */
    async watchAd() {
      if (this.adBusy) return
      this.adBusy = true
      try {
        const ended = await showRewardedAd()
        if (ended) {
          const p = loadProgress()
          p.coins = (Number(p.coins) || 0) + REWARD_COINS
          saveProgress(p)
          this.progress = p
          uni.showToast({ title: '金币 +' + REWARD_COINS, icon: 'none' })
        } else {
          uni.showToast({ title: '未看完广告，未发放奖励', icon: 'none' })
        }
      } catch (err) {
        console.warn('[levels] 激励视频不可用', err)
        uni.showToast({ title: (err && err.message) || '广告加载失败', icon: 'none' })
      } finally {
        this.adBusy = false
        this.rewardLeft = rewardLeft()
      }
    },
    onBannerError(err) {
      console.warn('[levels] Banner 加载失败', err && err.detail && err.detail.errCode)
    },
    refresh() {
      let p = { coins: 0, cleared: {} }
      try {
        p = loadProgress()
      } catch (err) {
        console.warn('[levels] 读取进度失败', err)
      }
      this.progress = p
      const list = META.map((m, i) => {
        const rec = p.cleared && p.cleared[m.id] ? p.cleared[m.id] : null
        let best = 0
        try {
          best = Number(uni.getStorageSync(BEST_KEY_PREFIX + m.id)) || 0
        } catch (err) {
          best = 0
        }
        if (!best && rec && rec.time > 0) best = rec.time
        return {
          ...m,
          unlocked: levelUnlocked(i + 1, p),
          rank: rec && rec.rank ? rec.rank : null,
          best,
          prevName: i > 0 ? META[i - 1].name : ''
        }
      })
      this.levels = list
      if (!list.some((l) => l.id === this.selectedId)) this.selectedId = list[0].id
    },
    select(lv) {
      this.selectedId = lv.id
    },
    fmt(seconds) {
      const t = Number(seconds)
      if (!(t > 0)) return '--'
      const m = Math.floor(t / 60)
      const s = Math.floor(t % 60)
      const cs = Math.floor((t * 100) % 100)
      const pad = (n) => (n < 10 ? '0' + n : String(n))
      return pad(m) + ':' + pad(s) + '.' + pad(cs)
    },
    startCur() {
      const lv = this.cur
      if (!lv) return
      if (!lv.unlocked) {
        uni.showToast({ title: '未解锁：先通关「' + lv.prevName + '」', icon: 'none' })
        return
      }
      uni.navigateTo({
        url: '/pages/game/game?level=' + lv.id,
        fail: (err) => {
          console.error('[levels] 进入关卡失败', err)
          uni.showToast({ title: '无法进入关卡', icon: 'none' })
        }
      })
    },
    goBack() {
      const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
      if (pages.length > 1) uni.navigateBack()
      else uni.reLaunch({ url: '/pages/index/index' })
    }
  }
}
</script>

<style scoped>
.lv-page {
  position: relative;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: #05070b;
  color: #eef4ff;
}
.lv-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.55;
  transform: scale(1.04);
}
.lv-bg-mask {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(4, 7, 12, 0.94) 0%, rgba(4, 7, 12, 0.72) 38%, rgba(4, 7, 12, 0.42) 62%, rgba(4, 7, 12, 0.86) 100%),
    radial-gradient(ellipse at 50% 40%, rgba(0, 0, 0, 0) 30%, rgba(2, 4, 8, 0.55) 100%);
}

/* 顶栏 */
.lv-top {
  position: absolute;
  left: calc(18px + env(safe-area-inset-left, 0px));
  right: calc(18px + env(safe-area-inset-right, 0px));
  top: calc(10px + env(safe-area-inset-top, 0px));
  display: flex;
  align-items: center;
  justify-content: space-between;
  z-index: 3;
}
.lv-back {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 32px;
  padding: 0 12px 0 8px;
  background: rgba(10, 15, 24, 0.72);
  border: 1px solid rgba(150, 200, 255, 0.34);
  color: #dceaff;
  font-size: 13px;
  font-weight: 700;
  clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
}
.lv-back .chev { font-size: 18px; line-height: 1; margin-top: -2px; }
.tap { opacity: 0.75; }
.lv-heading { display: flex; align-items: baseline; gap: 10px; }
.lv-title { font-size: 18px; font-weight: 900; font-style: italic; letter-spacing: 3px; color: #fff; }
.lv-sub { font-size: 10px; letter-spacing: 2px; color: #7e8ea9; }
.lv-top-right { display: flex; align-items: center; gap: 10px; }
.lv-reward {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 14px;
  background: linear-gradient(160deg, rgba(255, 138, 60, 0.92), rgba(255, 90, 31, 0.92));
  border: 1px solid rgba(255, 220, 180, 0.55);
  clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
}
.lv-reward .rw-main { font-size: 12px; font-weight: 900; font-style: italic; color: #fff; letter-spacing: 0.5px; line-height: 1.15; }
.lv-reward .rw-sub { font-size: 9px; color: rgba(255, 255, 255, 0.86); line-height: 1.1; }
.lv-main.with-ad { bottom: calc(66px + env(safe-area-inset-bottom, 0px)); }

/* 底部 Banner：App 端 <ad> 是原生组件，层级高于页面内容，必须给主区留出高度 */
.lv-ad {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  min-height: 54px;
  z-index: 4;
  background: rgba(5, 7, 11, 0.92);
  border-top: 1px solid rgba(150, 200, 255, 0.18);
}
.lv-wallet {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 14px;
  background: rgba(10, 15, 24, 0.72);
  border: 1px solid rgba(255, 209, 102, 0.36);
  clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
}
.lv-wallet .coin {
  width: 13px; height: 13px; border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #fff3c4, #ffd166 45%, #b67a12 100%);
  box-shadow: 0 0 8px rgba(255, 209, 102, 0.55);
}
.wallet-num { font-size: 14px; font-weight: 800; color: #ffd166; font-variant-numeric: tabular-nums; }

/* 主区 */
.lv-main {
  position: absolute;
  left: calc(20px + env(safe-area-inset-left, 0px));
  right: calc(20px + env(safe-area-inset-right, 0px));
  top: calc(52px + env(safe-area-inset-top, 0px));
  bottom: calc(12px + env(safe-area-inset-bottom, 0px));
  display: flex;
  gap: 16px;
  z-index: 2;
}
.lv-hero {
  flex: 1 1 48%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 10px 18px 10px 6px;
}
.hero-badges { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.badge {
  font-size: 10px; font-weight: 800; letter-spacing: 1.2px;
  padding: 3px 9px; border: 1px solid rgba(150, 190, 235, 0.35); color: #cfe2ff;
  background: rgba(8, 12, 20, 0.6);
}
.badge.idx { background: linear-gradient(135deg, #ff8a3c, #ff5a1f); color: #1a0a02; border-color: transparent; font-style: italic; }
.hero-name {
  margin-top: 8px;
  font-size: clamp(26px, 5.6vh, 46px);
  font-weight: 900;
  font-style: italic;
  letter-spacing: 2px;
  line-height: 1.05;
  color: #ffffff;
  text-shadow: 0 4px 22px rgba(0, 0, 0, 0.65), 0 0 30px rgba(255, 120, 50, 0.25);
}
.hero-tag {
  margin-top: 6px;
  font-size: clamp(10px, 1.65vh, 12px);
  line-height: 1.5;
  color: #b9c8de;
  max-width: 96%;
}
.hero-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: clamp(8px, 1.8vh, 14px);
}
.cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 5px 12px;
  min-width: 74px;
  background: rgba(8, 12, 20, 0.66);
  border: 1px solid rgba(140, 180, 230, 0.16);
  border-left: 2px solid rgba(255, 130, 60, 0.75);
}
.cell.wide { min-width: 132px; }
.cell .k { font-size: 10px; color: #7e8ea9; letter-spacing: 0.5px; }
.cell .v { font-size: clamp(12px, 2vh, 15px); font-weight: 800; color: #eef4ff; font-variant-numeric: tabular-nums; }
.cell .v.gold { color: #ffd166; }
.hero-best {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: clamp(8px, 1.8vh, 14px);
}
.best-l { display: flex; align-items: baseline; gap: 8px; }
.best-l .k { font-size: 10px; color: #7e8ea9; letter-spacing: 1px; }
.best-val { font-size: clamp(16px, 2.8vh, 22px); font-weight: 900; color: #ffd166; font-variant-numeric: tabular-nums; letter-spacing: 1px; }
.best-none { font-size: 11px; color: #6f7f99; }
.rank-badge {
  width: clamp(26px, 4.4vh, 34px); height: clamp(26px, 4.4vh, 34px);
  display: flex; align-items: center; justify-content: center;
  font-size: clamp(15px, 2.6vh, 20px); font-weight: 900; font-style: italic;
  border-radius: 50%; border: 2px solid #9fb2cf; color: #e8f4ff; background: rgba(16, 26, 44, 0.9);
}
.rank-badge.r-S { color: #1a1200; background: linear-gradient(160deg, #ffe08a, #ffb62e); border-color: #fff0c2; box-shadow: 0 0 16px rgba(255, 196, 60, 0.55); }
.rank-badge.r-A { color: #041520; background: linear-gradient(160deg, #8fe6ff, #2db8f0); border-color: #c9f2ff; }
.rank-badge.r-B { color: #1b0d02; background: linear-gradient(160deg, #ffc293, #ff8a3c); border-color: #ffe0c6; }
.rank-badge.r-C { color: #dbe6f7; background: rgba(60, 74, 96, 0.9); border-color: #9fb2cf; }
.hero-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: clamp(10px, 2.2vh, 18px);
  flex-wrap: wrap;
}
.btn-start {
  display: flex;
  flex-direction: row;
  align-items: center;
  align-items: center;
  gap: 10px;
  height: clamp(38px, 7vh, 54px);
  padding: 0 clamp(18px, 3vw, 32px);
  margin: 0;
  border: none;
  border-radius: 0;
  background: linear-gradient(135deg, #ff8a3c 0%, #ff5a1f 45%, #ff2d55 100%);
  color: #1a0a02;
  clip-path: polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%);
  box-shadow: 0 8px 26px rgba(255, 80, 40, 0.35);
  line-height: 1;
}
.btn-start::after { border: none; }
.btn-main { font-size: clamp(14px, 2.4vh, 19px); font-weight: 900; font-style: italic; letter-spacing: 2px; }
.btn-en { font-size: clamp(8px, 1.3vh, 10px); font-weight: 800; letter-spacing: 1.5px; opacity: 0.7; }
.btn-start.locked {
  background: rgba(28, 36, 50, 0.92);
  color: #8394ae;
  box-shadow: inset 0 0 0 1px rgba(140, 170, 210, 0.3);
}
.btn-hover { opacity: 0.86; transform: scale(0.97); }
.lock-hint { font-size: clamp(9px, 1.4vh, 11px); color: #8b9ab3; letter-spacing: 0.5px; }

/* 右侧赛道列表 */
.lv-rail {
  flex: 1 1 42%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: clamp(5px, 1.1vh, 9px);
}
.lv-tab {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: clamp(46px, 12.5vh, 78px);
  padding: 0 12px 0 0;
  overflow: hidden;
  background: rgba(8, 12, 20, 0.62);
  border: 1px solid rgba(140, 180, 230, 0.16);
  border-left: 3px solid rgba(140, 180, 230, 0.22);
  transition: border-color 0.12s ease, background 0.12s ease;
}
.lv-tab.active {
  border-color: rgba(255, 150, 80, 0.72);
  border-left-color: #ff6a2a;
  background: rgba(28, 18, 12, 0.72);
  box-shadow: 0 0 20px rgba(255, 106, 42, 0.16);
}
.tab-hover { opacity: 0.85; }
.tab-img { width: 34%; height: 100%; flex: 0 0 34%; }
.tab-shade {
  position: absolute; left: 0; top: 0; bottom: 0; width: 34%;
  background: linear-gradient(90deg, rgba(4, 8, 14, 0.05), rgba(4, 8, 14, 0.55));
}
.lv-tab.locked .tab-img { filter: grayscale(0.85); opacity: 0.45; }
.lv-tab.locked .tab-name { color: #a9b6ca; }
.tab-no {
  position: absolute; left: 8px; top: 6px;
  font-size: 11px; font-weight: 900; font-style: italic; color: #fff;
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.9);
}
.tab-info { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.tab-name { font-size: clamp(12px, 2.1vh, 16px); font-weight: 800; font-style: italic; letter-spacing: 0.5px; color: #fff; }
.tab-tag { font-size: clamp(8px, 1.35vh, 10px); color: #8b9ab3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tab-right { display: flex; flex-direction: column; align-items: flex-end; gap: 1px; flex: 0 0 auto; }
.tab-rank {
  width: clamp(20px, 3.4vh, 26px); height: clamp(20px, 3.4vh, 26px);
  line-height: 1;
  display: flex; align-items: center; justify-content: center;
  border-radius: 50%; font-size: clamp(11px, 1.9vh, 14px); font-weight: 900; font-style: italic;
  border: 1px solid #9fb2cf;
}
.tab-rank.r-S { color: #1a1200; background: linear-gradient(160deg, #ffe08a, #ffb62e); border-color: #fff0c2; }
.tab-rank.r-A { color: #041520; background: linear-gradient(160deg, #8fe6ff, #2db8f0); border-color: #c9f2ff; }
.tab-rank.r-B { color: #1b0d02; background: linear-gradient(160deg, #ffc293, #ff8a3c); border-color: #ffe0c6; }
.tab-rank.r-C { color: #dbe6f7; background: rgba(60, 74, 96, 0.9); border-color: #9fb2cf; }
.tab-locked { font-size: clamp(8px, 1.25vh, 10px); color: #ff8a8a; letter-spacing: 0.5px; }
.tab-open { font-size: clamp(8px, 1.25vh, 10px); color: #58e08a; letter-spacing: 0.5px; }
.tab-best { font-size: clamp(9px, 1.4vh, 11px); color: #ffd166; font-variant-numeric: tabular-nums; }

@media (max-height: 430px) {
  .lv-top { top: calc(6px + env(safe-area-inset-top, 0px)); }
  .lv-main { top: calc(44px + env(safe-area-inset-top, 0px)); gap: 10px; }
  .lv-hero { padding: 4px 10px 4px 2px; }
  .hero-tag { display: none; }
  .hero-name { margin-top: 4px; }
  .cell { padding: 3px 8px; min-width: 64px; }
  .cell.wide { min-width: 112px; }
  .hero-grid { margin-top: 5px; gap: 4px; }
  .hero-best { margin-top: 5px; }
  .hero-actions { margin-top: 6px; }
  .lv-rail { gap: 4px; }
  .lv-tab { padding-right: 8px; gap: 7px; }
}
</style>
