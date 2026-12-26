<template>
  <view class="page">
    <view class="topbar">
      <view class="back" hover-class="back-hover" @click="goBack">
        <text class="back-arrow">‹</text>
        <text class="back-text">返回</text>
      </view>
      <view class="topbar-title">
        <text class="topbar-main">车库改装</text>
        <text class="topbar-sub">金币来自赛道收集与评级奖励（失败不计）；改装后下一次进入关卡生效</text>
      </view>
      <view class="wallet">
        <text class="wallet-label">金币</text>
        <text class="wallet-value" id="garage-coins">{{ progress.coins }}</text>
      </view>
    </view>

    <scroll-view class="garage-scroll" scroll-y :show-scrollbar="false">
      <view class="section-title">车辆（{{ cars.length }} 辆）</view>
      <view class="cars">
        <view
          v-for="c in cars"
          :key="c.id"
          class="car-card"
          :class="{ current: c.owned && c.id === progress.car, locked: !c.owned }"
        >
          <view class="car-head">
            <view class="swatch" :style="{ background: c.color }"></view>
            <view class="car-title">
              <text class="car-name">{{ c.name }}</text>
              <text class="car-tag">{{ c.tag }}{{ c.owned && c.id === progress.car ? ' · 出战中' : '' }}</text>
            </view>
          </view>
          <text class="car-desc">{{ c.desc }}</text>
          <view class="stats">
            <view class="stat-row"><text class="stat-k">极速</text><text class="stat-v">{{ c.kmh }} km/h</text></view>
            <view class="stat-row"><text class="stat-k">0-100</text><text class="stat-v">{{ c.s100 }} s</text></view>
            <view class="stat-row"><text class="stat-k">操控</text><text class="stat-v">{{ c.grip }} m/s²</text></view>
            <view class="stat-row"><text class="stat-k">制动</text><text class="stat-v">{{ c.brake }} m/s²</text></view>
          </view>
          <view class="car-actions">
            <button
              v-if="!c.owned"
              class="btn-small buy"
              :class="{ disabled: progress.coins < c.price }"
              :data-action="'buy-' + c.id"
              @click="buyCar(c)"
            >购买 {{ c.price }} 金币</button>
            <button
              v-else-if="c.id === progress.car"
              class="btn-small current"
              disabled
            >出战中</button>
            <button
              v-else
              class="btn-small select"
              :data-action="'select-' + c.id"
              @click="selectCar(c)"
            >选择出战</button>
          </view>
        </view>
      </view>

      <view class="section-title">
        <text>升级 · {{ currentCar.name }}</text>
        <text class="section-sub">已升级 {{ upgradeSummary }} / {{ UPGRADE_MAX }} × 4</text>
      </view>
      <view class="upgrades">
        <view v-for="u in upgrades" :key="u.key" class="upg-row" :data-upg="u.key">
          <view class="upg-info">
            <text class="upg-name">{{ u.name }}</text>
            <text class="upg-desc">{{ u.desc }}</text>
          </view>
          <view class="dots">
            <view v-for="n in UPGRADE_MAX" :key="n" class="dot" :class="{ on: n <= u.level }"></view>
          </view>
          <button
            v-if="u.cost !== null"
            class="btn-small upg-btn"
            :class="{ disabled: progress.coins < u.cost }"
            :data-action="'upgrade-' + u.key"
            @click="upgrade(u.key)"
          >{{ u.cost }} 金币</button>
          <text v-else class="maxed">已满级</text>
        </view>
      </view>

      <text class="tip">车辆差异只在参数（极速 / 加速 / 抓地 / 制动），物理与操作完全一致；升级四项各 0–5 级，花费逐级递增（60 / 100 / 150 / 220 / 320）。</text>
    </scroll-view>
  </view>
</template>

<script>
// 车库页（阶段 6 视觉）：车辆购买 / 选择出战 + 四项升级（引擎 / 极速 / 操控 / 制动），全部读写 uni storage 的 er_progress；卡片与按钮入场动效
import {
  CARS,
  UPGRADES,
  UPGRADE_MAX,
  loadProgress,
  saveProgress,
  computeSpec,
  specKmh,
  accel100,
  upgradeCost,
  carById
} from '../../common/progress.js'

