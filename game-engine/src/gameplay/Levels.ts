// 关卡配置（阶段 3 起集中管理；阶段 4 各玩法关卡在此扩展，共用同一套车辆 / 摄像机 / 流程）
// 每个关卡独立配置时限、跌落上限与评级阈值，赛道几何在 Track 中按关卡组装。

export interface LevelConfig {
  /** 关卡唯一标识（与 uni-app 关卡页传参一致） */
  id: string
  /** 关卡序号（1 起） */
  index: number
  /** 关卡名 */
  name: string
  /** 一句话简介（主菜单 / 结算界面展示） */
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
    tagline: '高架海岸直道 · 基础驾驶原型',
    timeLimit: 120,
    maxFalls: 5,
    rankS: 28,
    rankA: 36,
    rankB: 48
  }
]

/** 按 query 的 level 参数匹配关卡（支持序号 "1" 或 id "coast-straight"），无法匹配时回退第一关 */
export function findLevel(raw: string | null): LevelConfig {
  if (raw) {
    const hit = LEVELS.find((l) => l.id === raw || String(l.index) === raw)
    if (hit) return hit
  }
  return LEVELS[0]
}

export function rankForTime(level: LevelConfig, time: number): Rank {
  if (time <= level.rankS) return 'S'
  if (time <= level.rankA) return 'A'
  if (time <= level.rankB) return 'B'
  return 'C'
}
