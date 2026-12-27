// ER-008 样板 B：海景示范赛道「海景直道」专项场景（仅 kind === 'coast' 使用）
// 目标：把原型级的纯色海面 + 圆锥岛 + 光秃直道，升级为完整海岸公路场景：
//   天空穹顶（程序化晚霞 + 云层 + 太阳光晕） / 自定义海面着色器（深浅渐变 + 波光 + 岸线浪花 + 远处雾化）
//   两侧真实地形：左侧沙滩 · 礁石岬角 · 灯塔，右侧灌木丘陵，远景多层山脊与岛屿
//   W 型波形护栏 + 立柱 + 反光片、红白震动带、弯道箭头沿用 Track
//   弯臂路灯 + 灯头光晕 + 路面光池、3 座龙门指路牌、3 块原创广告牌、棕榈树 / 礁石 / 灌木（InstancedMesh）
//   帆船、起点旗阵、灯塔
// 全部程序化（Canvas 贴图 + 代码几何 + 自写 GLSL），无外部素材；判定 / 赛道模型完全不变（纯视觉层）。
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { TrackModel } from './TrackModel'

// ============================================================================
// 通用工具
// ============================================================================

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x: number, z: number): number {
  const xi = Math.floor(x)
  const zi = Math.floor(z)
  const xf = x - xi
  const zf = z - zi
  const u = xf * xf * (3 - 2 * xf)
  const v = zf * zf * (3 - 2 * zf)
  const a = hash2(xi, zi)
  const b = hash2(xi + 1, zi)
  const c = hash2(xi, zi + 1)
  const d = hash2(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x: number, z: number, oct = 3): number {
  let amp = 0.5
  let sum = 0
  let norm = 0
  for (let i = 0; i < oct; i++) {
    sum += vnoise(x, z) * amp
    norm += amp
    x *= 2.03
    z *= 2.03
    amp *= 0.5
  }
  return sum / norm
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  return ctx ? { canvas, ctx } : null
}

function canvasTex(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// ============================================================================
// 程序化贴图
// ============================================================================

/** 高品质沥青路面（1024×1024，横向 17.2m × 纵向 23.5m 平铺）：骨料颗粒、轮迹磨损、修补块、清晰标线 */
export function createShowcaseRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const S = 1024
  const c = makeCanvas(S, S)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  // 底色
  const base = ctx.createLinearGradient(0, 0, S, 0)
  base.addColorStop(0, '#2a2c31')
  base.addColorStop(0.5, '#25282d')
  base.addColorStop(1, '#2a2c31')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, S, S)

  // 大块明暗斑块（补丁 / 油渍 / 磨损）
  let seed = 20261226
  const rnd = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S
    const y = rnd() * S
    const r = 40 + rnd() * 160
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    const dark = rnd() > 0.5
    g.addColorStop(0, dark ? `rgba(10,11,14,${0.1 + rnd() * 0.12})` : `rgba(150,155,165,${0.04 + rnd() * 0.05})`)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // 每条车道两条轮迹（略深、略光滑）
  const laneCenters = [0.199, 0.4, 0.6, 0.801]
  for (const lc of laneCenters) {
    for (const off of [-0.036, 0.036]) {
      const x = (lc + off) * S
      const g = ctx.createLinearGradient(x - 26, 0, x + 26, 0)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.5, 'rgba(8,9,12,0.34)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.fillRect(x - 26, 0, 52, S)
    }
  }
  // 细骨料颗粒（大量深浅小点）
  for (let i = 0; i < 16000; i++) {
    const x = rnd() * S
    const y = rnd() * S
    const v = rnd()
    ctx.fillStyle = v > 0.5 ? `rgba(190,195,205,${0.03 + rnd() * 0.09})` : `rgba(0,0,0,${0.06 + rnd() * 0.14})`
    const s = rnd() > 0.92 ? 2 : 1
    ctx.fillRect(x, y, s, s)
  }
  // 少量细裂纹
  ctx.strokeStyle = 'rgba(8,9,11,0.35)'
  ctx.lineWidth = 1.2
  for (let i = 0; i < 7; i++) {
    let x = rnd() * S
    let y = rnd() * S
    ctx.beginPath()
    ctx.moveTo(x, y)
    for (let k = 0; k < 8; k++) {
      x += (rnd() - 0.5) * 46
      y += 18 + rnd() * 34
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  // 路肩（两侧外 0.86m 略浅的混凝土 / 碎石路缘）
  const shoulderW = ((8.6 - 7.45) / 17.2) * S
  for (const [x0, x1] of [
    [0, shoulderW],
    [S - shoulderW, S]
  ] as Array<[number, number]>) {
    ctx.fillStyle = 'rgba(96,97,96,0.38)'
    ctx.fillRect(x0, 0, x1 - x0, S)
  }
  // 标线：靠内侧实线（d=±6.9）+ 白色虚线（d=-3.45 / 0 / +3.45）
  const uToX = (d: number): number => ((d + 8.6) / 17.2) * S
  const paintLine = (d: number, widthM: number, dash: boolean): void => {
    const px = uToX(d)
    const pw = (widthM / 17.2) * S
    ctx.fillStyle = 'rgba(244,246,248,0.94)'
    if (!dash) {
      ctx.fillRect(px - pw / 2, 0, pw, S)
    } else {
      // 23.5m 一个贴图周期：画两段 4m 虚线（约 174px）
      const len = (4 / 23.5) * S
      const period = S / 2
      for (let k = 0; k < 2; k++) {
        ctx.fillRect(px - pw / 2, k * period + (0.7 / 23.5) * S, pw, len)
      }
    }
  }
  paintLine(-6.9, 0.2, false)
  paintLine(6.9, 0.2, false)
  paintLine(-3.45, 0.16, true)
  paintLine(0, 0.16, true)
  paintLine(3.45, 0.16, true)
  // 标线磨损：覆盖细噪点
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = `rgba(40,42,46,${0.1 + rnd() * 0.22})`
    ctx.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 3)
  }
  const tex = canvasTex(canvas)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = maxAnisotropy
  return tex
}

/** 红白震动带贴图 */
function createRumbleTexture(): THREE.CanvasTexture {
  const c = makeCanvas(64, 64)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  ctx.fillStyle = '#d9dde2'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#c1222c'
  ctx.fillRect(0, 0, 32, 64)
  const tex = canvasTex(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** 柔边光晕贴图（路灯 / 太阳 / 灯塔） */
function createGlowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,214,160,0.55)'): THREE.CanvasTexture {
  const c = makeCanvas(128, 128)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, inner)
  g.addColorStop(0.3, mid)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return canvasTex(canvas)
}

/**
 * 天空穹顶贴图（等距柱状 2048×1024）：晚霞渐变 + 层云 + 地平线暖光。
 * 绘制仍按 1024×512 的逻辑坐标写，画布放大 2 倍、上下文 scale(2) —— 云边缘在 1080p 屏上不再发糊。
 */
