// 程序化贴图：全部在运行时用 Canvas 2D 绘制，再上传为 CanvasTexture。
// 设计原因：Android WebView 以 file:// 加载本地页面时 fetch/XHR 被拦截，
// 外部贴图文件在桌面 file:// 下也会被 CORS 拦截；Canvas 生成不产生任何文件请求，
// 也不引入第三方美术素材，版权归属清晰。
import * as THREE from 'three'

/** 创建离屏画布并返回 2D 上下文；WebView 不支持 Canvas 时抛出异常由上层兜底 */
function createCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
} {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 2D 画布上下文（Canvas 不可用）')
  return { canvas, ctx }
}

/** 可复现的伪随机数（线性同余），保证每次启动生成的纹理噪点一致 */
function createRandom(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export type SkyTheme = 'dusk' | 'day' | 'industrial' | 'canyon'

const SKY_PALETTES: Record<SkyTheme, Array<[number, string]>> = {
  dusk: [
    [0.0, '#061530'],
    [0.22, '#0e2f5e'],
    [0.4, '#2a5b8f'],
    [0.47, '#c97f5e'],
    [0.52, '#f7ad63'],
    [0.56, '#e09a6a'],
    [0.62, '#c98a63'],
    [1.0, '#c98a63']
  ],
  day: [
    [0.0, '#1c5aa6'],
    [0.28, '#3f86cf'],
    [0.48, '#83bdec'],
    [0.58, '#c8e4fa'],
    [0.7, '#e6f3ff'],
    [1.0, '#cfe6f8']
  ],
  industrial: [
    [0.0, '#14101a'],
    [0.26, '#2a1f2a'],
    [0.44, '#4a3034'],
    [0.54, '#8a4f38'],
    [0.6, '#c27646'],
    [0.68, '#8a5238'],
    [1.0, '#4a3128']
  ],
  canyon: [
    [0.0, '#173a68'],
    [0.26, '#3e6f9e'],
    [0.44, '#b98a6a'],
    [0.52, '#e2a97a'],
    [0.6, '#f4c489'],
    [0.7, '#dba474'],
    [1.0, '#c9966c']
  ]
}

/** 天空与远景渐变背景（场景背景贴图，不占场景几何与深度） */
export function createSkyTexture(theme: SkyTheme = 'dusk'): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(8, 512)
  const g = ctx.createLinearGradient(0, 0, 0, 512)
  for (const [stop, color] of SKY_PALETTES[theme]) g.addColorStop(stop, color)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 8, 512)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearFilter
  tex.generateMipmaps = false
  return tex
}

/**
 * 环境反射贴图（等距柱状投影小图）：用于 PMREM 生成 scene.environment，
 * 让金属车漆 / 护栏 / 玻璃有环境反光，而不是只靠直接光导致金属发黑。
 */
export function createEnvironmentTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(128, 64)
  const g = ctx.createLinearGradient(0, 0, 0, 64)
  g.addColorStop(0.0, '#1a3a6a')
  g.addColorStop(0.32, '#7fa8d6')
  g.addColorStop(0.47, '#ffc286')
  g.addColorStop(0.5, '#ffb070')
  g.addColorStop(0.56, '#39536e')
  g.addColorStop(0.75, '#1c3350')
  g.addColorStop(1.0, '#12253c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 64)
  const tex = new THREE.CanvasTexture(canvas)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/**
 * 路面贴图：把「4 车道沥青路面 + 两侧水泥路肩」画进同一张纹理。
 * 一段纹理代表 17.2m（横向）× 23.5m（纵向），纵向按赛道长度重复。
 * 用单张纹理 + 单个平面，避免多层共面几何在远端产生 Z 冲突。
 */
export function createRoadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const W = 256
  const H = 512
  const { canvas, ctx } = createCanvas(W, H)
  const rand = createRandom(20261226)
  const TOTAL_WIDTH_M = 17.2
  const SHOULDER_M = 1.6
  const pxPerM = W / TOTAL_WIDTH_M
  const shoulderPx = Math.round(SHOULDER_M * pxPerM)

  // 路肩（两侧水泥）
  ctx.fillStyle = '#6b7078'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#7a8089'
  ctx.fillRect(0, 0, pxPerM * 0.35, H)
  ctx.fillRect(W - pxPerM * 0.35, 0, pxPerM * 0.35, H)

  // 沥青路面
  const roadX0 = shoulderPx
  const roadW = W - shoulderPx * 2
  ctx.fillStyle = '#2a2d34'
  ctx.fillRect(roadX0, 0, roadW, H)

  // 沥青颗粒噪点：深浅随机小点模拟骨料质感
  for (let i = 0; i < 2600; i++) {
    const x = roadX0 + rand() * roadW
    const y = rand() * H
    const v = rand()
    ctx.fillStyle = v > 0.5 ? 'rgba(180,190,205,0.10)' : 'rgba(0,0,0,0.20)'
    ctx.fillRect(x, y, 1 + rand() * 1.5, 1 + rand() * 1.5)
  }
  // 路肩污渍
  for (let i = 0; i < 500; i++) {
    const side = rand() > 0.5
    const x = side ? rand() * shoulderPx : W - rand() * shoulderPx
    ctx.fillStyle = 'rgba(40,44,50,0.18)'
    ctx.fillRect(x, rand() * H, 1 + rand() * 2, 1 + rand() * 2)
  }

  // 车道线坐标：路面 14m 宽，4 车道，分隔线在 -3.5 / 0 / +3.5 m
  const roadLeft = roadX0
  const laneX = (xMeters: number): number => roadLeft + ((xMeters + 7) / 14) * roadW

  // 两侧实线（距路缘 0.3m）
  ctx.fillStyle = '#e9edf2'
  const edgeW = 3
  ctx.fillRect(laneX(-6.7) - edgeW / 2, 0, edgeW, H)
  ctx.fillRect(laneX(6.7) - edgeW / 2, 0, edgeW, H)

  // 中间三条虚线：每 23.5m 画 4 段（每段约 3m 线 + 2.9m 空）
  const period = H / 4
  const dashLen = Math.round((3 / 23.5) * H)
  ctx.fillStyle = '#eef1f5'
  for (const xm of [-3.5, 0, 3.5]) {
    const px = laneX(xm) - 1.5
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(px, i * period, 3, dashLen)
    }
  }

  // 轻微整体明暗变化，避免大面积纯色
  const shade = ctx.createLinearGradient(0, 0, W, 0)
  shade.addColorStop(0, 'rgba(0,0,0,0.16)')
  shade.addColorStop(0.12, 'rgba(0,0,0,0)')
  shade.addColorStop(0.88, 'rgba(0,0,0,0)')
  shade.addColorStop(1, 'rgba(0,0,0,0.16)')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, W, H)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy))
  return tex
}

