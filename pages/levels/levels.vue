<template>
  <view class="page">
    <view class="topbar">
      <view class="back" hover-class="back-hover" @click="goBack">
        <text class="back-arrow">‹</text>
        <text class="back-text">返回</text>
      </view>
      <view class="topbar-title">
        <text class="topbar-main">关卡选择</text>
        <text class="topbar-sub">阶段 4 已开放全部 5 个关卡：基础驾驶 + A/B/C/D 四种玩法</text>
      </view>
    </view>

    <scroll-view class="cards-scroll" scroll-x :show-scrollbar="false">
      <view class="cards">
        <view
          v-for="lv in levels"
          :key="lv.id"
          class="card"
          :class="{ locked: !lv.playable }"
          hover-class="card-hover"
          @click="onPick(lv)"
        >
          <view class="card-top">
            <text class="card-index">{{ lv.index }}</text>
            <text class="card-tag" :class="{ open: lv.playable }">{{ lv.tag }}</text>
          </view>
          <text class="card-name">{{ lv.name }}</text>
          <text class="card-desc">{{ lv.desc }}</text>
          <view class="card-foot">
            <text v-if="lv.playable" class="best">最佳 {{ bestOf(lv.id) }}</text>
            <text v-else class="locked-text">敬请期待</text>
          </view>
        </view>
      </view>
    </scroll-view>
  </view>
</template>

<script>
// 关卡入口：5 个关卡全部可玩（基础驾驶 + A 特技飞车 / B 障碍挑战 / C 公路竞速 / D 物理挑战）
const BEST_KEY_PREFIX = 'er_best_'

export default {
  data() {
    return {
      levels: [
        {
          id: 'coast-straight',
          index: 1,
          name: '海景直道',
          tag: '基础驾驶',
          desc: '高架海岸直道，掌握加速、刹车、转向与双视角，冲线计时评级',
          playable: true
        },
        {
          id: 'stunt-skyway',
          index: 2,
          name: '云端回环',
          tag: 'A 特技飞车',
          desc: '高空悬浮赛道、螺旋环塔、巨型跳台与空中金币，落地检查点计时',
          playable: true
        },
        {
          id: 'obstacle-foundry',
          index: 3,
          name: '钢构回廊',
          tag: 'B 障碍挑战',
          desc: '旋转巨锤、移动挡板、断裂道路与移动平台，限时通过',
          playable: true
        },
        {
          id: 'highway-riviera',
          index: 4,
          name: '山海长路',
          tag: 'C 公路竞速',
          desc: '城市高速、盘山弯道与沿海公路，避让车流、刹车加转向漂移超车',
          playable: true
        },
        {
          id: 'physics-canyon',
          index: 5,
          name: '峡谷试炼',
          tag: 'D 物理挑战',
          desc: '陡坡、下行惯性、平衡桥、狭窄道路、跳跃与坡道冲刺，躲开路障桶',
          playable: true
        }
      ]
    }
  },
  methods: {
    bestOf(levelId) {
      try {
        const t = Number(uni.getStorageSync(BEST_KEY_PREFIX + levelId))
        return t > 0 ? this.formatTime(t) : '--'
      } catch (err) {
        return '--'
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
    onPick(lv) {
      if (!lv.playable) {
        uni.showToast({ title: '「' + lv.name + '」敬请期待', icon: 'none' })
        return
      }
      uni.navigateTo({
        url: '/pages/game/game?level=' + lv.index,
        fail: (err) => {
          console.error('[levels] 打开游戏页失败', err)
          uni.showToast({ title: '无法进入关卡', icon: 'none' })
        }
      })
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

.cards-scroll {
  flex: 1;
  margin-top: 12px;
  width: 100%;
}

.cards {
  display: flex;
  flex-direction: row;
  align-items: stretch;
  gap: 12px;
  padding: 2px 2px 10px;
}

.card {
  flex: 0 0 auto;
  width: 208px;
  display: flex;
  flex-direction: column;
  padding: 12px 14px;
  border-radius: 12px;
  background: rgba(13, 22, 40, 0.92);
  border: 1px solid rgba(111, 211, 255, 0.35);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.35);
}

.card-hover {
  background: rgba(24, 42, 72, 0.95);
}

.card.locked {
  opacity: 0.6;
  border-color: rgba(125, 138, 168, 0.28);
}

.card-top {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}

.card-index {
  font-size: 22px;
  font-weight: 800;
  font-style: italic;
  color: #ff9a5a;
  line-height: 1;
}

.card-tag {
  font-size: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  color: #9fb2cf;
  border: 1px solid rgba(159, 178, 207, 0.35);
}

.card-tag.open {
  color: #7dffb0;
  border-color: rgba(88, 224, 138, 0.5);
  background: rgba(30, 80, 52, 0.35);
}

.card-name {
  margin-top: 10px;
  font-size: 17px;
  font-weight: 700;
  color: #f0f6ff;
}

.card-desc {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: #8ea1c0;
  flex: 1;
}

.card-foot {
  margin-top: 8px;
  display: flex;
  flex-direction: row;
  align-items: center;
}

.best {
  font-size: 12px;
  color: #ffd166;
  font-variant-numeric: tabular-nums;
}

.locked-text {
  font-size: 12px;
  color: #7d8aa8;
}
</style>