function createSkyDomeTexture(): THREE.CanvasTexture {
  const W = 1024
  const H = 512
  const c = makeCanvas(W * 2, H * 2)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  ctx.scale(2, 2)
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0.0, '#0a1836')
  g.addColorStop(0.2, '#14325f')
  g.addColorStop(0.34, '#2a5a93')
  g.addColorStop(0.43, '#6f8fb4')
  g.addColorStop(0.485, '#e5a273')
  g.addColorStop(0.5, '#ffbe78')
  g.addColorStop(0.512, '#eeb488')
  g.addColorStop(0.545, '#d9a37c')
  g.addColorStop(1.0, '#d9a37c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  // 太阳一侧的暖色霞光带（覆盖左右 60° 范围）
  for (const [cx, alpha, radius] of [
    [W * 0.68, 0.55, W * 0.26],
    [W * 0.74, 0.32, W * 0.16]
  ] as Array<[number, number, number]>) {
    const sg = ctx.createRadialGradient(cx, H * 0.5, 0, cx, H * 0.5, radius)
    sg.addColorStop(0, `rgba(255,190,120,${alpha})`)
    sg.addColorStop(0.5, `rgba(255,140,80,${alpha * 0.45})`)
    sg.addColorStop(1, 'rgba(255,120,60,0)')
    ctx.save()
    ctx.translate(cx, H * 0.5)
    ctx.scale(1, 0.3)
    ctx.translate(-cx, -H * 0.5)
    ctx.fillStyle = sg
    ctx.fillRect(cx - radius, H * 0.5 - radius, radius * 2, radius * 2)
    ctx.restore()
  }

  // 云层：用大量柔边椭圆在水平带内叠加，受光面偏暖
  let s = 918273
  const rnd = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  const clouds: Array<{ x: number; y: number; rx: number; ry: number; a: number; warm: number }> = []
  for (let i = 0; i < 190; i++) {
    const cx = rnd() * W
    // 云主要分布在 0.24H ~ 0.47H（高空卷云 → 低空积云）
    const band = rnd()
    const cy = H * (0.2 + band * 0.27)
    const nearSun = Math.exp(-Math.pow((cx - W * 0.7) / (W * 0.22), 2))
    const rx = 18 + rnd() * 85
    const ry = 3 + rnd() * 9 + (band > 0.7 ? rnd() * 8 : 0)
    clouds.push({ x: cx, y: cy, rx, ry, a: 0.1 + rnd() * 0.26, warm: nearSun })
  }
  clouds.sort((p, q) => p.ry - q.ry)
  for (const cl of clouds) {
    ctx.save()
    ctx.translate(cl.x, cl.y)
    ctx.scale(1, cl.ry / cl.rx)
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, cl.rx)
    const r = Math.round(255)
    const gg = Math.round(225 - cl.warm * 50)
    const b = Math.round(215 - cl.warm * 90)
    cg.addColorStop(0, `rgba(${r},${gg},${b},${cl.a * (1 + cl.warm * 0.5)})`)
    cg.addColorStop(0.55, `rgba(${r},${gg - 20},${b - 20},${cl.a * 0.45})`)
    cg.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = cg
    ctx.beginPath()
    ctx.arc(0, 0, cl.rx, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
  // 高处薄云条纹
  for (let i = 0; i < 22; i++) {
    const y = H * (0.14 + rnd() * 0.16)
    const x = rnd() * W
    const len = 80 + rnd() * 220
    const lg = ctx.createLinearGradient(x, y, x + len, y)
    lg.addColorStop(0, 'rgba(255,230,210,0)')
    lg.addColorStop(0.5, `rgba(255,225,205,${0.06 + rnd() * 0.08})`)
    lg.addColorStop(1, 'rgba(255,230,210,0)')
    ctx.fillStyle = lg
    ctx.fillRect(x, y, len, 1.5 + rnd() * 2)
  }
  const tex = canvasTex(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  return tex
}

/** 龙门指路牌贴图（绿底白字 + 箭头） */
function createHighwaySignTexture(lines: string[], footer: string, arrow: 'up' | 'upleft' | 'upright' = 'up'): THREE.CanvasTexture {
  const W = 512
  const H = 224
  const c = makeCanvas(W, H)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  // 绿色反光底 + 边框
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#0f6b45')
  bg.addColorStop(1, '#0a4f33')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#eef6f1'
  ctx.lineWidth = 7
  ctx.strokeRect(7, 7, W - 14, H - 14)
  ctx.fillStyle = '#f4faf6'
  ctx.textBaseline = 'middle'
  ctx.font = '900 62px "Microsoft YaHei", "PingFang SC", sans-serif'
  const startX = 34
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? '#ffffff' : '#d7ece1'
    ctx.font = i === 0 ? '900 64px "Microsoft YaHei", "PingFang SC", sans-serif' : '700 36px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillText(line, startX, i === 0 ? H * 0.36 : H * 0.62)
  })
  ctx.font = '700 30px "Helvetica Neue", Arial, sans-serif'
  ctx.fillStyle = '#b9dfca'
  ctx.fillText(footer, startX, H * 0.84)
  // 箭头（右 / 上）
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 16
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (arrow === 'up') {
    ctx.moveTo(W - 76, H - 44)
    ctx.lineTo(W - 76, 58)
    ctx.moveTo(W - 112, 96)
    ctx.lineTo(W - 76, 54)
    ctx.lineTo(W - 40, 96)
  } else {
    const dir = arrow === 'upleft' ? -1 : 1
    ctx.moveTo(W - 76 - dir * 30, H - 52)
    ctx.lineTo(W - 76, 96)
    ctx.lineTo(W - 76 + dir * 44, 50)
    ctx.moveTo(W - 76 + dir * 6, 52)
    ctx.lineTo(W - 76 + dir * 46, 48)
    ctx.lineTo(W - 76 + dir * 40, 92)
  }
  ctx.stroke()
  const tex = canvasTex(canvas)
  tex.anisotropy = 4
  return tex
}

/** 原创广告牌贴图 */
function createBillboardTexture(kind: 0 | 1 | 2): THREE.CanvasTexture {
  const W = 768
  const H = 320
  const c = makeCanvas(W, H)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  if (kind === 0) {
    // ER 极速机油
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#0b1220')
    g.addColorStop(0.55, '#141d2e')
    g.addColorStop(1, '#2a1408')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#ff6a2a'
    ctx.beginPath()
    ctx.moveTo(0, H)
    ctx.lineTo(W * 0.42, 0)
    ctx.lineTo(W * 0.6, 0)
    ctx.lineTo(W * 0.18, H)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#ffb347'
    ctx.beginPath()
    ctx.moveTo(W * 0.5, H)
    ctx.lineTo(W * 0.92, 0)
    ctx.lineTo(W * 0.98, 0)
    ctx.lineTo(W * 0.56, H)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = 'italic 900 92px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('ER 极速机油', W - 36, 132)
    ctx.font = 'italic 800 44px "Helvetica Neue", Arial, sans-serif'
    ctx.fillStyle = '#ffb347'
    ctx.fillText('EXTREME OIL · 0W-20', W - 36, 196)
    ctx.font = '700 30px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillStyle = '#d7e2f2'
    ctx.fillText('为每一脚油门而生', W - 36, 250)
  } else if (kind === 1) {
    // 海岸赛车节
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#062033')
    g.addColorStop(0.6, '#0e3a5a')
    g.addColorStop(1, '#0b6a80')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(58,215,255,0.22)'
    ctx.beginPath()
    ctx.arc(W * 0.82, H * 0.25, 150, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3ad7ff'
    ctx.fillRect(44, 42, 10, 120)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'italic 900 86px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillText('海岸赛车节', 70, 128)
    ctx.font = 'italic 800 48px "Helvetica Neue", Arial, sans-serif'
    ctx.fillStyle = '#7fe6ff'
    ctx.fillText('COAST RACE FEST 2027', 72, 198)
    ctx.font = '700 28px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillStyle = '#cfe6f5'
    ctx.fillText('极速狂飙 · 海岸大道站  ·  观赛区前方 2km', 72, 258)
  } else {
    // VOLT-X 能量
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#170a26')
    g.addColorStop(0.55, '#2b0e3a')
    g.addColorStop(1, '#0a1630')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#ffd166'
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.moveTo(W * 0.14, 30)
    ctx.lineTo(W * 0.06, 170)
    ctx.lineTo(W * 0.12, 170)
    ctx.lineTo(W * 0.08, 292)
    ctx.lineTo(W * 0.2, 140)
    ctx.lineTo(W * 0.13, 140)
    ctx.lineTo(W * 0.19, 30)
    ctx.closePath()
    ctx.stroke()
    ctx.fillStyle = '#ffd166'
    ctx.font = 'italic 900 104px "Helvetica Neue", Arial, sans-serif'
    ctx.fillText('VOLT-X', 190, 142)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'italic 800 52px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillText('能量饮料', 194, 210)
    ctx.font = '700 28px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillStyle = '#b9a8d8'
    ctx.fillText('一秒回满 · 冲刺每一段直道', 194, 262)
  }
  const tex = canvasTex(canvas)
  tex.anisotropy = 4
  return tex
}

// ---- 可平铺（周期）噪声：细节贴图必须无缝，否则地形上会出现规则接缝 ----
function hashP(ix: number, iy: number, seed: number): number {
  const v = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453
  return v - Math.floor(v)
}
function pnoise(x: number, y: number, period: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = xf * xf * (3 - 2 * xf)
  const v = yf * yf * (3 - 2 * yf)
  const x0 = ((xi % period) + period) % period
  const y0 = ((yi % period) + period) % period
  const x1 = (x0 + 1) % period
  const y1 = (y0 + 1) % period
  const a = hashP(x0, y0, seed)
  const b = hashP(x1, y0, seed)
  const c = hashP(x0, y1, seed)
  const d = hashP(x1, y1, seed)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
/** 周期 fbm：u,v ∈ [0,1)，返回 0..1 */
function pfbm(u: number, v: number, basePeriod: number, seed: number, oct: number): number {
  let amp = 0.5
  let sum = 0
  let norm = 0
  let period = basePeriod
  for (let i = 0; i < oct; i++) {
    sum += pnoise(u * period, v * period, period, seed + i * 17) * amp
    norm += amp
    period *= 2
    amp *= 0.5
  }
  return sum / norm
}

/**
 * 地形细节贴图（可平铺）：
 * - albedo：近白色的明暗斑驳 + 细颗粒，与顶点色相乘（只改明暗、不改色相），把「塑料感纯色」打散
 * - normal：由同一张高度场求导的法线贴图，给低角度夕阳一个可读的受光面
 */
export function createTerrainDetailTextures(maxAnisotropy: number): {
  albedo: THREE.CanvasTexture
  normal: THREE.CanvasTexture
} {
  const S = 512
  const heights = new Float32Array(S * S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S
      const v = y / S
      const coarse = pfbm(u, v, 4, 3, 4)
      const fine = pfbm(u, v, 32, 11, 2)
      heights[y * S + x] = coarse * 0.72 + fine * 0.28
    }
  }
  const a = makeCanvas(S, S)
  const n = makeCanvas(S, S)
  if (!a || !n) {
    const blank = new THREE.CanvasTexture(document.createElement('canvas'))
    return { albedo: blank, normal: blank }
  }
  const aImg = a.ctx.createImageData(S, S)
  const nImg = n.ctx.createImageData(S, S)
  const at = (x: number, y: number): number => heights[((y + S) % S) * S + ((x + S) % S)]
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4
      const h = heights[y * S + x]
      // 反照率：0.74 ~ 1.0（sRGB 字节），另加细颗粒
      const grain = (hashP(x, y, 91) - 0.5) * 0.03
      const lum = Math.max(0, Math.min(1, 0.74 + h * 0.26 + grain))
      const byte = Math.round(lum * 255)
      aImg.data[i] = byte
      aImg.data[i + 1] = byte
      aImg.data[i + 2] = byte
      aImg.data[i + 3] = 255
      // 法线：中心差分（周期边界）
      const dx = (at(x + 1, y) - at(x - 1, y)) * 3.0
      const dy = (at(x, y + 1) - at(x, y - 1)) * 3.0
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1)
      nImg.data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255)
      nImg.data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255)
      nImg.data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255)
      nImg.data[i + 3] = 255
    }
  }
  a.ctx.putImageData(aImg, 0, 0)
  n.ctx.putImageData(nImg, 0, 0)
  const albedo = canvasTex(a.canvas)
  const normal = canvasTex(n.canvas, false)
  for (const t of [albedo, normal]) {
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = THREE.RepeatWrapping
    t.anisotropy = Math.min(4, maxAnisotropy)
  }
  return { albedo, normal }
}

