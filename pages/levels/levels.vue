<template>
  <view class="er-screen lv-page" :class="{ touring: large }">
    <image class="lv-bg" :src="cur.preview" mode="aspectFill" />
    <view class="lv-bg-mask" />
    <view class="er-bar">
      <view class="er-back lv-back" role="button" aria-label="返回主菜单" hover-class="er-press" @click="goBack" />
      <text class="er-title">赛事选择</text>
      <view class="series">
        <view id="large-series" role="button" :class="{ chosen:large }" @click="changeSeries(true)">长途挑战</view>
        <view id="classic-series" role="button" :class="{ chosen:!large }" @click="changeSeries(false)">经典闯关</view>
      </view>
      <view class="lv-top-right">
        <view v-if="adOn" id="btn-watch-ad" class="lv-reward" hover-class="er-press" @click="watchAd">
          <text>看广告 +{{ rewardCoins }}</text>
          <text>今日剩 {{ rewardLeft }} 次</text>
        </view>
        <view class="lv-wallet">
          <view class="coin"><view class="er-mark" /></view>
          <text>{{ progress.coins }}</text>
        </view>
      </view>
    </view>

    <view class="lv-main" :class="{ 'with-ad': adOn && bannerAdpid }">
      <view class="lv-hero">
        <view class="event-label">
          <view class="er-mark" /><text class="stage">{{ large ? cur.english : "STAGE 0" + cur.index }}</text>
          <text class="type">{{ cur.tag }}</text>
        </view>
        <text class="hero-name">{{ cur.name }}</text>
        <text class="hero-tag">{{ cur.tagline }}</text>
        <view v-if="large" class="features">
          <text v-for="v in cur.tags" :key="v">{{ v }}</text>
        </view>
        <view v-if="large" class="tour-metrics">
          <view class="distance">{{ cur.km }}<text>km</text></view>
          <view class="tour-data">
            <text>{{ cur.zones }} 个区域 · {{ cur.forks }} 条支线</text>
            <text>{{ cur.checkpoints }} 门 · 限时 {{ cur.timeLimit / 60 }} 分钟</text>
          </view>
        </view>
        <image v-if="large" class="course-trace" :src="cur.trace" mode="aspectFit" />
        <view v-else class="hero-grid">
          <view class="cell"><text>时限</text><text class="value">{{ cur.timeLimit }}s</text></view>
          <view class="cell"><text>跌落上限</text><text class="value">{{ cur.maxFalls }}</text></view>
          <view class="cell"><text>赛道金币</text><text class="value gold">{{ cur.coins }}</text></view>
        </view>
        <view class="targets">
          <text>目标用时</text>
          <view v-for="rank in ['S', 'A', 'B']" :key="rank" class="target">
            <text class="grade">{{ rank }}</text><text>{{ large ? fmt(cur['rank'+rank]).slice(0,5) : cur['rank'+rank]+'s' }}</text>
          </view>
        </view>
        <view class="hero-best">
          <text>个人纪录</text>
          <text v-if="cur.best > 0" class="record">{{ bestText }}</text>
          <text v-else>暂无纪录</text>
          <text v-if="cur.rank" class="grade">{{ cur.rank }}</text>
        </view>
        <view
          class="btn-start"
          :class="{ locked: !cur.unlocked }"
          :id="cur.unlocked ? 'btn-start-level' : 'btn-locked-level'"
          role="button"
          hover-class="er-press"
          @click="startCur"
        >
          <template v-if="cur.unlocked"><text>{{ launching ? '正在载入' : '开始比赛' }}</text><view class="next" /></template>
          <template v-else><view class="padlock" /><text>通关「{{ cur.prevName }}」后解锁</text></template>
        </view>
      </view>

      <view class="lv-rail">
        <view
          v-for="lv in levels"
          :key="lv.id"
          class="lv-tab"
          :class="{ active: lv.id === selectedId, locked: !lv.unlocked }"
          :data-id="lv.id"
          role="button"
          :aria-label="lv.name + (lv.unlocked ? '，可挑战' : '，未解锁')"
          hover-class="er-press"
          @click="select(lv)"
        >
          <image v-if="large" class="preview" :src="lv.preview" mode="aspectFill" />
          <text v-else class="tab-no">0{{ lv.index }}</text>
          <view class="tab-info">
            <text class="tab-name">{{ lv.name }}</text>
            <text v-if="large" class="tab-distance">{{ lv.km }} km</text>
            <view class="difficulty">
              <text>难度</text>
              <view v-for="n in 5" :key="n" class="meter" :class="{ lit: lv.stars >= n }" />
            </view>
          </view>
          <view v-if="!lv.unlocked" class="padlock" />
          <text v-else-if="large && !lv.rank" class="available">已开放</text>
          <text v-else-if="lv.rank" class="grade">{{ lv.rank }}</text>
          <view v-else class="next" />
        </view>
      </view>
    </view>

    <view v-if="adOn && bannerAdpid" class="lv-ad">
      <ad style="width: 100%" :adpid="bannerAdpid" @error="onBannerError"></ad>
    </view>
  </view>
