// 阶段 5 车辆库与升级（引擎侧）：3 辆车共用同一套 VehicleSpec 接口，差异仅为数据。
// 宿主页面（common/progress.js 的车库页）维护待售车辆、价格与升级成本；引擎只按 query 传入的
// `car=<id>&upg=<引擎>,<极速>,<操控>,<制动>`（0–5 级）算出本局车辆参数。
// 注意：升级公式须与 common/progress.js 的 computeSpec 保持一致（两处常量/系数同步修改）。
import { DEFAULT_SPEC, type VehicleSpec } from './VehiclePhysics'

export interface CarBase {
  /** 极速 m/s（56 ≈ 202 km/h） */
  maxSpeed: number
  /** 基础加速度 m/s²（0–100 km/h 约 2.4s） */
  accel: number
  brakeDecel: number
  /** 横向抓地上限 m/s²（决定弯道极限速度 r = v² / a） */
  maxLatAccel: number
  /** 转向随速度衰减系数（越小高速转向越灵） */
  steerFalloff: number
}

export interface CarDef {
  id: string
  name: string
  tag: string
  desc: string
  /** 解锁价格（金币；0 = 初始车） */
  price: number
  /** 车漆颜色（十六进制，CarModel 使用） */
  color: number
  base: CarBase
}

export const CARS: CarDef[] = [
  {
    id: 'starter',
    name: '疾风 GT',
    tag: '均衡型',
    desc: '均衡好上手，全关卡通用',
    price: 0,
    color: 0xff5a1f,
    base: { maxSpeed: 56, accel: 15.5, brakeDecel: 32, maxLatAccel: 18, steerFalloff: 0.042 }
  },
  {
    id: 'speedster',
    name: '赤焰 SR',
    tag: '极速型',
    desc: '极速更高、加速稍慢，入弯前要更早刹车',
    price: 300,
    color: 0xe0243c,
    base: { maxSpeed: 62, accel: 13.8, brakeDecel: 29, maxLatAccel: 15.5, steerFalloff: 0.04 }
  },
  {
    id: 'grip',
    name: '苍蓝 RS',
    tag: '操控型',
    desc: '抓地与制动更强，弯道与窄桥更稳，极速略低',
    price: 300,
    color: 0x2f8cff,
    base: { maxSpeed: 52, accel: 17, brakeDecel: 36, maxLatAccel: 22.5, steerFalloff: 0.046 }
  }
]

export const UPGRADE_MAX = 5
/** 升级花费（第 1→2 级 … 第 5 级封顶；与 common/progress.js 的 UPGRADE_COSTS 保持一致） */
export const UPGRADE_COSTS = [60, 100, 150, 220, 320] as const
/** 升级四项：与 query 中 upg 的顺序一致 */
export const UPGRADE_KEYS = ['engine', 'speed', 'grip', 'brake'] as const
export type UpgradeKey = (typeof UPGRADE_KEYS)[number]

/** 每级升级收益：引擎 +7% 加速；极速 +2.5% 极速；操控 +6% 抓地、转向衰减 -3.5%；制动 +7% 刹车 */
export const UPGRADE_GAIN = {
  accelPerLevel: 0.07,
  maxSpeedPerLevel: 0.025,
  gripPerLevel: 0.06,
  steerFalloffPerLevel: 0.035,
  brakePerLevel: 0.07
} as const

function clampLevel(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(UPGRADE_MAX, Math.floor(n)))
}

/** 按车辆 id 与四项升级等级生成 VehicleSpec（未匹配车辆回退初始车） */
export function buildVehicleSpec(carId: string, upgrades: number[] = []): VehicleSpec {
  const def = CARS.find((c) => c.id === carId) ?? CARS[0]
  const e = clampLevel(upgrades[0])
  const sp = clampLevel(upgrades[1])
  const g = clampLevel(upgrades[2])
  const b = clampLevel(upgrades[3])
  const base = def.base
  return {
    ...DEFAULT_SPEC,
    maxSpeed: base.maxSpeed * (1 + UPGRADE_GAIN.maxSpeedPerLevel * sp),
    accel: base.accel * (1 + UPGRADE_GAIN.accelPerLevel * e),
    brakeDecel: base.brakeDecel * (1 + UPGRADE_GAIN.brakePerLevel * b),
    maxLatAccel: base.maxLatAccel * (1 + UPGRADE_GAIN.gripPerLevel * g),
    steerFalloff: base.steerFalloff * (1 - UPGRADE_GAIN.steerFalloffPerLevel * g)
  }
}

export interface VehicleQuery {
  carId: string
  upgrades: number[]
  def: CarDef
  spec: VehicleSpec
}

/** 解析页面 query：?car=speedster&upg=2,1,3,0（非法值回退初始车 / 0 级） */
export function parseVehicleQuery(search: string): VehicleQuery {
  const q = new URLSearchParams(search)
  const rawId = q.get('car') || 'starter'
  const def = CARS.find((c) => c.id === rawId) ?? CARS[0]
  const rawUpg = q.get('upg') || ''
  const parsed = rawUpg.split(',').map((x) => clampLevel(Number(x)))
  const upgrades = [0, 1, 2, 3].map((i) => parsed[i] ?? 0)
  return { carId: def.id, upgrades, def, spec: buildVehicleSpec(def.id, upgrades) }
}
