// 阶段 4 关卡赛道定义：5 个关卡（基础驾驶 + A/B/C/D 四种玩法）共用同一套 TrackSpec / TrackModel。
// 每个关卡由「中心线分段（直道 / 弯道 / 坡道 / 缺口 / 移动平台）+ 检查点 / 终点 / 障碍与收集物」描述。
import type { TrackSpec } from './TrackModel'

const DEG = Math.PI / 180

/** 1. 海景直道（基础驾驶，TrackModel 世界坐标 z = -s，出生于 s = 40） */
const coast: TrackSpec = {
  kind: 'coast',
  defaultHalfWidth: 8.6,
  pieces: [
    { length: 10, guard: 'none', zone: 'coast', surfaceStyle: 'asphalt' },
    { length: 910, guard: 'both', guardInner: 7.5, zone: 'coast', surfaceStyle: 'asphalt' },
    { length: 20, guard: 'none', zone: 'coast', surfaceStyle: 'asphalt' }
  ],
  spawnS: 40,
  startLineS: 50,
  finishS: 900,
  checkpointsS: [240, 440, 640, 820],
  fallY: -18,
  coins: [
    { s: 70, d: 0 }, { s: 120, d: 1.8 }, { s: 170, d: -1.8 },
    { s: 260, d: 0 }, { s: 340, d: 1.8 }, { s: 420, d: -1.8 },
    { s: 500, d: 0 }, { s: 580, d: 1.8 }, { s: 660, d: -1.8 },
    { s: 730, d: 0 }, { s: 800, d: 1.8 }, { s: 870, d: -1.8 }
  ]
}

/** 2. A 特技飞车「云端回环」：高空悬浮赛道 + 爬升弯道 + 360° 螺旋环塔 + 两座巨型跳台 + 空中金币
 *  设计约束（失误后可恢复）：每个检查点到下一座跳台的「助跑距离」必须够从静止满油门加到起跳速度。
 *  实测从静止到 160 km/h 约需 159 m，因此两座跳台前的直道都留 160 m；落地后 50 m 处设检查点。
 *  难度（阶段 5）：除螺旋环塔仅保留内侧低护栏作为导向外，全部路段两侧无护栏——冲出路面边缘即坠落；
 *  环塔速度过快（≳137 km/h）会因横向抓地不足被甩出外侧边缘，需提前收油 / 刹车。 */