export default {
  data() {
    return {
      progress: { coins: 0, cars: ['starter'], car: 'starter', upg: { starter: [0, 0, 0, 0] }, cleared: {} },
      UPGRADE_MAX
    }
  },
  computed: {
    currentCar() {
      return carById(this.progress.car)
    },
    upgradeSummary() {
      const arr = (this.progress.upg && this.progress.upg[this.progress.car]) || [0, 0, 0, 0]
      return arr.reduce((a, b) => a + b, 0)
    },
    cars() {
      const p = this.progress
      return CARS.map((c) => {
        const upg = (p.upg && p.upg[c.id]) || [0, 0, 0, 0]
        const spec = computeSpec(c.id, upg)
        return {
          ...c,
          owned: !!p.cars && p.cars.includes(c.id),
          kmh: specKmh(spec),
          s100: accel100(spec).toFixed(1),
          grip: spec.maxLatAccel.toFixed(1),
          brake: spec.brakeDecel.toFixed(0)
        }
      })
    },
    upgrades() {
      const arr = (this.progress.upg && this.progress.upg[this.progress.car]) || [0, 0, 0, 0]
      return UPGRADES.map((u) => {
        const level = arr[u.idx] || 0
        return { ...u, level, cost: upgradeCost(level) }
      })
    }
  },
  onShow() {
    this.refresh()
  },
  methods: {
    refresh() {
      this.progress = loadProgress()
    },
    persist() {
      saveProgress(this.progress)
      // 用新对象触发模板刷新（uni-app Vue3 深拷贝后赋值最稳）
      this.progress = JSON.parse(JSON.stringify(this.progress))
    },
    buyCar(car) {
      const p = this.progress
      if (p.cars.includes(car.id)) return
      if (p.coins < car.price) {
        uni.showToast({ title: '金币不足，还差 ' + (car.price - p.coins), icon: 'none' })
        return
      }
      p.coins -= car.price
      p.cars.push(car.id)
      if (!p.upg[car.id]) p.upg[car.id] = [0, 0, 0, 0]
      p.car = car.id
      this.persist()
      uni.showToast({ title: '已购买并切换：' + car.name, icon: 'none' })
    },
    selectCar(car) {
      const p = this.progress
      if (!p.cars.includes(car.id)) return
      p.car = car.id
      this.persist()
    },
    upgrade(key) {
      const p = this.progress
      const u = UPGRADES.find((x) => x.key === key)
      if (!u) return
      const arr = (p.upg[p.car] || [0, 0, 0, 0]).slice()
      const level = arr[u.idx] || 0
      const cost = upgradeCost(level)
      if (cost === null) return
      if (p.coins < cost) {
        uni.showToast({ title: '金币不足，还差 ' + (cost - p.coins), icon: 'none' })
        return
      }
      p.coins -= cost
      arr[u.idx] = level + 1
      p.upg[p.car] = arr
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
  flex: 1;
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

.wallet {
  display: flex;
  flex-direction: row;
  align-items: baseline;
  gap: 6px;
  padding: 4px 14px;
  border-radius: 999px;
  background: rgba(12, 20, 36, 0.8);
  border: 1px solid rgba(255, 209, 102, 0.3);
}

.wallet-label {
  font-size: 12px;
  color: #8b97b3;
}

.wallet-value {
  font-size: 16px;
  font-weight: 700;
  color: #ffd166;
  font-variant-numeric: tabular-nums;
}

.garage-scroll {
  flex: 1;
  height: 0;
  margin-top: 10px;
}

.section-title {
  margin: 8px 2px 6px;
  font-size: 15px;
  font-weight: 700;
  color: #cfe2ff;
  display: flex;
  flex-direction: row;
  align-items: baseline;
  gap: 10px;
}

.section-sub {
  font-size: 12px;
  font-weight: 400;
  color: #7d8aa8;
}

.cars {
  display: flex;
  flex-direction: row;
  gap: 12px;
}

.car-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(13, 22, 40, 0.92);
  border: 1px solid rgba(111, 211, 255, 0.3);
}

.car-card.current {
  border-color: rgba(255, 154, 74, 0.85);
  box-shadow: 0 0 0 1px rgba(255, 154, 74, 0.35) inset;
}

.car-card.locked {
  opacity: 0.82;
}

.car-head {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 8px;
}

.swatch {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.35);
}

.car-title {
  display: flex;
  flex-direction: column;
}

.car-name {
  font-size: 15px;
  font-weight: 700;
  color: #f0f6ff;
}

.car-tag {
  font-size: 10px;
  color: #8ea1c0;
}

.car-desc {
  margin-top: 4px;
  font-size: 11px;
  line-height: 1.45;
  color: #8ea1c0;
  min-height: 30px;
}

.stats {
  margin-top: 4px;
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  gap: 2px 10px;
}

.stat-row {
  display: flex;
  flex-direction: row;
  gap: 4px;
  align-items: baseline;
}

.stat-k {
  font-size: 10px;
  color: #7d8aa8;
}

.stat-v {
  font-size: 11px;
  color: #dbe8ff;
  font-variant-numeric: tabular-nums;
}

.car-actions {
  margin-top: 8px;
}

.btn-small {
  height: 30px;
  line-height: 30px;
  padding: 0 12px;
  margin: 0;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 600;
  color: #1a0d04;
  background: linear-gradient(135deg, #ffb15c, #ff8a3d);
  border: none;
}

.btn-small::after {
  border: none;
}

.btn-small.disabled {
  opacity: 0.45;
}

.btn-small.current {
  background: rgba(40, 56, 82, 0.9);
  color: #9fb2cf;
}

.btn-small.select {
  background: rgba(30, 74, 120, 0.9);
  color: #bfe4ff;
  border: 1px solid rgba(111, 211, 255, 0.45);
}

.upgrades {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.upg-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 14px;
  padding: 8px 14px;
  border-radius: 10px;
  background: rgba(13, 22, 40, 0.92);
  border: 1px solid rgba(111, 211, 255, 0.26);
}

.upg-info {
  display: flex;
  flex-direction: column;
  flex: 1;
}

.upg-name {
  font-size: 14px;
  font-weight: 700;
  color: #f0f6ff;
}

.upg-desc {
  font-size: 11px;
  color: #8ea1c0;
}

.dots {
  display: flex;
  flex-direction: row;
  gap: 4px;
}

.dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: rgba(60, 78, 108, 0.9);
  border: 1px solid rgba(111, 211, 255, 0.3);
}

.dot.on {
  background: linear-gradient(135deg, #ffb15c, #ff7a2f);
  border-color: #ffd08f;
}

.upg-btn {
  min-width: 86px;
}

.maxed {
  min-width: 86px;
  text-align: center;
  font-size: 12px;
  color: #7dffb0;
}

.tip {
  display: block;
  margin: 10px 2px 14px;
  font-size: 11px;
  line-height: 1.6;
  color: #6b7894;
}

/* 阶段 6：车库卡片入场 / 按压 / 色块高光 */
@keyframes er-garage-in { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
.car-card { animation: er-garage-in 0.4s ease-out both; transition: transform 0.1s ease; }
.car-card:nth-child(2) { animation-delay: 0.07s; }
.car-card:nth-child(3) { animation-delay: 0.14s; }
.car-card.current { box-shadow: 0 0 0 1px rgba(255, 154, 74, 0.55), 0 8px 26px rgba(255, 110, 40, 0.18); }
.upg-row { animation: er-garage-in 0.4s 0.18s ease-out both; }
.swatch { position: relative; overflow: hidden; }
.swatch::after { content: ''; position: absolute; inset: 0; background: linear-gradient(125deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 42%); }
.btn-small { transition: transform 0.08s ease, filter 0.12s ease; }
.btn-small:active { transform: scale(0.95); }

</style>