</template>

<script>
// Same driving renderer and GT as in-game. See game-engine/scripts/photography.mjs.
import { LARGE_MAPS } from '../../common/mapCatalog.js'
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
    tagline: '沿海湾直道加速，穿过四道检查门，在隧道前冲线。',
    timeLimit: 55,
    maxFalls: 5,
    coins: 12,
    rankS: 22,
    rankA: 26,
    rankB: 33,
    preview: '/static/er008/events/1.jpg'
  },
  {
    id: 'stunt-skyway',
    index: 2,
    name: '云端回环',
    tag: '特技飞车',
    stars: 4,
    tagline: '越过跳台，收住方向，沿空中回环向上攀升。',
    timeLimit: 75,
    maxFalls: 5,
    coins: 28,
    rankS: 43,
    rankA: 52,
    rankB: 66,
    preview: '/static/er008/events/2.jpg'
  },
  {
    id: 'obstacle-foundry',
    index: 3,
    name: '钢构回廊',
    tag: '障碍挑战',
    stars: 4,
    tagline: '观察巨锤和挡板的间隙，避开断桥，驶上移动平台。',
    timeLimit: 45,
    maxFalls: 3,
    coins: 18,
    rankS: 19,
    rankA: 23,
    rankB: 30,
    preview: '/static/er008/events/3.jpg'
  },
  {
    id: 'highway-riviera',
    index: 4,
    name: '山海长路',
    tag: '公路竞速',
    stars: 3,
    tagline: '从城市高速驶入沿海山路，穿过车流，漂移过弯。',
    timeLimit: 70,
    maxFalls: 5,
    coins: 18,
    rankS: 42,
    rankA: 50,
    rankB: 62,
    preview: '/static/er008/events/4.jpg'
  },
  {
    id: 'physics-canyon',
    index: 5,
    name: '峡谷试炼',
    tag: '物理挑战',
    stars: 4,
    tagline: '借下坡攒足速度，稳过窄桥，在断崖前起跳。',
    timeLimit: 58,
    maxFalls: 4,
    coins: 15,
    rankS: 25,
    rankA: 30,
    rankB: 38,
    preview: '/static/er008/events/5.jpg'
  }
]