/**
 * 海岸沥青路面粗糙度贴图（与 createShowcaseRoadTexture 同一 UV 布局：u 横向 17.2m，v 纵向 23.5m）。
 * 轮迹被磨得更光滑 → 低角度夕阳在路面上拉出一条条反光带；这是「路面有光泽」和「路面像哑光塑料」的分界线。
 */
export function createShowcaseRoadRoughness(): THREE.CanvasTexture {
  const S = 512
  const c = makeCanvas(S, S)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  const img = ctx.createImageData(S, S)
  const laneCenters = [0.199, 0.4, 0.6, 0.801]
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S
      const v = y / S
      let rough = 0.8 + (pfbm(u, v, 8, 5, 3) - 0.5) * 0.16
      for (const lc of laneCenters) {
        for (const off of [-0.036, 0.036]) {
          const d = Math.abs(u - (lc + off)) / 0.03
          if (d < 1) rough -= (1 - d * d) * 0.3
        }
      }
      // 修补块 / 油渍：局部更光滑
      const patch = pfbm(u, v, 3, 23, 2)
      if (patch > 0.62) rough -= (patch - 0.62) * 0.55
      const byte = Math.round(Math.max(0.34, Math.min(1, rough)) * 255)
      const i = (y * S + x) * 4
      img.data[i] = byte
      img.data[i + 1] = byte
      img.data[i + 2] = byte
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = canvasTex(canvas, false)
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** 灯塔 / 航标 */
function createLampPoolTexture(): THREE.CanvasTexture {
  const c = makeCanvas(128, 128)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,222,170,0.85)')
  g.addColorStop(0.4, 'rgba(255,205,140,0.32)')
  g.addColorStop(1, 'rgba(255,190,120,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return canvasTex(canvas)
}

// ============================================================================
// 几何工具
// ============================================================================

/** 合并几何前统一为非索引并释放源 */
function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  const normalized = parts.map((g) => (g.index ? g.toNonIndexed() : g))
  const merged = mergeGeometries(normalized)
  parts.forEach((g) => g.dispose())
  normalized.forEach((g) => {
    if (!parts.includes(g)) g.dispose()
  })
  return merged
}

function makeBox(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d)
  if (rx) g.rotateX(rx)
  if (ry) g.rotateY(ry)
  if (rz) g.rotateZ(rz)
  g.translate(x, y, z)
  return g
}

/** 一棵棕榈树（合并为单个带顶点色几何）：弯曲树干分段 + 10 片下垂羽状叶 + 椰果 */
function buildPalmGeometry(seed: number, height: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const colorPer = (g: THREE.BufferGeometry, r: number, gr: number, b: number, jitter = 0.08): THREE.BufferGeometry => {
    // 统一去掉 uv（自建叶片几何没有 uv），保证 mergeGeometries 属性一致
    if (g.getAttribute('uv')) g.deleteAttribute('uv')
    const n = g.attributes.position.count
    const arr = new Float32Array(n * 3)
    let s = seed + n
    for (let i = 0; i < n; i++) {
      s = (s * 1103515245 + 12345) >>> 0
      const j = ((s / 4294967296) - 0.5) * 2 * jitter
      arr[i * 3] = clamp(r + j, 0, 1)
      arr[i * 3 + 1] = clamp(gr + j, 0, 1)
      arr[i * 3 + 2] = clamp(b + j * 0.6, 0, 1)
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return g
  }
  // 树干：8 段弯曲圆柱（向 +X 略倾）
  const segs = 8
  const lean = 0.55 + (seed % 5) * 0.08
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs
    const t1 = (i + 1) / segs
    const r0 = 0.22 - t0 * 0.1
    const r1 = 0.22 - t1 * 0.1
    const segLen = height / segs
    const g = new THREE.CylinderGeometry(r1, r0, segLen * 1.08, 7, 1, true)
    const bend = (t: number): number => lean * t * t
    g.translate(0, segLen * 0.5, 0)
    g.rotateZ(-(bend(t0 + 0.5 / segs) - bend(t0)) * 1.8 - 0.02)
    g.translate(bend(t0), t0 * height, 0)
    colorPer(g, 0.46 + t0 * 0.05, 0.37 + t0 * 0.04, 0.26, 0.06)
    parts.push(g)
  }
  const topX = lean
  const topY = height
  // 椰果
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + seed
    const g = new THREE.SphereGeometry(0.13, 6, 5)
    g.translate(topX + Math.cos(a) * 0.18, topY - 0.15, Math.sin(a) * 0.18)
    colorPer(g, 0.25, 0.19, 0.1, 0.03)
    parts.push(g)
  }
  // 树冠羽叶：10 片，下垂弧形带（V 形折面）
  const fronds = 12
  for (let f = 0; f < fronds; f++) {
    const ang = (f / fronds) * Math.PI * 2 + seed * 0.7
    const len = 2.6 + ((seed + f * 7) % 5) * 0.12
    const droop = 1.05 + ((f * 3 + seed) % 4) * 0.12
    const segN = 6
    const pos: number[] = []
    const idx: number[] = []
    for (let k = 0; k <= segN; k++) {
      const t = k / segN
      const w = 0.34 * Math.sin(Math.PI * Math.min(1, t * 1.12)) * (1 - t * 0.35) + 0.03
      const r = t * len
      const y = Math.sin(t * 1.9) * 0.42 - droop * t * t * 1.0
      const cx = Math.cos(ang) * r
      const cz = Math.sin(ang) * r
      // 叶片横向方向（垂直于叶脉的水平向量）+ 中间 V 折
      const px = -Math.sin(ang)
      const pz = Math.cos(ang)
      pos.push(cx + px * w, y - w * 0.35, cz + pz * w)
      pos.push(cx, y + 0.02, cz)
      pos.push(cx - px * w, y - w * 0.35, cz - pz * w)
    }
    for (let k = 0; k < segN; k++) {
      const a = k * 3
      const b = (k + 1) * 3
      idx.push(a, b, a + 1, b, b + 1, a + 1)
      idx.push(a + 1, b + 1, a + 2, b + 1, b + 2, a + 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    g.translate(topX, topY, 0)
    const green = f % 3 === 0 ? 0.28 : 0.22
    colorPer(g, 0.2 + green * 0.3, 0.5 + (f % 2) * 0.07, 0.2, 0.05)
    parts.push(g)
  }
  return mergeParts(parts) ?? new THREE.BufferGeometry()
}

/** 噪声礁石（顶点色灰褐） */
function buildRockGeometry(seed: number, detail = 1): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = 0.72 + fbm(x * 1.7 + seed, z * 1.7 + y * 1.3, 3) * 0.55
    pos.setXYZ(i, x * n, y * n * 0.72, z * n)
  }
  g.computeVertexNormals()
  const colors = new Float32Array(pos.count * 3)
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    const shade = 0.42 + clamp(y * 0.22, -0.1, 0.16) + (hash2(i, seed) - 0.5) * 0.08
    colors[i * 3] = shade * 1.02
    colors[i * 3 + 1] = shade * 0.94
    colors[i * 3 + 2] = shade * 0.84
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return g
}

