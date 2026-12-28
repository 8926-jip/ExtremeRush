// 阶段 5 进度 / 车库数据（uni-app 页面共用，localhost uni storage）
// - 进度保存在 uni storage 的 er_progress：金币、已购车辆、当前出战车辆、每辆车四项升级等级、各关通关记录。
// - 车辆与升级公式是引擎 game-engine/src/vehicle/Vehicles.ts 的镜像（引擎按 query 的 car/upg 自己算一遍），
//   两处的车辆基础值与升级系数必须保持一致；改动时请同步修改两个文件。
import { LARGE_MAPS } from './mapCatalog.js'
const PROGRESS_KEY = 'er_progress'

export const UPGRADE_MAX = 5
export const UPGRADE_COSTS = [60, 100, 150, 220, 320]

// 升级顺序与引擎 query 的 upg=a,b,c,d 一致：引擎、极速、操控、制动
export const UPGRADES = [
  { key: 'engine', idx: 0, name: '引擎', desc: '加速 +7% / 级' },
  { key: 'speed', idx: 1, name: '极速', desc: '极速 +2.5% / 级' },
  { key: 'grip', idx: 2, name: '操控', desc: '抓地 +6% / 级，高速转向更灵' },
  { key: 'brake', idx: 3, name: '制动', desc: '刹车 +7% / 级' }
]

export const CARS = [
  {
    id: 'starter',
    name: '疾风 GT',
    tag: '均衡型',
    desc: '均衡好上手，全关卡通用',
    price: 0,
    color: '#ff5a1f',
    base: { maxSpeed: 56, accel: 15.5, brakeDecel: 32, maxLatAccel: 18, steerFalloff: 0.042 }
  },
  {
    id: 'speedster',
    name: '赤焰 SR',
    tag: '极速型',
    desc: '极速更高、加速稍慢，入弯前要更早刹车',
    price: 300,
    color: '#e0243c',
    base: { maxSpeed: 62, accel: 13.8, brakeDecel: 29, maxLatAccel: 15.5, steerFalloff: 0.04 }
  },
  {
    id: 'grip',
    name: '苍蓝 RS',
    tag: '操控型',
    desc: '抓地与制动更强，弯道与窄桥更稳，极速略低',
    price: 300,
    color: '#2f8cff',
    base: { maxSpeed: 52, accel: 17, brakeDecel: 36, maxLatAccel: 22.5, steerFalloff: 0.046 }
  }
]

// 通关评级奖励（金币）：首次达到某评级时发放，评级提升时补差
export const RANK_BONUS = { S: 150, A: 90, B: 50, C: 20 }
export const RANK_ORDER = { C: 1, B: 2, A: 3, S: 4 }

// 关卡顺序（闯关解锁：前一关通关后才解锁下一关）
export const CLASSIC_IDS = ['coast-straight', 'stunt-skyway', 'obstacle-foundry', 'highway-riviera', 'physics-canyon']
export const LEVEL_IDS = [...CLASSIC_IDS, ...LARGE_MAPS.map(event => event.id)]

export function levelIdFor(raw) {
  const key=String(raw)
  return LEVEL_IDS.find((id,i)=>id===key||String(i+1)===key) || null
}

export const CAR_UPGRADE_GAIN = {
  accelPerLevel: 0.07,
  maxSpeedPerLevel: 0.025,
  gripPerLevel: 0.06,
  steerFalloffPerLevel: 0.035,
  brakePerLevel: 0.07
}

function clampUpg(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(UPGRADE_MAX, Math.floor(n)))
}

export function defaultProgress() {
  return { coins: 0, cars: ['starter'], car: 'starter', upg: { starter: [0, 0, 0, 0] }, cleared: {} }
}

export function sanitizeProgress(raw) {
  const p = defaultProgress()
  if (!raw || typeof raw !== 'object') return p
  p.coins = Math.max(0, Math.floor(Number(raw.coins) || 0))
  if (Array.isArray(raw.cars)) {
    p.cars = ['starter']
    for (const id of raw.cars) {
      if (CARS.some((c) => c.id === id) && !p.cars.includes(id)) p.cars.push(id)
    }
  }
  const carOk = CARS.some((c) => c.id === raw.car) && p.cars.includes(raw.car)
  p.car = carOk ? raw.car : 'starter'
  p.upg = {}
  for (const c of CARS) {
    if (!p.cars.includes(c.id)) continue
    const arr = raw.upg && Array.isArray(raw.upg[c.id]) ? raw.upg[c.id] : []
    p.upg[c.id] = [0, 1, 2, 3].map((i) => clampUpg(arr[i]))
  }
  if (!p.upg[p.car]) p.upg[p.car] = [0, 0, 0, 0]
  if (raw.cleared && typeof raw.cleared === 'object') {
    for (const id of LEVEL_IDS) {
      const rec = raw.cleared[id]
      if (!rec || typeof rec !== 'object') continue
      const rank = ['S', 'A', 'B', 'C'].includes(rec.rank) ? rec.rank : null
      const time = Number(rec.time) > 0 ? Number(rec.time) : null
      p.cleared[id] = { rank, time, clears: Math.max(0, Math.floor(Number(rec.clears) || 0)) }
    }
  }
  return p
}