export default {
  data() {
    return {
      progress: { coins: 0, cleared: {} },
      selectedId: 'sky-ring',
      large: true,
      launching: false,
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
    this.launching = false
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
      const catalog = this.large ? LARGE_MAPS : META
      const list = catalog.map((m, i) => {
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
          unlocked: levelUnlocked(m.index, p),
          rank: rec && rec.rank ? rec.rank : null,
          best,
          prevName: i > 0 ? catalog[i - 1].name : ''
        }
      })
      this.levels = list
      if (!list.some((l) => l.id === this.selectedId)) this.selectedId = list[0].id
    },
    changeSeries(large) {
      if (this.launching || this.large === large) return
      this.large = large
      this.refresh()
    },
    select(lv) {
      if (this.launching) return
      this.selectedId = lv.id
    },
    fmt(seconds) {
      const t = Number(seconds)
      if (!(t > 0)) return '--'
      // Records are stored to two decimals. Convert once, including values like 18.99.
      const ticks = Math.round(t * 100)
      const m = Math.floor(ticks / 6000)
      const s = Math.floor(ticks / 100) % 60
      const cs = ticks % 100
      const pad = (n) => (n < 10 ? '0' + n : String(n))
      return pad(m) + ':' + pad(s) + '.' + pad(cs)
    },
    startCur() {
      const lv = this.cur
      if (!lv || this.launching) return
      if (!lv.unlocked) {
        uni.showToast({ title: '未解锁：先通关「' + lv.prevName + '」', icon: 'none' })
        return
      }
      this.launching = true
      uni.navigateTo({
        url: '/pages/game/game?level=' + lv.id,
        fail: (err) => {
          this.launching = false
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
.lv-bg, .lv-bg-mask { position: absolute; inset: 0; width: 100%; height: 100%; }
.lv-bg-mask {
  background:
    linear-gradient(90deg, #050b15f5 1%, #07101eda 19%, #07101ea6 28%, #0a111a1a 39%, #050a1000 63%, #060b13ad 84%, #060b13eb),
    linear-gradient(180deg, #060c17a1, transparent 32%, transparent 66%, #050a14ab);
}
.lv-top-right, .lv-wallet, .hero-best, .targets, .target, .event-label, .difficulty, .lv-tab, .btn-start {
  display: flex;
  align-items: center;
}
.lv-top-right { margin-left: auto; gap: 2vw; }
.lv-wallet { gap: .44em; font: italic 800 clamp(19px, 3.1vh, 40px)/1.23 var(--figure); }
.coin {
  display: grid;
  place-items: center;
  width: 1em;
  height: 1em;
  border-radius: 50%;
  background: #b96a16;
  border: .102em solid #ffd273;
  box-shadow: inset 0 0 0 1px #834111;
}
.coin .er-mark { font-size: .57em; margin: 0 .63em 0 0; height: .66em; color: #ffe5a0; }
.lv-reward { display: grid; background: #b53310; font-size: var(--small); padding: .35em 1em; }
.lv-main {
  position: absolute;
  left: var(--edge-l);
  right: var(--edge-r);
  top: calc(var(--edge-t) + var(--nav-h) + 2vh);
  bottom: var(--edge-b);
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.lv-main.with-ad { bottom: calc(58px + env(safe-area-inset-bottom, 0px)); }
.lv-ad { position: absolute; bottom: env(safe-area-inset-bottom, 0px); left: 0; right: 0; min-height: 54px; }
.lv-hero {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  width: min(27vw, 49vh);
  min-width: 178px;
  max-height: 100%;
  overflow-y: auto;
  scrollbar-width: none;
  font-size: var(--label);
  line-height: 1.3;
  padding: .5vh .7vw .5vh 0;
}
.lv-hero > * { flex-shrink: 0; }
.event-label { font-size: clamp(16px, 3vh, 39px); }
.stage, .target, .record, .grade, .value, .tab-no { font: italic 800 1em/1 var(--figure); }
.stage { letter-spacing: .045em; }
.type { font-size: var(--small); color: #d8dee6; margin-left: 1em; letter-spacing: .12em; }
.hero-name {
  align-self: flex-start;
  margin: 1.1vh 0 1.2vh;
  font: 900 min(5.02vw, 9.25vh)/1.25 var(--heading);
  letter-spacing: -.04em;
  transform: skew(-9deg);
  transform-origin: bottom left;
}
.hero-tag { color: #e1e4eb; font-size: var(--small); line-height: 1.65; }
.hero-grid { display: grid; grid-template-columns: .88fr 1.18fr 1.15fr; margin-top: 5vh; }
.cell { display: grid; gap: .95vh; color: var(--muted); font-size: var(--small); white-space: nowrap; }
.cell + .cell { padding-left: 1.35vw; border-left: 1px solid #ffffff3b; }
.value { font-size: clamp(22px, 5.3vh, 78px); color: white; }
.gold { color: #ffd782; }
.targets, .hero-best {
  margin-top: 3vh;
  padding-top: 2vh;
  border-top: 1px solid #ffffff34;
  font-size: var(--small);
  color: var(--muted);
  justify-content: space-between;
}
.target, .record, .grade { color: white; font-size: clamp(16px, 3vh, 39px); gap: .3em; }
.grade { color: #ff8853; }
.target .grade { font-size: inherit; }
.hero-best { margin-top: 2.3vh; justify-content: flex-start; gap: 1em; min-height: 5.1vh; }
.hero-best > text:nth-child(2) { margin-left: auto; }
.btn-start {
  background: var(--accent);
  cursor: pointer;
  justify-content: center;
  gap: 2vw;
  height: clamp(43px, 9vh, 110px);
  margin-top: 6.4vh;
  clip-path: polygon(0 0, 100% 0, 100% 76%, 94% 100%, 0 100%);
  font: 900 clamp(16px, 3.07vh, 42px)/1 var(--heading);
}
.btn-start:not(.locked) text { transform: skew(-8deg); letter-spacing: .06em; }
.btn-start.locked { font: 700 var(--small)/1.3 sans-serif; gap: .8em; background: #313c4c; }
.next { width: .52em; height: .52em; transform: rotate(45deg); border: solid; border-width: .1em .1em 0 0; }
.padlock { position: relative; width: .92em; height: .73em; margin-top: .3em; border: .13em solid; border-radius: .1em; }
.padlock::before {
  content: "";
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  height: .38em;
  width: .39em;
  border: solid;
  border-width: .13em .13em 0;
  border-radius: .4em .4em 0 0;
  bottom: 100%;
}
.lv-rail {
  display: grid;
  grid-template-rows: repeat(5, minmax(0, 1fr));
  gap: .75vh;
  width: min(23.5vw, 44vh);
  min-width: 155px;
  height: min(100%, 68vh);
}
.lv-tab {
  cursor: pointer;
  background: #0f1926cb;
  color: #e2e8ef;
  padding: 0 1.65vw;
  gap: 1.5vw;
  border-left: .28vw solid transparent;
  font-size: var(--label);
}
.lv-tab.active { border-color: var(--accent); background: #f4f6fa; color: #0e1621; }
.tab-no { font-size: clamp(21px, 5vh, 68px); color: #98a5b7; }
.active .tab-no { color: #e0451b; }
.tab-info { display: grid; gap: .7vh; margin-right: auto; }
.tab-name { font: 900 clamp(14px, min(1.66vw, 2.9vh), 34px)/1.3 var(--heading); transform: skew(-7deg); }
.difficulty { font-size: var(--small); gap: 3px; color: #aab6c9; }
.difficulty text { margin-right: .4em; }
.active .difficulty { color: #4b5563; }
.meter { background: currentColor; width: 1.03em; height: .45em; opacity: .32; transform: skew(-22deg); }
.meter.lit { opacity: 1; }
.active .meter.lit { background: #f75428; }
.active .grade { color: #dc3811; }
@media (max-height: 540px), (max-width: 860px) {
  .lv-main { top: calc(var(--edge-t) + var(--nav-h) + 1vh); }
  .lv-hero { width: min(28vw, 56vh); }
  .hero-name { font-size: min(5vw, 9vh); margin: .6vh 0; }
  .hero-grid { margin-top: 3vh; }
  .targets, .hero-best { margin-top: 1.9vh; padding-top: 1.6vh; }
  .btn-start { margin-top: 3.5vh; }
  .lv-rail { height: min(100%, 73vh); width: min(25vw, 51vh); }
  .lv-tab { padding: 0 1.4vw; }
  .tab-info { gap: .3vh; }
  .difficulty { font-size: 10px; }
  .meter { width: .85em; }
  .hero-tag { display: none; }
}
@media (max-aspect-ratio: 8/5) {
  .lv-hero { width: 25vw; }
  .lv-tab { gap: 1.2vw; padding: 0 1.15vw; }
  .lv-rail { width: 24vw; }
  .difficulty { font-size: clamp(10px, 1.12vw, 16px); }
}
@media (max-height: 360px) {
  .hero-grid { margin-top: 1.8vh; }
  .hero-name { margin: .4vh 0; }
  .targets, .hero-best { margin-top: 1.6vh; padding-top: 1.2vh; }
  .btn-start { margin-top: 2.7vh; height: 40px; }
  .lv-tab { gap: 1.4vw; }
}
.with-ad .hero-tag { display: none; }
@media (max-height: 460px) {
  .with-ad .hero-best, .with-ad .difficulty { display: none; }
  .with-ad .hero-grid, .with-ad .targets, .with-ad .btn-start { margin-top: 1vh; }
}
.series, .series > view, .features, .tour-metrics { display:flex; align-items:center; }
.series { margin-left:3vw; gap:2.25vw; height:100%; }
.series > view {
  height:100%; font-weight:800; line-height:1.2; font-size:var(--label); padding:0 .3em;
  opacity:.71; cursor:pointer; border-bottom:.26em solid transparent;
}
.series > .chosen { border-color:var(--accent); opacity:1; }
.touring .lv-hero { width:min(30vw,54vh); }
.touring .hero-name { margin:.7vh 0; }
.touring .hero-tag { display:none; }
.features { gap:1.45em; font-size:var(--small); font-weight:600; color:#e1e8f2; }
.features > text + text { position:relative; }
.features > text + text::before { content:""; position:absolute; left:-.85em; top:.2em; background:#ff743d; width:2px; height:1em; transform:skew(-21deg); }
.tour-metrics { margin:4.8vh 0 1vh; gap:1.6vw; }
.distance { display:flex; align-items:baseline; gap:.12em; flex:none; white-space:nowrap; font:italic 800 clamp(32px,min(4vw,7.5vh),92px)/1.1 var(--figure); }
.distance text { font-size:.46em; }
.tour-data { display:grid; flex:none; gap:.3em; font-size:var(--small); color:#dce3ef; white-space:nowrap; }
.course-trace { display:block; width:94%; height:9vh; margin:0 0 .5vh; }
.touring .targets { margin:0; }
.touring .btn-start { margin-top:3.3vh; }
.touring .lv-rail { width:min(27.7vw,53vh); height:50vh; grid-template-rows:repeat(3,minmax(0,1fr)); gap:1.1vh; }
.touring .lv-tab { gap:1.13vw; padding:0 1.35vw 0 0; border-left-width:.38vw; position:relative; }
.touring .preview { height:100%; width:34%; }
.touring .tab-name { font-size:clamp(15px,min(1.85vw,3.2vh),36px); }
.tab-distance { font:italic 800 clamp(16px,min(1.5vw,2.8vh),31px)/1 var(--figure); }
.available { font-size:var(--small); opacity:.84; }
.touring .difficulty { font-size:clamp(9px,1.32vh,14px); }
@media (max-height:540px), (max-width:920px) {
  .touring .lv-rail { width:29vw; height:60vh; }
  .touring .lv-tab { padding-right:1vw; }
  .touring .preview { width:29%; }
  .touring .lv-hero { width:max(31vw,212px); }
  .tour-metrics { gap:1.3vw; margin:2.5vh 0 .5vh; }
  .tour-data { font-size:10px; white-space:nowrap; }
  .touring .btn-start { margin-top:2.4vh; }
  .touring .targets { display:none; }
  .touring .tab-name { font-size:clamp(14px,1.9vw,20px); }
  .touring .hero-best { margin-top:.85vh; }
  .touring .difficulty text { display:none; }
  .touring .available { white-space:nowrap; }
  .course-trace { height:10vh; }
  .touring .tab-info { gap:.75vh; }
  .series > view { font-size:12px; }
}
@media (max-width:740px), (max-height:350px) {
  .touring .lv-rail{width:max(28vw,156px);}
  .touring .lv-hero{width:205px;}
  .touring .tour-metrics{margin-top:1.9vh;}
  .course-trace { height:8vh; }
  .touring .distance {font-size:29px;}
  .touring .preview{width:25%;}
  .touring .available{font-size:10px;}
  .touring .tab-distance{font-size:14px;}
}
.with-ad .course-trace { display:none; }
</style>
