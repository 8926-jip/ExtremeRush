// 关卡配置（阶段 3 起集中管理；阶段 4 扩展为 5 个关卡：基础驾驶 + A/B/C/D 四种玩法）
// 所有关卡共用同一套车辆数据（DEFAULT_SPEC）、输入、摄像机与流程状态机；
// 差异全部来自 LevelConfig（目标 / 时限 / 评级 / 失败条件）与 track/levelSpecs.ts 的赛道定义。
import { courses } from '../maps/Catalog'
import type { LevelKind } from '../track/TrackModel'

export interface LevelConfig {
  /** 关卡唯一标识（与 uni-app 关卡页传参一致） */
  id: string
  /** 关卡序号（1 起） */
  index: number
  /** 关卡名 */
  name: string
  /** 玩法类型：coast = 基础驾驶，stunt = A 特技飞车，obstacle = B 障碍挑战，highway = C 公路竞速，physics = D 物理挑战 */
  kind: LevelKind
  /** 一句话简介（关卡页 / 结算界面展示） */
  tagline: string
  /** 时限（秒）：比赛计时超过该值判负 */
  timeLimit: number
  /** 允许的最大跌落次数：达到后判负 */
  maxFalls: number
  /** 评级时间上限（秒）：≤S 为 S，≤A 为 A，≤B 为 B，其余 C */
  rankS: number
  rankA: number
  rankB: number
}

export type Rank = 'S' | 'A' | 'B' | 'C'

export const LEVELS: LevelConfig[] = [
  {
    id: 'coast-straight',
    index: 1,
    name: '海景直道',
    kind: 'coast',
    tagline: '高架海岸直道 · 基础驾驶',
    timeLimit: 55,
    maxFalls: 5,
    rankS: 22,
    rankA: 26,
    rankB: 33
  },
  {
    id: 'stunt-skyway',
    index: 2,
    name: '云端回环',
    kind: 'stunt',
    tagline: '高空悬浮赛道 · 螺旋环塔 · 巨型跳台与空中金币',
    timeLimit: 75,
    maxFalls: 5,
    rankS: 43,
    rankA: 52,
    rankB: 66
  },
  {
    id: 'obstacle-foundry',
    index: 3,
    name: '钢构回廊',
    kind: 'obstacle',
    tagline: '旋转巨锤 · 移动挡板 · 断裂道路与移动平台 · 限时通过',
    timeLimit: 45,
    maxFalls: 3,
    rankS: 19,
    rankA: 23,
    rankB: 30
  },
  {
    id: 'highway-riviera',
    index: 4,
    name: '山海长路',
    kind: 'highway',
    tagline: '城市高速 · 盘山弯道 · 沿海公路 · 避让车流与漂移超车',
    timeLimit: 70,
    maxFalls: 5,
    rankS: 42,
    rankA: 50,
    rankB: 62
  },
  {
    id: 'physics-canyon',
    index: 5,
    name: '峡谷试炼',
    kind: 'physics',
    tagline: '陡坡 · 平衡桥 · 狭窄道路 · 跳跃与坡道冲刺',
    timeLimit: 58,
    maxFalls: 4,
    rankS: 25,
    rankA: 30,
    rankB: 38
  },
  ...courses.map(c=>c.level)
]

/** 按 query 的 level 参数匹配关卡（支持序号 "1" 或 id "coast-straight"），省略参数时使用第一关，拒绝未知 id */
export function findLevel(raw: string | null): LevelConfig {
  if (raw) {
    const hit = LEVELS.find((l) => l.id === raw || String(l.index) === raw)
    if (hit) return hit
    throw new Error('未找到该赛事，请返回赛事选择')
  }
  return LEVELS[0]
}

export function rankForTime(level: LevelConfig, time: number): Rank {
  if (time <= level.rankS) return 'S'
  if (time <= level.rankA) return 'A'
  if (time <= level.rankB) return 'B'
  return 'C'
}