const stunt: TrackSpec = {
  kind: 'stunt',
  baseY: 60,
  defaultHalfWidth: 6.5,
  pieces: [
    { length: 24, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    { length: 60, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    { length: 60, rise: 9, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    { length: 150, turn: 95 * DEG, rise: 7, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    // 出弯后的加速直道（160m）：检查点 1 在弯道出口，失误后从这里重生也需要够长的助跑
    { length: 160, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    // 巨型跳台（34m 爬升 8.5m，坡度 0.25）→ 32m 空中缺口
    { length: 34, rise: 8.5, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    { length: 32, surface: 'none', guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    // 落地平台（与跳台末端等高，加宽到 7.5m 接住不同车速）
    { length: 104, halfWidth: 7.5, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    { length: 140, turn: -90 * DEG, rise: 8, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    // 螺旋环塔：整 1 圈（360°），半径约 73.2m（18 m/s² 横向抓地下约 131 km/h 可满舵通过），上升 22m
    // 只保留内侧低护栏（guard: 'left'）：慢速 / 正常速度时贴内侧被导向沿塔通过，外侧完全开放；
    // 速度过快会向外侧滑出并坠落（满舵仍能留在路面内的上限约 137 km/h）
    { length: 460, turn: 360 * DEG, rise: 22, halfWidth: 7.0, guard: 'left', guardInner: 6.0, zone: 'sky', surfaceStyle: 'sky' },
    // 环塔出口加速段（160m）：检查点 4 在出口后 10m，给第二座跳台留足助跑
    { length: 160, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    // 第二座跳台（30m 爬升 7m）→ 28m 缺口 → 终点平台
    { length: 30, rise: 7, guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    { length: 28, surface: 'none', guard: 'none', zone: 'sky', surfaceStyle: 'sky' },
    { length: 100, halfWidth: 7.5, guard: 'none', zone: 'sky', surfaceStyle: 'sky' }
  ],
  spawnS: 24,
  startLineS: 34,
  // 累计弧长：0 | 24 | 84 | 144 | 294(出 95° 弯/CP1) | 454(直道末) | 488(跳台顶) | 520(缺口末) | 624(落地平台末)
  //          | 764(出 -90° 弯) | 1224(环塔出口) | 1384(直道末) | 1414(跳台顶) | 1442(缺口末) | 1542(终点平台末)
  finishS: 1516,
  checkpointsS: [294, 570, 766, 1234, 1470],
  fallY: 40,
  coins: [
    // 起步与爬升段（路面 + 1.55m）
    { s: 46, d: 0 }, { s: 60, d: 1.6 }, { s: 74, d: -1.6 },
    { s: 96, d: 1.5 }, { s: 112, d: 0 }, { s: 128, d: -1.5 }, { s: 140, d: 0 },
    // 第一座跳台的空中金币（按 42 m/s 起跳轨迹计算，y 为世界绝对高度）
    { s: 502.7, d: 0, y: 86.6 }, { s: 517.4, d: 0, y: 85.8 }, { s: 532, d: 0 },
    // 落地平台 → 转弯
    { s: 554, d: 1.8 }, { s: 576, d: 0 }, { s: 598, d: -1.8 }, { s: 620, d: 0 },
    // 螺旋环塔中心线（766..1224）
    { s: 844, d: 0 }, { s: 914, d: 0 }, { s: 984, d: 0 }, { s: 1054, d: 0 }, { s: 1124, d: 0 }, { s: 1184, d: 0 },
    // 环塔出口 → 第二座跳台
    { s: 1244, d: 1.4 }, { s: 1262, d: -1.4 }, { s: 1280, d: 0 },
    { s: 1428.7, d: 0, y: 123.3 }, { s: 1443.4, d: 0, y: 122.2 },
    { s: 1458, d: 0 }, { s: 1478, d: 0 }, { s: 1502, d: 0 }
  ]
}

/** 3. B 障碍挑战「钢构回廊」：旋转巨锤 + 移动挡板 + 断裂道路 + 移动平台 + 限时通过
 *  难度（阶段 5）：全路段两侧无护栏（冲出边缘即坠落）；被旋转巨锤扫中会被击飞甩出路面（坠落），
 *  只能靠走位与时机躲避。 */
const obstacle: TrackSpec = {
  kind: 'obstacle',
  defaultHalfWidth: 8.0,
  pieces: [
    { length: 72, guard: 'none', zone: 'industry', surfaceStyle: 'asphalt' },
    // 旋转巨锤区（72..180）
    { length: 108, guard: 'none', zone: 'industry', surfaceStyle: 'asphalt' },
    // 断裂道路 1（180..300）：右半缺失 24m → 中间完整 60m（换边窗口）→ 左半缺失 24m
    {
      length: 120,
      guard: 'none',
      zone: 'industry',
      surfaceStyle: 'asphalt',
      bandFn: (l) => {
        if (l < 4) return [-8, 8]
        if (l < 28) return [-8, -0.5]
        if (l < 88) return [-8, 8]
        if (l < 112) return [0.5, 8]
        return [-8, 8]
      }
    },
    // 移动挡板区（300..384）
    { length: 84, guard: 'none', zone: 'industry', surfaceStyle: 'asphalt' },
    // 引道（384..404）+ 移动平台（404..438，平台宽 6m，横向 ±3.6m 往复）
    { length: 20, guard: 'none', zone: 'industry', surfaceStyle: 'asphalt' },
    {
      length: 34,
      halfWidth: 3.0,
      guard: 'none',
      zone: 'industry',
      surfaceStyle: 'platform',
      surface: 'platform',
      band: [-3, 3],
      slide: { amp: 3.6, omega: 1.25, phase: 0 }
    },
    // 混合障碍区（438..518）：旋转巨锤 + 移动挡板
    { length: 80, guard: 'none', zone: 'industry', surfaceStyle: 'asphalt' },
    // 断裂道路 2（518..628）：左半缺失 24m → 中间完整 50m → 右半缺失 24m
    {
      length: 110,
      guard: 'none',
      zone: 'industry',
      surfaceStyle: 'asphalt',
      bandFn: (l) => {
        if (l < 4) return [-8, 8]
        if (l < 28) return [0.5, 8]
        if (l < 78) return [-8, 8]
        if (l < 102) return [-8, -0.5]
        return [-8, 8]
      }
    },
    // 最后挡板冲刺 + 终点（628..728，终点线 706）
    { length: 100, guard: 'none', zone: 'industry', surfaceStyle: 'asphalt' }
  ],
  spawnS: 24,
  startLineS: 34,
  finishS: 706,
  checkpointsS: [180, 384, 518, 628],
  fallY: -4.5,
  coins: [
    { s: 50, d: 0 }, { s: 95, d: 0 }, { s: 140, d: 1.5 }, { s: 168, d: -1.5 },
    // 断裂道路 1：缺失右半走左侧、缺失左半走右侧
    { s: 195, d: -3.2 }, { s: 235, d: 0 }, { s: 275, d: 3.2 },
    { s: 315, d: 0 }, { s: 340, d: -1.5 }, { s: 365, d: 1.5 },
    { s: 390, d: 0 }, { s: 455, d: 1.5 }, { s: 500, d: -1.5 },
    // 断裂道路 2：同理走完整半幅
    { s: 540, d: 3.2 }, { s: 580, d: 0 }, { s: 605, d: -3.2 },
    { s: 655, d: 0 }, { s: 690, d: 1.2 }
  ],
  hammers: [
    { s: 115, speed: 1.7, phase: 0 },
    { s: 148, speed: -2.0, phase: 1.0 },
    { s: 176, speed: 1.5, phase: 2.0 },
    { s: 456, speed: 2.1, phase: 0.3 },
    { s: 496, speed: -1.6, phase: 1.7 }
  ],
  sliders: [
    { s: 312, amp: 3.4, omega: 1.35, phase: 0 },
    { s: 338, amp: 3.6, omega: 1.1, phase: 2.1 },
    { s: 364, amp: 3.2, omega: 1.5, phase: 0.7 },
    { s: 474, amp: 3.4, omega: 1.25, phase: 1.0 },
    { s: 508, amp: 3.2, omega: 1.4, phase: 0.2 },
    { s: 646, amp: 3.6, omega: 1.15, phase: 2.4 },
    { s: 670, amp: 3.2, omega: 1.6, phase: 1.2 },
    { s: 692, amp: 3.0, omega: 1.35, phase: 0.6 }
  ]
}

/** 4. C 公路竞速「山海长路」：城市高速 → 盘山弯道 → 沿海公路，车流 + 漂移超车 + 计时挑战 */
const highway: TrackSpec = {
  kind: 'highway',
  defaultHalfWidth: 8.6,
  pieces: [
    // ---- 城市高速（y = 0）----
    { length: 60, guard: 'both', guardInner: 7.5, zone: 'city', surfaceStyle: 'asphalt' },
    { length: 120, guard: 'both', guardInner: 7.5, zone: 'city', surfaceStyle: 'asphalt' },
    { length: 150, turn: 45 * DEG, guard: 'both', guardInner: 7.5, zone: 'city', surfaceStyle: 'asphalt' },
    { length: 100, guard: 'both', guardInner: 7.5, zone: 'city', surfaceStyle: 'asphalt' },
    { length: 170, turn: -55 * DEG, guard: 'both', guardInner: 7.5, zone: 'city', surfaceStyle: 'asphalt' },
    // ---- 盘山弯道（y: 0 → 18 → 0）----
    { length: 150, turn: 70 * DEG, rise: 10, guard: 'both', guardInner: 7.5, zone: 'mountain', surfaceStyle: 'asphalt' },
    { length: 60, guard: 'both', guardInner: 7.5, zone: 'mountain', surfaceStyle: 'asphalt' },
    { length: 160, turn: -65 * DEG, rise: 8, guard: 'both', guardInner: 7.5, zone: 'mountain', surfaceStyle: 'asphalt' },
    { length: 90, rise: -8, guard: 'both', guardInner: 7.5, zone: 'mountain', surfaceStyle: 'asphalt' },
    { length: 150, turn: -60 * DEG, rise: -10, guard: 'both', guardInner: 7.5, zone: 'mountain', surfaceStyle: 'asphalt' },
    // ---- 沿海公路（y = 0）----
    { length: 160, turn: 45 * DEG, guard: 'both', guardInner: 7.5, zone: 'sea', surfaceStyle: 'asphalt' },
    { length: 160, guard: 'both', guardInner: 7.5, zone: 'sea', surfaceStyle: 'asphalt' },
    { length: 150, turn: -45 * DEG, guard: 'both', guardInner: 7.5, zone: 'sea', surfaceStyle: 'asphalt' },
    { length: 120, guard: 'both', guardInner: 7.5, zone: 'sea', surfaceStyle: 'asphalt' }
  ],
  spawnS: 24,
  startLineS: 34,
  finishS: 1770,
  checkpointsS: [330, 600, 1210, 1530],
  fallY: -2,
  // 金币：路肩（±6.9 在 4 条车道外侧）与中线（d=0，车道间 ±1.75）交替——鼓励走位而非死贴车道
  coins: [
    { s: 80, d: 0 }, { s: 140, d: 6.9 }, { s: 210, d: 0 }, { s: 270, d: -6.9 },
    { s: 330, d: 0 }, { s: 400, d: 6.9 }, { s: 470, d: 0 }, { s: 540, d: -6.9 },
    { s: 610, d: 0 }, { s: 690, d: 6.9 }, { s: 760, d: -6.9 }, { s: 840, d: 0 },
    { s: 920, d: 6.9 }, { s: 1020, d: 0 }, { s: 1150, d: -6.9 }, { s: 1300, d: 0 },
    { s: 1500, d: 6.9 }, { s: 1650, d: 0 }
  ],
  traffic: {
    count: 14,
    lanes: [-5.2, -1.75, 1.75, 5.2],
    minS: 130,
    maxS: 1700,
    minSpeed: 17,
    maxSpeed: 27,
    seed: 7
  }
}

/** 5. D 物理挑战「峡谷试炼」：陡坡 + 下行惯性 + 平衡桥 + 窄道 + 两次跳跃 + 路障桶 + 坡道冲刺
 *  跳台前直道取 160m：检查点 3 在直道起点，失误重生后从静止也能加到 160 km/h 以上越过缺口。 */
const physics: TrackSpec = {
  kind: 'physics',
  defaultHalfWidth: 7.0,
  pieces: [
    { length: 60, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    { length: 60, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    // 陡坡上行：80m 爬升 24m（坡度 0.30 ≈ 16.7°）
    { length: 80, rise: 24, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    { length: 40, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    // 陡坡下行：70m 下降 24m（坡度 -0.343），惯性提速、刹车距离变长
    { length: 70, rise: -24, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    { length: 40, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    // 平衡桥：窄（半宽 2.4m）、无护栏、轻微 S 弯
    { length: 70, turn: 22 * DEG, halfWidth: 2.4, guard: 'none', zone: 'canyon', surfaceStyle: 'bridge' },
    { length: 60, turn: -22 * DEG, halfWidth: 2.4, guard: 'none', zone: 'canyon', surfaceStyle: 'bridge' },
    // 狭窄道路延续
    { length: 60, halfWidth: 3.0, guard: 'none', zone: 'canyon', surfaceStyle: 'bridge' },
    // 跳台前加速直道（160m，检查点 3 在此段起点 540）
    { length: 160, halfWidth: 7.0, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    // 第一座跳台：28m 爬升 7m（坡度 0.25）→ 26m 缺口 → 落地平台
    { length: 28, rise: 7, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    { length: 26, surface: 'none', guard: 'none', zone: 'canyon', surfaceStyle: 'canyon' },
    { length: 84, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    // 路障桶区
    { length: 50, halfWidth: 5.0, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    // 坡道冲刺：34m 爬升 9m（坡度 0.265）→ 24m 缺口 → 终点平台
    { length: 40, halfWidth: 6.0, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    { length: 34, rise: 9, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' },
    { length: 24, surface: 'none', guard: 'none', zone: 'canyon', surfaceStyle: 'canyon' },
    { length: 110, guard: 'both', zone: 'canyon', surfaceStyle: 'canyon' }
  ],
  spawnS: 24,
  startLineS: 34,
  // 累计弧长：0 | 60 | 120 | 200(陡坡顶) | 240 | 310(下坡底) | 350 | 420 | 480 | 540(桥末/直道起点 CP3) | 700(直道末)
  //          | 728(跳台顶) | 754(缺口末) | 838(落地平台末) | 888(路障区末) | 928 | 962(坡道顶) | 986(缺口末) | 1096(终点平台末)
  finishS: 1058,
  checkpointsS: [200, 350, 540, 762, 994],
  fallY: -7,
  coins: [
    { s: 80, d: 0 }, { s: 140, d: 1.5 }, { s: 250, d: 0 }, { s: 300, d: -1.5 },
    { s: 380, d: 0 }, { s: 470, d: 0 }, { s: 560, d: 1.5 }, { s: 620, d: -1.5 },
    { s: 680, d: 0 }, { s: 800, d: 0 }, { s: 825, d: 1.5 }, { s: 900, d: 0 },
    { s: 990, d: 0 }, { s: 1025, d: -1.5 }, { s: 1050, d: 0 }
  ],
  barrels: [
    { s: 846, d: -2.2 },
    { s: 856, d: 1.8 },
    { s: 866, d: -1.2 },
    { s: 876, d: 2.4 },
    { s: 882, d: 0.2 }
  ]
}

export const TRACK_SPECS: Record<string, TrackSpec> = {
  'coast-straight': coast,
  'stunt-skyway': stunt,
  'obstacle-foundry': obstacle,
  'highway-riviera': highway,
  'physics-canyon': physics
}

/** 仅在经典赛道注册表查找，禁止静默驶入其它地图 */
export function getTrackSpec(levelId: string): TrackSpec {
  if (!Object.prototype.hasOwnProperty.call(TRACK_SPECS,levelId)) throw Error('未登记的经典赛道')
  return TRACK_SPECS[levelId]
}