/** 护栏镀锌波纹板贴图：横向明暗条纹模拟 W 型梁的凹凸反光 */
export function createGuardrailTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createCanvas(16, 64)
  const g = ctx.createLinearGradient(0, 0, 0, 64)
  g.addColorStop(0.0, '#9aa3ad')
  g.addColorStop(0.15, '#e2e8ee')
  g.addColorStop(0.3, '#7d868f')
  g.addColorStop(0.5, '#cfd6dd')
  g.addColorStop(0.7, '#6f7880')
  g.addColorStop(0.85, '#b9c2cb')
  g.addColorStop(1.0, '#8a939c')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 16, 64)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 龙门架横幅贴图：深色底 + 强调色文字 */
export function createBannerTexture(
  title: string,
  subtitle: string,
  bg: string,
  accent: string
): THREE.CanvasTexture {
  const W = 1024
  const H = 128
  const { canvas, ctx } = createCanvas(W, H)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // 斜纹装饰带
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, W, 10)
  ctx.fillRect(0, H - 10, W, 10)
  for (let i = -2; i < 20; i++) {
    ctx.save()
    ctx.globalAlpha = 0.16
    ctx.beginPath()
    ctx.moveTo(i * 64, 0)
    ctx.lineTo(i * 64 + 26, 0)
    ctx.lineTo(i * 64 + 26 - 40, H)
    ctx.lineTo(i * 64 - 40, H)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.font = 'italic 900 64px "Arial Black", "Microsoft YaHei", sans-serif'
  ctx.fillText(title, W / 2, H / 2 - 10)
  ctx.fillStyle = accent
  ctx.font = '700 22px "Microsoft YaHei", Arial, sans-serif'
  ctx.fillText(subtitle, W / 2, H / 2 + 40)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** 终点/起点格子旗贴图 */
export function createCheckerTexture(): THREE.CanvasTexture {
  const S = 128
  const { canvas, ctx } = createCanvas(S, S)
  const cell = S / 8
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f2f4f7' : '#121417'
      ctx.fillRect(x * cell, y * cell, cell, cell)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 窄桥木板贴图（阶段 4 D 玩法平衡桥）：纵向木板 + 钉点 */
export function createPlankTexture(): THREE.CanvasTexture {
  const S = 128
  const { canvas, ctx } = createCanvas(S, S)
  const rand = createRandom(4044)
  ctx.fillStyle = '#6b4a2e'
  ctx.fillRect(0, 0, S, S)
  const planks = 6
  const w = S / planks
  for (let i = 0; i < planks; i++) {
    const tone = 0.85 + rand() * 0.3
    ctx.fillStyle = `rgb(${Math.round(104 * tone)}, ${Math.round(72 * tone)}, ${Math.round(44 * tone)})`
    ctx.fillRect(i * w + 1, 0, w - 2, S)
    // 木纹
    for (let k = 0; k < 14; k++) {
      ctx.fillStyle = 'rgba(30,18,8,0.22)'
      ctx.fillRect(i * w + 2 + rand() * (w - 6), rand() * S, 1, 6 + rand() * 26)
    }
    // 两端钉点
    ctx.fillStyle = '#2a2420'
    ctx.fillRect(i * w + w / 2 - 1, 8, 3, 3)
    ctx.fillRect(i * w + w / 2 - 1, S - 12, 3, 3)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** 黄黑警示斜纹贴图（阶段 4：断裂路沿、移动挡板、移动平台边缘） */
export function createHazardStripeTexture(): THREE.CanvasTexture {
  const S = 128
  const { canvas, ctx } = createCanvas(S, S)
  ctx.fillStyle = '#16130c'
  ctx.fillRect(0, 0, S, S)
  ctx.fillStyle = '#f2b21c'
  const stripe = S / 4
  for (let i = -4; i < 8; i++) {
    ctx.beginPath()
    ctx.moveTo(i * stripe * 2, 0)
    ctx.lineTo(i * stripe * 2 + stripe, 0)
    ctx.lineTo(i * stripe * 2 + stripe - S, S)
    ctx.lineTo(i * stripe * 2 - S, S)
    ctx.closePath()
    ctx.fill()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}