export function loadProgress() {
  try {
    const raw = uni.getStorageSync(PROGRESS_KEY)
    if (raw && typeof raw === 'object') return sanitizeProgress(raw)
  } catch (err) {
    console.warn('[progress] 读取进度失败，使用默认进度', err)
  }
  return defaultProgress()
}

export function saveProgress(p) {
  try {
    uni.setStorageSync(PROGRESS_KEY, p)
    return true
  } catch (err) {
    console.warn('[progress] 保存进度失败', err)
    uni.showToast({ title: '保存进度失败', icon: 'none' })
    return false
  }
}

export function carById(id) {
  return CARS.find((c) => c.id === id) || CARS[0]
}

/** 与引擎 buildVehicleSpec 相同的升级公式，供车库页展示数值 */
export function computeSpec(carId, upg) {
  const car = carById(carId)
  const arr = [0, 1, 2, 3].map((i) => clampUpg(upg && upg[i]))
  const g = CAR_UPGRADE_GAIN
  return {
    maxSpeed: car.base.maxSpeed * (1 + g.maxSpeedPerLevel * arr[1]),
    accel: car.base.accel * (1 + g.accelPerLevel * arr[0]),
    brakeDecel: car.base.brakeDecel * (1 + g.brakePerLevel * arr[3]),
    maxLatAccel: car.base.maxLatAccel * (1 + g.gripPerLevel * arr[2]),
    steerFalloff: car.base.steerFalloff * (1 - g.steerFalloffPerLevel * arr[2])
  }
}

export function specKmh(spec) {
  return Math.round(spec.maxSpeed * 3.6)
}

/** 0-100 km/h 估算秒数（满油门、平路） */
export function accel100(spec) {
  // dv/dt = a * (1 - v / vmax) 的解析解：t = -(vmax / a) * ln(1 - v / vmax)
  const v = 100 / 3.6
  const ratio = Math.min(0.98, v / spec.maxSpeed)
  return -spec.maxSpeed / spec.accel * Math.log(1 - ratio)
}

/** 下一级升级花费：满级返回 null */
export function upgradeCost(currentLevel) {
  const lvl = clampUpg(currentLevel)
  return lvl >= UPGRADE_MAX ? null : UPGRADE_COSTS[lvl]
}

/** 闯关解锁：第 1 关默认解锁；第 N 关需已通关第 N-1 关 */
export function levelUnlocked(index, progress) {
  if (!Number.isInteger(index) || index < 1 || index > LEVEL_IDS.length) return false
  if (index === 1 || index > CLASSIC_IDS.length) return true
  const prevId = LEVEL_IDS[index - 2]
  return !!(progress && progress.cleared && progress.cleared[prevId])
}

/** 把引擎回传的 result 消息结算进进度：成功才计金币与通关记录（失败不计，避免刷金币）
 *  - 收集金币：成功时按本局实收计入
 *  - 评级奖励：首次达到某评级发放 RANK_BONUS[rank]，评级提升时补差额
 *  - 通关记录：保留最高评级、最短用时、通关次数（clears） */
export function applyResult(p, msg) {
  const out = { collected: 0, bonus: 0, coinsEarned: 0, newRank: null, rankUp: false, firstClear: false }
  if (!p || !msg || !msg.levelId || !LEVEL_IDS.includes(msg.levelId)) return out
  const prev = p.cleared[msg.levelId] || null
  const prevRank = prev && prev.rank ? prev.rank : null
  if (!msg.success) {
    out.newRank = prevRank
    return out
  }
  const rank = ['S', 'A', 'B', 'C'].includes(msg.rank) ? msg.rank : 'C'
  const collected = Math.max(0, Math.min(999, Math.floor(Number(msg.coins) || 0)))
  let newRank = prevRank
  if (!prevRank || RANK_ORDER[rank] > RANK_ORDER[prevRank]) newRank = rank
  const prevBonus = prevRank ? RANK_BONUS[prevRank] : 0
  const nextBonus = RANK_BONUS[newRank]
  const bonus = Math.max(0, nextBonus - prevBonus)
  const time = Number(msg.time) > 0 ? Number(msg.time) : null
  const prevTime = prev && Number(prev.time) > 0 ? Number(prev.time) : null
  const bestTime = time === null ? prevTime : prevTime === null ? time : Math.min(prevTime, time)
  p.cleared[msg.levelId] = {
    rank: newRank,
    time: bestTime,
    clears: (prev && prev.clears ? prev.clears : 0) + 1
  }
  out.collected = collected
  out.bonus = bonus
  out.coinsEarned = collected + bonus
  out.newRank = newRank
  out.rankUp = !prevRank || newRank !== prevRank
  out.firstClear = !prev
  p.coins = Math.max(0, Math.floor(Number(p.coins) || 0)) + out.coinsEarned
  return out
}