/** 低矮灌木（顶点色绿） */
function buildBushGeometry(seed: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  for (let i = 0; i < 3; i++) {
    const g = new THREE.IcosahedronGeometry(0.55 - i * 0.1, 0)
    g.translate((i - 1) * 0.42, 0.22 + (i % 2) * 0.1, ((i * 37 + seed) % 5 - 2) * 0.16)
    g.scale(1, 0.68, 1)
    const pos = g.attributes.position as THREE.BufferAttribute
    const col = new Float32Array(pos.count * 3)
    for (let k = 0; k < pos.count; k++) {
      const h = hash2(k + seed, i * 3.1)
      col[k * 3] = 0.18 + h * 0.1
      col[k * 3 + 1] = 0.32 + h * 0.14
      col[k * 3 + 2] = 0.14 + h * 0.06
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    parts.push(g)
  }
  return mergeParts(parts) ?? new THREE.BufferGeometry()
}

/** 帆船：船体 + 桅杆 + 双帆（顶点色） */
function buildSailboatGeometry(): THREE.BufferGeometry {
  const paint = (g: THREE.BufferGeometry, r: number, gr: number, b: number): THREE.BufferGeometry => {
    if (g.getAttribute('uv')) g.deleteAttribute('uv')
    const n = g.attributes.position.count
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      arr[i * 3] = r
      arr[i * 3 + 1] = gr
      arr[i * 3 + 2] = b
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return g
  }
  const parts: THREE.BufferGeometry[] = []
  const hull = new THREE.SphereGeometry(1, 10, 6)
  hull.scale(1.4, 0.42, 4.2)
  hull.translate(0, 0.2, 0)
  parts.push(paint(hull, 0.92, 0.93, 0.95))
  const cabin = new THREE.BoxGeometry(0.9, 0.4, 1.6)
  cabin.translate(0, 0.66, 0.3)
  parts.push(paint(cabin, 0.8, 0.82, 0.86))
  const mast = new THREE.CylinderGeometry(0.05, 0.07, 7.4, 6)
  mast.translate(0, 3.9, -0.3)
  parts.push(paint(mast, 0.55, 0.52, 0.48))
  const sail = (pts: number[][]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry()
    const arr: number[] = []
    for (const p of pts) arr.push(p[0], p[1], p[2])
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
    g.computeVertexNormals()
    return g
  }
  parts.push(paint(sail([[0, 1.0, -0.15], [0, 7.5, -0.3], [0, 1.3, 2.3]]), 0.96, 0.94, 0.9))
  parts.push(paint(sail([[0, 1.2, -0.7], [0, 6.6, -0.55], [0, 1.2, -2.2]]), 0.93, 0.9, 0.86))
  return mergeParts(parts) ?? new THREE.BufferGeometry()
}

// ============================================================================
// 海岸场景构建
// ============================================================================

export interface CoastShowcaseHandle {
  update(time: number, camera?: THREE.Camera): void
  applyAtmosphere(scene: THREE.Scene): void
  /**
   * 用本场景的真实天空 + 太阳烘焙环境反射（PMREM）。
   * 通用环境贴图和晚霞天空对不上，车漆里映出来的是「另一片天」；换成真实天空后清漆反射才可信。
   */
  createEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget
  dispose(): void
}

export function buildCoastShowcase(group: THREE.Group, model: TrackModel, maxAnisotropy = 4): CoastShowcaseHandle {
  const disposables: Array<{ dispose(): void }> = []
  const totalS = model.totalLength
  const zAt = (s: number): number => 40 - s
  const zStart = zAt(-60) // 起点后方延伸
  const zEnd = zAt(totalS + 90)
  const zMid = (zStart + zEnd) / 2
  const zSpan = zStart - zEnd
  const fogColor = new THREE.Color(0xd9a37c)

  // ---------------- 天空穹顶 ----------------
  const skyTex = createSkyDomeTexture()
  // 相机 far = 1300：天空穹顶半径 1000 且每帧跟随相机（保证永远不会被远裁剪面切出黑洞）
  const skyGeo = new THREE.SphereGeometry(1000, 40, 20)
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })
  const sky = new THREE.Mesh(skyGeo, skyMat)
  sky.renderOrder = -10
  sky.frustumCulled = false
  group.add(sky)
  disposables.push(skyTex, skyGeo, skyMat)

  // 太阳（世界方向与主光一致：前方偏左海面上空的低角度夕阳）
  const sunDir = new THREE.Vector3(-46, 30, -62).normalize()
  const glowTex = createGlowTexture('rgba(255,250,235,1)', 'rgba(255,200,130,0.55)')
  disposables.push(glowTex)
  const sunMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false })
  const sunSprite = new THREE.Sprite(sunMat)
  sunSprite.position.copy(sunDir).multiplyScalar(900)
  sunSprite.scale.set(260, 260, 1)
  sunSprite.renderOrder = -9
  group.add(sunSprite)
  disposables.push(sunMat)
  const sunCoreMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })
  const sunCore = new THREE.Sprite(sunCoreMat)
  sunCore.position.copy(sunDir).multiplyScalar(895)
  sunCore.scale.set(74, 74, 1)
  sunCore.renderOrder = -8
  group.add(sunCore)
  disposables.push(sunCoreMat)

  // ---------------- 海面（自定义着色器：深浅渐变 / 波光 / 岸线浪花 / 远处雾化） ----------------
  const seaUniforms = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uSunDir: { value: sunDir.clone() },
    uFog: { value: fogColor },
    uShoreX: { value: -22.0 }
  }
  const seaMat = new THREE.ShaderMaterial({
    uniforms: seaUniforms,
    transparent: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform vec3 uCam;
      uniform vec3 uSunDir;
      uniform vec3 uFog;
      uniform float uShoreX;
      varying vec3 vWorld;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y);
      }
      float waveH(vec2 p, float t){
        return sin(p.x * 0.32 + t * 1.25) * 0.5
             + sin(p.y * 0.24 - t * 1.05 + p.x * 0.1) * 0.42
             + sin((p.x + p.y) * 0.62 + t * 2.1) * 0.24
             + noise(p * 0.55 + vec2(t * 0.35, -t * 0.22)) * 0.55;
      }
      void main() {
        vec2 p = vWorld.xz;
        float distShore = uShoreX - p.x;             // >0 为离岸方向
        float depth = clamp(distShore / 240.0, 0.0, 1.0);
        vec3 shallow = vec3(0.10, 0.42, 0.50);
        vec3 midSea = vec3(0.045, 0.23, 0.38);
        vec3 deep = vec3(0.018, 0.105, 0.235);
        vec3 col = mix(shallow, midSea, smoothstep(0.0, 0.25, depth));
        col = mix(col, deep, smoothstep(0.18, 0.85, depth));
        // 波纹法线（有限差分）
        float e = 1.2;
        float h0 = waveH(p, uTime);
        float hx = waveH(p + vec2(e, 0.0), uTime);
        float hz = waveH(p + vec2(0.0, e), uTime);
        vec3 n = normalize(vec3((h0 - hx) * 0.55, 1.0, (h0 - hz) * 0.55));
        vec3 viewDir = normalize(uCam - vWorld);
        // 太阳高光 / 波光
        vec3 refl = reflect(-normalize(uSunDir), n);
        float spec = pow(max(dot(refl, viewDir), 0.0), 120.0);
        float glint = pow(max(dot(refl, viewDir), 0.0), 18.0) * 0.35;
        float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
        vec3 skyRef = mix(vec3(0.35,0.48,0.66), vec3(0.98,0.64,0.4), 0.45);
        col = mix(col, skyRef, fres * 0.55);
        col += vec3(1.0, 0.82, 0.56) * (spec * 2.4 + glint) * (0.35 + 0.65 * depth);
        // 岸线浪花（两层正弦扰动 + 噪点）
        float wob = sin(p.y * 0.11 + uTime * 0.6) * 3.0 + sin(p.y * 0.31 - uTime * 0.9) * 1.2;
        float shoreLine = uShoreX + wob;
        float foam = smoothstep(shoreLine + 5.5, shoreLine - 0.5, p.x) * smoothstep(shoreLine - 5.0, shoreLine - 0.2, p.x);
        float foamNoise = noise(p * vec2(0.5, 0.22) + vec2(uTime * 0.25, 0.0));
        foam = clamp(foam * (0.55 + foamNoise * 0.9), 0.0, 1.0);
        col = mix(col, vec3(0.92, 0.95, 0.96), foam * 0.85);
        // 远处大气雾化（与场景 Fog 同色）
        float dist = length(uCam - vWorld);
        float f = 1.0 - exp(-dist * 0.00105);
        col = mix(col, uFog, clamp(f, 0.0, 0.92));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  })
  const seaGeo = new THREE.PlaneGeometry(1200, 1500, 1, 1)
  seaGeo.rotateX(-Math.PI / 2)
  const sea = new THREE.Mesh(seaGeo, seaMat)
  // 只铺在道路左侧（x ≤ -40 以外全为海面），远处由雾色与天空下缘融合
  sea.position.set(-640, -2.55, zMid - 60)
  sea.frustumCulled = false
  group.add(sea)
  disposables.push(seaGeo, seaMat)

  // ---------------- 地形细节贴图（反照率斑驳 + 法线），地形与远山共用 ----------------
  const detail = createTerrainDetailTextures(maxAnisotropy)
  disposables.push(detail.albedo, detail.normal)

  // ---------------- 地形：右侧灌木丘陵 ----------------
  const buildTerrain = (
    x0: number,
    x1: number,
    segX: number,
    segZ: number,
    heightAt: (x: number, z: number) => number,
    colorAt: (x: number, z: number, y: number) => [number, number, number]
  ): THREE.Mesh => {
    const nx = segX + 1
    const nz = segZ + 1
    const positions = new Float32Array(nx * nz * 3)
    const colors = new Float32Array(nx * nz * 3)
    const uvs = new Float32Array(nx * nz * 2)
    const indices: number[] = []
    for (let iz = 0; iz < nz; iz++) {
      const z = zStart + (zEnd - zStart) * (iz / segZ)
      for (let ix = 0; ix < nx; ix++) {
        const x = x0 + (x1 - x0) * (ix / segX)
        const y = heightAt(x, z)
        const i = iz * nx + ix
        positions[i * 3] = x
        positions[i * 3 + 1] = y
        positions[i * 3 + 2] = z
        const col = colorAt(x, z, y)
        colors[i * 3] = col[0]
        colors[i * 3 + 1] = col[1]
        colors[i * 3 + 2] = col[2]
        // 世界坐标平铺：细节贴图不随网格密度变化，近处 9m 一个周期
        uvs[i * 2] = x / 9
        uvs[i * 2 + 1] = z / 9
      }
    }
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * nx + ix
        const b = a + 1
        const c = a + nx
        const d = c + 1
        // iz 增大方向为 -Z、ix 增大为 +X：a,b,c / b,d,c 使法线朝上（+Y）
        indices.push(a, b, c, b, d, c)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detail.albedo,
      normalMap: detail.normal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.93,
      metalness: 0.0,
      envMapIntensity: 0.35
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    group.add(mesh)
    disposables.push(geo, mat)
    return mesh
  }

  const rightColor = (x: number, z: number, y: number): [number, number, number] => {
    const dx = x - 8.6
    if (dx < 1.6) return [0.4, 0.37, 0.31] // 路肩外的碎石带
    const n = fbm(x * 0.09 + 3, z * 0.09 + 5, 3)
    const patch = fbm(x * 0.026 + 21, z * 0.026 + 9, 2)
    const dry = clamp((y - 2) / 10, 0, 1)
    // 干草橄榄绿丘陵：大块深浅斑 + 高处露岩
    const rock = smoothstep(0.6, 0.8, n) * clamp(y / 9, 0.15, 1)
    let r = 0.23 + patch * 0.16 + dry * 0.14
    let g = 0.3 + patch * 0.15 + dry * 0.02
    let b = 0.13 + patch * 0.05
    r = r * (1 - rock) + 0.46 * rock
    g = g * (1 - rock) + 0.42 * rock
    b = b * (1 - rock) + 0.37 * rock
    return [r, g, b]
  }
  buildTerrain(8.6, 150, 42, 130, (x, z) => {
    const dx = Math.max(0, x - 8.6)
    const t = smoothstep(0.2, 70, dx)
    const hills = fbm(x * 0.021 + 11, z * 0.023 + 7, 3) * 26 * t
    const roll = Math.sin(z * 0.017 + 1.2) * 2.4 * smoothstep(2, 34, dx)
    const ridge = smoothstep(26, 120, dx) * 16
    return -0.08 + smoothstep(0.2, 7, dx) * 0.55 + hills + roll + ridge
  }, rightColor)

  // ---------------- 地形：左侧海滩 + 岬角（伸入海中的高地） ----------------
  const headland = (z: number, zc: number, zw: number): number => Math.exp(-Math.pow((z - zc) / zw, 2))
  const leftHeight = (x: number, z: number): number => {
    const dx = Math.max(0, -x - 8.8) // 离路肩的水平距离
    const baseSlope = -0.05 - smoothstep(0, 6, dx) * 0.55 - smoothstep(5, 16, dx) * 2.1 - smoothstep(16, 44, dx) * 1.5
    // 三个岬角：z=-170（灯塔）、z=-610、z=-930
    const hl = Math.max(headland(z, -175, 46) * 15, headland(z, -615, 78) * 24, headland(z, -940, 120) * 17)
    const hlShape = hl * smoothstep(3, 15, dx) * (0.55 + 0.45 * fbm(x * 0.05 + 5, z * 0.05 + 9, 3)) * (1 - smoothstep(34, 58, dx) * 0.55)
    const rough = (fbm(x * 0.12, z * 0.12, 2) - 0.5) * 0.6 * smoothstep(1, 5, dx)
    return baseSlope + hlShape + rough
  }
  const leftColor = (x: number, z: number, y: number): [number, number, number] => {
    const dx = Math.max(0, -x - 8.8)
    if (y < -2.2) return [0.36, 0.3, 0.22] // 水下 / 湿沙
    if (y < -0.75) return [0.76, 0.66, 0.5] // 沙滩
    const n = fbm(x * 0.11 + 1, z * 0.11 + 4, 2)
    if (y > 1.4 || dx > 12) {
      const strata = 0.5 + 0.5 * Math.sin(y * 2.2 + n * 5)
      if (y > 3.4 || strata > 0.34) {
        return [0.56 - strata * 0.1, 0.49 - strata * 0.08, 0.4 - strata * 0.06] // 暖色层岩
      }
    }
    return [0.24 + n * 0.1, 0.32 + n * 0.1, 0.16 + n * 0.04] // 海滨草地
  }
  buildTerrain(-74, -8.8, 34, 126, leftHeight, leftColor)

  // ---------------- 远景山脊 / 岛屿（真正的噪声高度场，不是单个三角） ----------------
  const buildRidge = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    seed: number,
    low: [number, number, number],
    high: [number, number, number],
    segX = 56,
    segZ = 12
  ): void => {
    const nx = segX + 1
    const nz = segZ + 1
    const positions = new Float32Array(nx * nz * 3)
    const colors = new Float32Array(nx * nz * 3)
    const uvs = new Float32Array(nx * nz * 2)
    const indices: number[] = []
    for (let iz = 0; iz < nz; iz++) {
      const v = iz / segZ
      const z = cz + (v - 0.5) * d
      for (let ix = 0; ix < nx; ix++) {
        const u = ix / segX
        const x = cx + (u - 0.5) * w
        uvs[(iz * nx + ix) * 2] = x / 55
        uvs[(iz * nx + ix) * 2 + 1] = z / 55
        const env = Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.55) * Math.pow(Math.sin(Math.PI * clamp(v, 0, 1)), 0.5)
        const ridged = 1 - Math.abs(fbm(x * 0.0045 + seed, z * 0.0045 + seed * 2, 4) * 2 - 1)
        const peaks = ridged * ridged * 0.9 + fbm(x * 0.012 + seed, z * 0.012, 3) * 0.35
        const y = -3 + env * peaks * h
        const i = iz * nx + ix
        positions[i * 3] = x
        positions[i * 3 + 1] = y
        positions[i * 3 + 2] = z
        const t = clamp(y / h, 0, 1)
        colors[i * 3] = low[0] + (high[0] - low[0]) * t
        colors[i * 3 + 1] = low[1] + (high[1] - low[1]) * t
        colors[i * 3 + 2] = low[2] + (high[2] - low[2]) * t
      }
    }
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * nx + ix
        const b = a + 1
        const c = a + nx
        const dd = c + 1
        indices.push(a, b, c, b, dd, c)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detail.albedo,
      normalMap: detail.normal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.25
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    group.add(mesh)
    disposables.push(geo, mat)
  }
  // 注意：相机远裁剪面 1300m，所有远景都放在任一赛道位置 1250m 以内，避免被裁剪出空洞
  // 正前方远山（路的尽头，封住视野）
  buildRidge(40, -1070, 2200, 240, 205, 1.7, [0.32, 0.32, 0.34], [0.62, 0.52, 0.47], 86, 10)
  // 海对岸岛屿链（左侧远景）
  buildRidge(-620, -420, 520, 900, 150, 4.2, [0.26, 0.34, 0.36], [0.52, 0.47, 0.46], 32, 36)
  buildRidge(-260, -1040, 360, 150, 85, 7.9, [0.22, 0.3, 0.34], [0.42, 0.4, 0.44], 24, 6)
  // 右侧远山
  buildRidge(420, -420, 420, 1180, 190, 11.3, [0.3, 0.3, 0.32], [0.58, 0.5, 0.46], 24, 34)

  // ---------------- 护栏：W 型波形梁 + 立柱 + 反光片 ----------------
  const railStartS = 8
  const railEndS = totalS - 16
  {
    const profile: Array<[number, number]> = [
      [0, 0.42],
      [0.055, 0.47],
      [0.005, 0.52],
      [0.06, 0.58],
      [0.005, 0.64],
      [0.055, 0.69],
      [0, 0.745]
    ]
    const step = 4
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xbcc5cf, metalness: 0.86, roughness: 0.34, side: THREE.DoubleSide, envMapIntensity: 1.0 })
    disposables.push(metalMat)
    for (const side of [-1, 1] as const) {
      const positions: number[] = []
      const indices: number[] = []
      const railBaseX = side * 7.5
      const rows: number[] = []
      for (let s = railStartS; s <= railEndS; s += step) {
        const z = zAt(s)
        const rowStart = positions.length / 3
        for (const [off, y] of profile) {
          // 波形朝向路面一侧凸出
          positions.push(railBaseX + side * off, y, z)
        }
        rows.push(rowStart)
      }
      const P = profile.length
      for (let r = 0; r < rows.length - 1; r++) {
        const a0 = rows[r]
        const b0 = rows[r + 1]
        for (let k = 0; k < P - 1; k++) {
          const a = a0 + k
          const b = b0 + k
          const c = a0 + k + 1
          const d = b0 + k + 1
          indices.push(a, c, b, c, d, b)
        }
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geo.setIndex(indices)
      geo.computeVertexNormals()
      const mesh = new THREE.Mesh(geo, metalMat)
      group.add(mesh)
      disposables.push(geo)
    }
    // 立柱
    const postParts: THREE.BufferGeometry[] = []
    const postGeo = new THREE.BoxGeometry(0.11, 0.8, 0.13)
    const postMatrices: THREE.Matrix4[] = []
    const reflParts: THREE.BufferGeometry[] = []
    const dummy = new THREE.Object3D()
    for (let s = railStartS; s <= railEndS; s += 4) {
      for (const side of [-1, 1] as const) {
        dummy.position.set(side * 7.66, 0.4, zAt(s))
        dummy.rotation.set(0, 0, 0)
        dummy.updateMatrix()
        postMatrices.push(dummy.matrix.clone())
        if (Math.round(s / 4) % 2 === 0) {
          const refl = new THREE.BoxGeometry(0.04, 0.1, 0.14)
          refl.translate(side * 7.44, 0.72, zAt(s))
          reflParts.push(refl)
        }
      }
    }
    const postMat = new THREE.MeshStandardMaterial({ color: 0x8a939c, metalness: 0.75, roughness: 0.42 })
    const posts = new THREE.InstancedMesh(postGeo, postMat, postMatrices.length)
    postMatrices.forEach((m, i) => posts.setMatrixAt(i, m))
    posts.instanceMatrix.needsUpdate = true
    group.add(posts)
    disposables.push(postGeo, postMat)
    void postParts
    const reflMerged = reflParts.length > 0 ? mergeParts(reflParts) : null
    if (reflMerged) {
      const reflMat = new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false })
      const reflMesh = new THREE.Mesh(reflMerged, reflMat)
      group.add(reflMesh)
      disposables.push(reflMerged, reflMat)
    }
  }

  // ---------------- 震动带（红白路缘） ----------------
  {
    const rumbleTex = createRumbleTexture()
    rumbleTex.repeat.set(1, 190)
    const mat = new THREE.MeshStandardMaterial({ map: rumbleTex, roughness: 0.8, metalness: 0.05 })
    disposables.push(rumbleTex, mat)
    for (const side of [-1, 1] as const) {
      const geo = new THREE.PlaneGeometry(0.46, railEndS - railStartS + 6, 1, 1)
      geo.rotateX(-Math.PI / 2)
      const m = new THREE.Mesh(geo, mat)
      m.position.set(side * 7.14, 0.018, zAt((railStartS + railEndS) / 2))
      group.add(m)
      disposables.push(geo)
    }
  }

  // ---------------- 路灯（弯臂高杆 + 灯头 + 光晕 + 路面光池） ----------------
  {
    const poles: THREE.BufferGeometry[] = []
    const heads: THREE.BufferGeometry[] = []
    const poolParts: THREE.BufferGeometry[] = []
    const glows: THREE.Sprite[] = []
    const poolPositions: Array<{ x: number; z: number }> = []
    const lampZs: number[] = []
    for (let s = 30; s <= totalS - 30; s += 42) lampZs.push(zAt(s))
    lampZs.forEach((z, idx) => {
      const side = idx % 2 === 0 ? 1 : -1
      const px = side * 8.35
      const pole = new THREE.CylinderGeometry(0.075, 0.14, 9.4, 8)
      pole.translate(px, 4.7, z)
      poles.push(pole)
      // 弯臂：四分之一圆环（从杆顶向内弯出 2.2m）
      const arm = new THREE.TorusGeometry(2.1, 0.055, 6, 12, Math.PI * 0.5)
      // 圆环在 XY 平面：让弧从竖直方向转向道路内侧（-side * X）
      arm.rotateZ(side > 0 ? Math.PI * 0.5 : Math.PI)
      if (side > 0) arm.rotateY(Math.PI)
      else arm.rotateY(Math.PI)
      arm.translate(px, 9.4 - 0.0 - 0.0, z)
      // 调整：直接把圆环中心放在 (px - side*0, 9.4, z) 附近，弧端伸向路面上方
      const lampX = px - side * 2.1
      const head = new THREE.BoxGeometry(0.72, 0.12, 0.34)
      head.translate(lampX, 11.42, z)
      heads.push(head)
      poolPositions.push({ x: lampX, z })
      // 光晕 sprite
      const gm = new THREE.SpriteMaterial({ map: glowTex, color: 0xffd9a0, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
      const sp = new THREE.Sprite(gm)
      sp.position.set(lampX, 11.36, z)
      sp.scale.set(2.6, 2.6, 1)
      group.add(sp)
      glows.push(sp)
      disposables.push(gm)
      // 路面光池
      const pg = new THREE.PlaneGeometry(9.2, 6.2).rotateX(-Math.PI / 2)
      pg.translate(lampX * 0.82, 0.03, z)
      poolParts.push(pg)
    })
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3d444d, metalness: 0.7, roughness: 0.4 })
    const headMat = new THREE.MeshStandardMaterial({ color: 0x15181c, emissive: 0xfff0d2, emissiveIntensity: 3.0, roughness: 0.35, toneMapped: false })
    const poleMesh = new THREE.Mesh(mergeParts(poles) ?? new THREE.BufferGeometry(), poleMat)
    const headMesh = new THREE.Mesh(mergeParts(heads) ?? new THREE.BufferGeometry(), headMat)
    group.add(poleMesh, headMesh)
    disposables.push(poleMat, headMat, poleMesh.geometry, headMesh.geometry)
    // 光池合并
    const poolTex = createLampPoolTexture()
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffcf9a, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false })
    const poolGeo = mergeParts(poolParts)
    if (poolGeo) {
      const poolMesh = new THREE.Mesh(poolGeo, poolMat)
      poolMesh.renderOrder = 2
      group.add(poolMesh)
      disposables.push(poolGeo, poolMat)
    }
    disposables.push(poolTex)
  }

  // ---------------- 龙门指路牌（3 座） ----------------
  {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4a525c, metalness: 0.75, roughness: 0.4 })
    disposables.push(steelMat)
    const signs: Array<{ s: number; tex: THREE.CanvasTexture; w: number }> = [
      { s: 168, tex: createHighwaySignTexture(['海岸大道', '观景台 2km'], 'COAST AVE · VIEW POINT', 'up'), w: 7.4 },
      { s: 452, tex: createHighwaySignTexture(['极速路段', '请控速 100'], 'SPEED ZONE · 100', 'up'), w: 6.4 },
      { s: 728, tex: createHighwaySignTexture(['终点 500m', '海岸赛车节'], 'FINISH · RACE FEST', 'upright'), w: 6.8 }
    ]
    for (const sg of signs) {
      const z = zAt(sg.s)
      const g = new THREE.Group()
      // 两侧立柱 + 横桁架
      const parts: THREE.BufferGeometry[] = []
      const span = 8.1
      for (const side of [-1, 1]) {
        const post = new THREE.CylinderGeometry(0.16, 0.2, 7.8, 10)
        post.translate(side * span, 3.9, 0)
        parts.push(post)
        const foot = new THREE.BoxGeometry(0.6, 0.24, 0.6)
        foot.translate(side * span, 0.12, 0)
        parts.push(foot)
      }
      const beam = new THREE.BoxGeometry(span * 2 + 0.4, 0.34, 0.3)
      beam.translate(0, 6.55, 0)
      parts.push(beam)
      const beam2 = new THREE.BoxGeometry(span * 2 + 0.4, 0.16, 0.22)
      beam2.translate(0, 7.55, 0)
      parts.push(beam2)
      const frame = new THREE.Mesh(mergeParts(parts) ?? new THREE.BufferGeometry(), steelMat)
      frame.castShadow = true
      g.add(frame)
      disposables.push(frame.geometry)
      // 牌面（朝向驶来的玩家：法线 +Z）
      const boardMat = new THREE.MeshStandardMaterial({ map: sg.tex, roughness: 0.55, metalness: 0.1, emissive: 0xffffff, emissiveMap: sg.tex, emissiveIntensity: 0.22 })
      const board = new THREE.Mesh(new THREE.PlaneGeometry(sg.w, sg.w * 0.4375), boardMat)
      board.position.set(0, 5.95, 0.22)
      g.add(board)
      disposables.push(sg.tex, boardMat, board.geometry)
      const backMat = new THREE.MeshStandardMaterial({ color: 0x2c323a, metalness: 0.6, roughness: 0.5 })
      const back = new THREE.Mesh(new THREE.PlaneGeometry(sg.w, sg.w * 0.4375), backMat)
      back.position.set(0, 5.95, 0.16)
      back.rotation.y = Math.PI
      g.add(back)
      disposables.push(backMat, back.geometry)
      g.position.set(0, 0, z)
      group.add(g)
    }
  }

  // ---------------- 广告牌（3 块，右侧山脚，朝向来车方向略斜） ----------------
  {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x444b54, metalness: 0.7, roughness: 0.45 })
    disposables.push(steelMat)
    const specs: Array<{ s: number; kind: 0 | 1 | 2; x: number; rot: number }> = [
      { s: 110, kind: 0, x: 15.5, rot: -0.42 },
      { s: 385, kind: 1, x: 16.5, rot: -0.38 },
      { s: 655, kind: 2, x: 16.0, rot: -0.44 }
    ]
    for (const sp of specs) {
      const z = zAt(sp.s)
      const g = new THREE.Group()
      const legParts: THREE.BufferGeometry[] = []
      for (const lx of [-3.1, 0, 3.1]) {
        const leg = new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8)
        leg.translate(lx, 3.1, 0)
        legParts.push(leg)
        const brace = new THREE.BoxGeometry(0.08, 0.08, 1.4)
        brace.rotateX(0.5)
        brace.translate(lx, 3.0, 0.55)
        legParts.push(brace)
      }
      const legs = new THREE.Mesh(mergeParts(legParts) ?? new THREE.BufferGeometry(), steelMat)
      g.add(legs)
      disposables.push(legs.geometry)
      const tex = createBillboardTexture(sp.kind)
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.05, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 })
      const board = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.0), mat)
      board.position.set(0, 7.4, 0.08)
      g.add(board)
      disposables.push(tex, mat, board.geometry)
      const backMat = new THREE.MeshStandardMaterial({ color: 0x252a31, metalness: 0.55, roughness: 0.55 })
      const back = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.0), backMat)
      back.position.set(0, 7.4, 0.02)
      back.rotation.y = Math.PI
      g.add(back)
      disposables.push(backMat, back.geometry)
      g.position.set(sp.x, 0.6, z)
      g.rotation.y = sp.rot
      group.add(g)
    }
  }

  // ---------------- 起点旗阵（右侧 6 面刀旗） ----------------
  {
    const colors = [0xff6a2a, 0x3ad7ff, 0xffd166]
    const flagCanvases = colors.map((col) => {
      const c = makeCanvas(64, 160)
      if (!c) return null
      const { canvas, ctx } = c
      ctx.fillStyle = '#' + col.toString(16).padStart(6, '0')
      ctx.fillRect(0, 0, 64, 160)
      ctx.fillStyle = 'rgba(255,255,255,0.9)'
      ctx.font = 'italic 900 26px Arial'
      ctx.save()
      ctx.translate(40, 130)
      ctx.rotate(-Math.PI / 2)
      ctx.fillText('EXTREME RUSH', 0, 0)
      ctx.restore()
      return canvasTex(canvas)
    })
    for (let i = 0; i < 6; i++) {
      const z = zAt(34 + i * 8)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 5.2, 6), new THREE.MeshStandardMaterial({ color: 0x555c66, metalness: 0.7, roughness: 0.4 }))
      pole.position.set(8.55, 2.6, z)
      group.add(pole)
      disposables.push(pole.geometry, pole.material as THREE.Material)
      const tex = flagCanvases[i % flagCanvases.length]
      if (tex) {
        const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, metalness: 0, side: THREE.DoubleSide })
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 3.1), mat)
        flag.position.set(8.0, 3.5, z)
        flag.rotation.y = Math.PI / 2 + 0.1
        group.add(flag)
        disposables.push(tex, mat, flag.geometry)
      }
    }
  }

  // ---------------- 棕榈树（2 种，InstancedMesh） ----------------
  {
    const palmMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide })
    disposables.push(palmMat)
    const variants = [buildPalmGeometry(11, 6.8), buildPalmGeometry(37, 8.4)]
    variants.forEach((geo) => disposables.push(geo))
    let seed = 77123
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    const placements: Array<Array<{ x: number; y: number; z: number; s: number; r: number }>> = [[], []]
    // 左侧草带（护栏外 10~13m 处，避开岬角岩壁与海面）
    for (let s = 28; s <= totalS - 30; s += 13) {
      const z = zAt(s)
      const x = -10.4 - rnd() * 3.0
      const y = leftHeight(x, z)
      if (y > -0.5 && y < 3.5) placements[0].push({ x, y, z, s: 0.85 + rnd() * 0.35, r: rnd() * Math.PI * 2 })
      // 右侧丘陵
      const x2 = 11.5 + rnd() * 17
      const z2 = z + (rnd() - 0.5) * 8
      const y2 = -0.08 + smoothstep(0.2, 7, Math.max(0, x2 - 8.6)) * 0.55 + fbm(x2 * 0.021 + 11, z2 * 0.023 + 7, 3) * 26 * smoothstep(0.2, 70, Math.max(0, x2 - 8.6)) + Math.sin(z2 * 0.017 + 1.2) * 2.4 * smoothstep(2, 34, Math.max(0, x2 - 8.6))
      if (x2 > 12 && x2 < 27) placements[1].push({ x: x2, y: y2, z: z2, s: 0.8 + rnd() * 0.4, r: rnd() * Math.PI * 2 })
    }
    variants.forEach((geo, vi) => {
      const list = placements[vi]
      if (list.length === 0) return
      const mesh = new THREE.InstancedMesh(geo, palmMat, list.length)
      const dummy = new THREE.Object3D()
      list.forEach((p, i) => {
        dummy.position.set(p.x, p.y - 0.05, p.z)
        dummy.rotation.set(0, p.r, 0)
        dummy.scale.setScalar(p.s)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      })
      mesh.instanceMatrix.needsUpdate = true
      mesh.castShadow = true
      group.add(mesh)
      disposables.push(mesh)
    })
  }

  // ---------------- 礁石 / 灌木（InstancedMesh） ----------------
  {
    const rockGeo = buildRockGeometry(3, 1)
    const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02, flatShading: true })
    const rocks: Array<{ x: number; y: number; z: number; s: number; r: number; sy: number }> = []
    let seed = 9127
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 86; i++) {
      const s = 10 + rnd() * (totalS - 30)
      const z = zAt(s)
      if (i % 2 === 0) {
        const x = -9.6 - rnd() * 12
        const y = leftHeight(x, z)
        rocks.push({ x, y: y + 0.05, z, s: 0.5 + rnd() * 1.5, r: rnd() * 6.28, sy: 0.6 + rnd() * 0.5 })
      } else {
        const x = 10.5 + rnd() * 26
        const dx = Math.max(0, x - 8.6)
        const y = -0.08 + smoothstep(0.2, 7, dx) * 0.55 + fbm(x * 0.021 + 11, z * 0.023 + 7, 3) * 26 * smoothstep(0.2, 70, dx) + Math.sin(z * 0.017 + 1.2) * 2.4 * smoothstep(2, 34, dx)
        rocks.push({ x, y: y + 0.1, z, s: 0.45 + rnd() * 1.2, r: rnd() * 6.28, sy: 0.6 + rnd() * 0.4 })
      }
    }
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length)
    const dummy = new THREE.Object3D()
    rocks.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z)
      dummy.rotation.set(0, p.r, 0)
      dummy.scale.set(p.s, p.s * p.sy, p.s * 1.1)
      dummy.updateMatrix()
      rockMesh.setMatrixAt(i, dummy.matrix)
    })
    rockMesh.instanceMatrix.needsUpdate = true
    rockMesh.castShadow = true
    group.add(rockMesh)
    disposables.push(rockGeo, rockMat, rockMesh)

    const bushGeo = buildBushGeometry(5)
    const bushMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true })
    const bushes: Array<{ x: number; y: number; z: number; s: number; r: number }> = []
    for (let i = 0; i < 150; i++) {
      const s = 14 + rnd() * (totalS - 40)
      const z = zAt(s)
      const x = 9.6 + rnd() * 30
      const dx = Math.max(0, x - 8.6)
      const y = -0.08 + smoothstep(0.2, 7, dx) * 0.55 + fbm(x * 0.021 + 11, z * 0.023 + 7, 3) * 26 * smoothstep(0.2, 70, dx) + Math.sin(z * 0.017 + 1.2) * 2.4 * smoothstep(2, 34, dx)
      bushes.push({ x, y, z, s: 0.7 + rnd() * 1.0, r: rnd() * 6.28 })
    }
    const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushes.length)
    bushes.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z)
      dummy.rotation.set(0, p.r, 0)
      dummy.scale.setScalar(p.s)
      dummy.updateMatrix()
      bushMesh.setMatrixAt(i, dummy.matrix)
    })
    bushMesh.instanceMatrix.needsUpdate = true
    group.add(bushMesh)
    disposables.push(bushGeo, bushMat, bushMesh)
  }

  // ---------------- 灯塔（第一处岬角上，带光晕与旋转光束感） ----------------
  {
    const lhX = -30
    const lhZ = -175
    const baseY = leftHeight(lhX, lhZ)
    const g = new THREE.Group()
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.7, metalness: 0.05 })
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc72a2a, roughness: 0.65, metalness: 0.05 })
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c3238, roughness: 0.5, metalness: 0.5 })
    disposables.push(bodyMat, redMat, darkMat)
    const bands: Array<[number, number, THREE.Material]> = [
      [0, 3.4, bodyMat],
      [3.4, 2.4, redMat],
      [5.8, 2.4, bodyMat],
      [8.2, 2.4, redMat]
    ]
    let yAcc = 0
    for (const [yb, h, mat] of bands) {
      const rTop = 1.6 - ((yb + h) / 10.6) * 0.6
      const rBot = 1.6 - (yb / 10.6) * 0.6
      const geo = new THREE.CylinderGeometry(rTop, rBot, h, 18)
      geo.translate(0, yb + h / 2, 0)
      const m = new THREE.Mesh(geo, mat)
      m.castShadow = true
      g.add(m)
      disposables.push(geo)
      yAcc = yb + h
    }
    const galleryGeo = new THREE.CylinderGeometry(2.05, 2.05, 0.3, 18)
    galleryGeo.translate(0, yAcc + 0.15, 0)
    g.add(new THREE.Mesh(galleryGeo, darkMat))
    disposables.push(galleryGeo)
    const lampGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.5, 12)
    lampGeo.translate(0, yAcc + 1.05, 0)
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffd27a, emissiveIntensity: 3.2, roughness: 0.3, toneMapped: false })
    g.add(new THREE.Mesh(lampGeo, lampMat))
    disposables.push(lampGeo, lampMat)
    const roofGeo = new THREE.ConeGeometry(1.35, 1.3, 12)
    roofGeo.translate(0, yAcc + 2.45, 0)
    g.add(new THREE.Mesh(roofGeo, darkMat))
    disposables.push(roofGeo)
    const beaconMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffe2a8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    const beacon = new THREE.Sprite(beaconMat)
    beacon.position.set(0, yAcc + 1.05, 0)
    beacon.scale.set(9, 9, 1)
    g.add(beacon)
    disposables.push(beaconMat)
    g.position.set(lhX, baseY - 0.2, lhZ)
    g.scale.setScalar(2.2)
    group.add(g)
    disposables.push(g)
  }

  // ---------------- 帆船（海面上 3 艘） ----------------
  {
    const boatGeo = buildSailboatGeometry()
    const boatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide })
    disposables.push(boatGeo, boatMat)
    const spots: Array<[number, number, number, number]> = [
      [-120, -2.4, -260, 0.7],
      [-200, -2.4, -560, -0.4],
      [-88, -2.4, -690, 1.9]
    ]
    for (const [x, y, z, r] of spots) {
      const boat = new THREE.Mesh(boatGeo, boatMat)
      boat.position.set(x, y, z)
      boat.rotation.y = r
      boat.scale.setScalar(1.6)
      group.add(boat)
    }
  }

  // ---------------- 氛围补光：低角度暖色平行光由 RacingScene 提供；这里加一个海面反光补色 ----------------
  const fill = new THREE.DirectionalLight(0xffa86a, 0.55)
  fill.position.set(-40, 12, -60)
  group.add(fill)
  disposables.push(fill)

  return {
    update(time: number, camera?: THREE.Camera): void {
      // 海面时间 / 相机位置（用于高光与菲涅尔）
      seaUniforms.uTime.value = time
      if (camera) {
        seaUniforms.uCam.value.copy(camera.position)
        // 天空穹顶与太阳跟随相机（保持无限远观感，且始终在远裁剪面以内）
        sky.position.copy(camera.position)
        sunSprite.position.copy(camera.position).addScaledVector(sunDir, 900)
        sunCore.position.copy(camera.position).addScaledVector(sunDir, 895)
      }
    },
    createEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
      const envScene = new THREE.Scene()
      const dome = new THREE.Mesh(skyGeo, skyMat)
      envScene.add(dome)
      // 地面半球：路面 / 海面的平均色，避免车漆下半部映出一片橙色天空
      const groundGeo = new THREE.CircleGeometry(900, 24)
      groundGeo.rotateX(-Math.PI / 2)
      const groundMat = new THREE.MeshBasicMaterial({ color: 0x2b2f38 })
      const ground = new THREE.Mesh(groundGeo, groundMat)
      ground.position.y = -6
      envScene.add(ground)
      // 太阳：HDR 小亮球（PMREM 用半浮点缓冲，>1 的亮度能保留下来），给清漆一个真实的太阳高光
      const sunGeo = new THREE.SphereGeometry(26, 12, 8)
      const sunEnvMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6.4, 3.8) })
      const sunBall = new THREE.Mesh(sunGeo, sunEnvMat)
      sunBall.position.copy(sunDir).multiplyScalar(880)
      envScene.add(sunBall)
      const pmrem = new THREE.PMREMGenerator(renderer)
      const rt = pmrem.fromScene(envScene, 0, 1, 2000)
      pmrem.dispose()
      groundGeo.dispose()
      groundMat.dispose()
      sunGeo.dispose()
      sunEnvMat.dispose()
      return rt
    },
    applyAtmosphere(scene: THREE.Scene): void {
      scene.background = null
      const fog = scene.fog as THREE.Fog | null
      if (fog && typeof fog.color !== 'undefined') {
        fog.color.copy(fogColor)
        fog.near = 140
        fog.far = 1050
      }
    },
    dispose(): void {
      for (const d of disposables) d.dispose()
      disposables.length = 0
    }
  }
}
