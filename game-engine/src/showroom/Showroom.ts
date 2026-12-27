// ER-008f：3D 展厅（主菜单 / 车库 / 车辆审核共用）
//
// 这次重做的核心不是"再加点装饰"，而是补上真实赛车游戏画面与网页 3D 之间的三块地基：
// 1. 后期处理链（PostPipeline）：Bloom / 暗角 / 色差 / 颗粒。之前整条链缺失，灯不发光、画面没有镜头感。
// 2. 地面镜像反射（MirrorFloor）：车在抛光地面上必须有自己的倒影，否则永远像"贴在地上的贴纸"。
// 3. 环境反射来自真实展厅本身（PMREM.fromScene 烘焙现场景），车漆上反射的是头顶真正的柔光灯箱，
//    而不是一张和场景对不上的假贴图。
// 配套：车漆升级为清漆材质（见 CarGltf），机位改为低机位长焦，灯箱用 HDR 发光值驱动 Bloom。
import * as THREE from 'three'
import { accentForPaint } from '../vehicle/CarModel'
import { createCarModel, type CarModelApi } from '../vehicle/CarGltf'
import type { CarDef } from '../vehicle/Vehicles'
import { PostPipeline } from '../fx/PostPipeline'
import { MirrorFloor } from '../fx/MirrorFloor'

const FLOOR_R = 19.5
const WALL_R = 19
const RING_R = 3.0
/** 灯箱发光强度（线性 HDR，>1 才能被 Bloom 的阈值抓到） */
const PANEL_GAIN = 1.7

/** 弧形背景墙贴图：深色吸音格栅 + 底部洗墙暖光 + 顶部冷光 */
function createWallTexture(): THREE.CanvasTexture {
  const W = 2048
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#070a10')
    g.addColorStop(0.3, '#0e131c')
    g.addColorStop(0.72, '#1a212c')
    g.addColorStop(0.9, '#2a221c')
    g.addColorStop(1, '#0b0e13')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    // 竖向格栅（吸音板缝）：密而暗，给墙面一点建筑尺度感
    for (let i = 0; i < 160; i++) {
      const x = (i / 160) * W
      ctx.fillStyle = i % 4 === 0 ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.28)'
      ctx.fillRect(x, H * 0.06, 2, H * 0.86)
    }
    // 底部洗墙光（从下往上衰减的暖光）
    const wash = ctx.createLinearGradient(0, H * 0.55, 0, H * 0.98)
    wash.addColorStop(0, 'rgba(255,150,90,0)')
    wash.addColorStop(1, 'rgba(255,150,90,0.26)')
    ctx.fillStyle = wash
    ctx.fillRect(0, H * 0.55, W, H * 0.43)
    // 顶部冷光压边
    const top = ctx.createLinearGradient(0, 0, 0, H * 0.22)
    top.addColorStop(0, 'rgba(150,190,255,0.12)')
    top.addColorStop(1, 'rgba(150,190,255,0)')
    ctx.fillStyle = top
    ctx.fillRect(0, 0, W, H * 0.22)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

/** 地面粗糙度贴图：大尺度不均匀的抛光（让倒影和高光有"被擦过"的斑驳，而不是整块塑料） */
function createFloorRoughnessTexture(): THREE.CanvasTexture {
  const S = 512
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = 'rgb(96,96,96)'
    ctx.fillRect(0, 0, S, S)
    // 伪随机斑块（确定性，不用 Math.random，避免每次打开画面不一致）
    let seed = 1337
    const rnd = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (let i = 0; i < 260; i++) {
      const x = rnd() * S
      const y = rnd() * S
      const r = 10 + rnd() * 60
      const v = Math.round(60 + rnd() * 90)
      const rg = ctx.createRadialGradient(x, y, 0, x, y, r)
      rg.addColorStop(0, `rgba(${v},${v},${v},0.35)`)
      rg.addColorStop(1, `rgba(${v},${v},${v},0)`)
      ctx.fillStyle = rg
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    // 细微的砖缝（深色细线）
    ctx.strokeStyle = 'rgba(30,30,30,0.2)'
    ctx.lineWidth = 1.5
    const step = S / 4
    for (let i = 0; i <= 4; i++) {
      ctx.beginPath()
      ctx.moveTo(i * step, 0)
      ctx.lineTo(i * step, S)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, i * step)
      ctx.lineTo(S, i * step)
      ctx.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 6)
  tex.needsUpdate = true
  return tex
}

/** 柔边圆点贴图（浮尘 / 接触阴影共用） */
function createSoftDiscTexture(inner: string, mid: string): THREE.CanvasTexture {
  const S = 128
  const canvas = document.createElement('canvas')
  canvas.width = S
  canvas.height = S
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
    g.addColorStop(0, inner)
    g.addColorStop(0.55, mid)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, S, S)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** 展台边缘刻度环贴图（沿圆周重复） */
function createTickRingTexture(): THREE.CanvasTexture {
  const W = 2048
  const H = 64
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, W, H)
    for (let i = 0; i < 120; i++) {
      const x = (i / 120) * W
      const major = i % 10 === 0
      ctx.fillStyle = major ? 'rgba(255,150,70,0.95)' : 'rgba(180,200,220,0.42)'
      ctx.fillRect(x, major ? 8 : 26, major ? 8 : 3, major ? 48 : 22)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)'
    ctx.font = 'bold 26px "Helvetica Neue", Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('EXTREME RUSH', W * 0.25, 42)
    ctx.fillText('EXTREME RUSH', W * 0.75, 42)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

export interface ShowroomStats {
  fps: number
  drawCalls: number
  triangles: number
  carId: string | null
  yaw: number
  viewMode: 'menu' | 'garage' | 'studio'
}

export class Showroom {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera

  private readonly container: HTMLElement
  private readonly disposables: Array<{ dispose(): void }> = []
  private readonly envRT: THREE.WebGLRenderTarget
  private readonly carPivot = new THREE.Group()
  private readonly rimWarm: THREE.SpotLight
  private readonly rimCool: THREE.SpotLight
  private readonly keyLight: THREE.SpotLight
  private readonly glowRingMat: THREE.MeshBasicMaterial
  private readonly tickMat: THREE.MeshBasicMaterial
  private readonly dust: THREE.Points
  private readonly dustBase: Float32Array
  private readonly dustSpeeds: Float32Array
  private readonly post: PostPipeline
  private readonly mirror: MirrorFloor
  private car: CarModelApi | null = null
  private carId: string | null = null
  private viewMode: 'menu' | 'garage' | 'studio' = 'menu'
  private presetActive = false
  private preset: [number, number, number, number, number, number] | null = null
  private yaw = -0.62
  private autoRotate = true
  private dragging = false
  private raf = 0
  private lastTime = 0
  private elapsed = 0
  private disposed = false
  private spawnAnim = 0
  private fps = 60
  private fpsAccum = 0
  private fpsFrames = 0
  private resizeObserver: ResizeObserver | null = null
  /** 自适应降级：连续慢帧计数与已降档级（0 未降 / 1 关 Bloom+MSAA / 2 再关反射与高分屏） */
  private slowFrames = 0
  private degradeLevel = 0
  private dprCap = 2

  constructor(container: HTMLElement, mode: 'menu' | 'garage' | 'studio') {
    this.container = container
    this.viewMode = mode
    // 注意：开了后期链之后 renderer 的 antialias 对最终画面无效，抗锯齿走 PostPipeline 的 MSAA
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', alpha: false })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.86
    this.renderer.setClearColor(0x04060a, 1)
    // 手动重置渲染统计：反射那一遍与主场景一遍要累加，不能被嵌套 render 清零
    this.renderer.info.autoReset = false
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    // ---------- 相机（低机位 + 长焦，压缩透视拍出车身线条） ----------
    this.camera = new THREE.PerspectiveCamera(26, 16 / 9, 0.1, 120)

    // ---------- 展厅建筑 ----------
    const hideInMirror: THREE.Object3D[] = []
    {
      const wallTex = createWallTexture()
      const wallGeo = new THREE.CylinderGeometry(WALL_R, WALL_R, 15, 64, 1, true)
      const wallMat = new THREE.MeshBasicMaterial({ map: wallTex, side: THREE.BackSide, depthWrite: false })
      const wall = new THREE.Mesh(wallGeo, wallMat)
      wall.position.y = 5.2
      this.scene.add(wall)
      hideInMirror.push(wall)
      this.disposables.push(wallTex, wallGeo, wallMat)

      const floorRough = createFloorRoughnessTexture()
      const floorGeo = new THREE.CircleGeometry(FLOOR_R, 72)
      const floorMat = new THREE.MeshPhysicalMaterial({
        color: 0x0a0c10,
        metalness: 0.0,
        roughness: 0.94,
        clearcoat: 0,
        envMapIntensity: 0.2
      })
      const floor = new THREE.Mesh(floorGeo, floorMat)
      floor.rotation.x = -Math.PI / 2
      floor.receiveShadow = true
      this.scene.add(floor)
      hideInMirror.push(floor)
      this.disposables.push(floorGeo, floorMat, floorRough)

      // 展台：贴地的发光圆环 + 刻度环 + 极淡的圆形亮区（不做立体转台，避免倒影错位）
      const ringGeo = new THREE.TorusGeometry(RING_R, 0.016, 8, 128).rotateX(Math.PI / 2)
      this.glowRingMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.58, 0.16), toneMapped: false })
      const ring = new THREE.Mesh(ringGeo, this.glowRingMat)
      ring.position.y = 0.012
      this.scene.add(ring)
      this.disposables.push(ringGeo, this.glowRingMat)

      const tickTex = createTickRingTexture()
      const tickGeo = new THREE.RingGeometry(RING_R - 0.42, RING_R - 0.12, 128, 1)
      // RingGeometry 的 uv 是平面映射，改写成沿圆周展开的 u，让刻度均匀绕圈
      {
        const pos = tickGeo.attributes.position as THREE.BufferAttribute
        const uv = tickGeo.attributes.uv as THREE.BufferAttribute
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i)
          const y = pos.getY(i)
          const a = (Math.atan2(y, x) + Math.PI) / (Math.PI * 2)
          const r = (Math.hypot(x, y) - (RING_R - 0.42)) / 0.3
          uv.setXY(i, a, r)
        }
      }
      this.tickMat = new THREE.MeshBasicMaterial({ map: tickTex, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
      const tick = new THREE.Mesh(tickGeo, this.tickMat)
      tick.rotation.x = -Math.PI / 2
      tick.position.y = 0.008
      this.scene.add(tick)
      hideInMirror.push(tick)
      this.disposables.push(tickTex, tickGeo, this.tickMat)

      // 顶部柔光灯箱阵列：一圈面板 + 中央长灯带（HDR 发光，交给 Bloom 去晕开）
      const panelGeo = new THREE.PlaneGeometry(3.1, 1.25)
      const frameGeo = new THREE.BoxGeometry(3.3, 1.45, 0.12)
      const panelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(PANEL_GAIN, PANEL_GAIN * 1.02, PANEL_GAIN * 1.08), toneMapped: false, side: THREE.DoubleSide })
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x151920, metalness: 0.6, roughness: 0.5 })
      const N = 10
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + 0.31
        const r = 6.6
        const panel = new THREE.Mesh(panelGeo, panelMat)
        panel.position.set(Math.cos(a) * r, 7.4, Math.sin(a) * r)
        panel.lookAt(0, 0.5, 0)
        this.scene.add(panel)
        hideInMirror.push(panel)
        const frame = new THREE.Mesh(frameGeo, frameMat)
        frame.position.set(Math.cos(a) * (r + 0.12), 7.46, Math.sin(a) * (r + 0.12))
        frame.lookAt(0, 0.5, 0)
        this.scene.add(frame)
      }
      const stripGeo = new THREE.PlaneGeometry(9.5, 1.0)
      const strip = new THREE.Mesh(stripGeo, panelMat)
      strip.rotation.x = Math.PI / 2
      strip.position.y = 8.6
      this.scene.add(strip)
      hideInMirror.push(strip)
      this.disposables.push(panelGeo, frameGeo, panelMat, frameMat, stripGeo)

      // 墙面竖向灯带（暖白，不用橙青彩条——彩条是"廉价感"的主要来源）
      const barGeo = new THREE.BoxGeometry(0.09, 6.2, 0.09)
      const barMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.14, 1.0), toneMapped: false })
      const NB = 12
      for (let i = 0; i < NB; i++) {
        // 相位 0.076：让品牌墙方向（-2.28 rad）恰好落在相邻两根灯带正中，光柱不切字
        const a = (i / NB) * Math.PI * 2 + 0.076
        const bar = new THREE.Mesh(barGeo, barMat)
        bar.position.set(Math.cos(a) * (WALL_R - 0.5), 3.2, Math.sin(a) * (WALL_R - 0.5))
        this.scene.add(bar)
        hideInMirror.push(bar)
      }
      this.disposables.push(barGeo, barMat)

      // 品牌墙
      const wc = document.createElement('canvas')
      wc.width = 1024
      wc.height = 256
      const wx = wc.getContext('2d')
      if (wx) {
        wx.clearRect(0, 0, 1024, 256)
        wx.fillStyle = 'rgba(238,244,255,0.92)'
        wx.font = 'italic 900 112px "Helvetica Neue", Arial, sans-serif'
        wx.textBaseline = 'middle'
        wx.fillText('EXTREME RUSH', 34, 112)
        wx.fillStyle = '#ff6a2a'
        wx.fillRect(38, 182, 460, 7)
        wx.fillStyle = 'rgba(160,190,225,0.85)'
        wx.font = '700 30px "Helvetica Neue", Arial, sans-serif'
        wx.fillText('PERFORMANCE  STUDIO  ·  ER-008', 38, 222)
      }
      const wtex = new THREE.CanvasTexture(wc)
      wtex.colorSpace = THREE.SRGBColorSpace
      const wmat = new THREE.MeshBasicMaterial({ map: wtex, transparent: true, toneMapped: false, depthWrite: false })
      const brand = new THREE.Mesh(new THREE.PlaneGeometry(8, 2), wmat)
      const wa = -2.28
      brand.position.set(Math.cos(wa) * (WALL_R - 0.4), 2.9, Math.sin(wa) * (WALL_R - 0.4))
      brand.lookAt(0, 2.2, 0)
      this.scene.add(brand)
      this.disposables.push(wtex, wmat, brand.geometry)

      // 结构立柱（暗色金属，撑起空间尺度）
      const colGeo = new THREE.BoxGeometry(0.5, 9.4, 0.5)
      const colMat = new THREE.MeshStandardMaterial({ color: 0x14181f, metalness: 0.55, roughness: 0.48 })
      for (const a of [-1.05, -0.35, 0.35, 1.05, 2.25]) {
        const col = new THREE.Mesh(colGeo, colMat)
        col.position.set(Math.cos(a) * 12.4, 4.7, Math.sin(a) * 12.4)
        this.scene.add(col)
      }
      this.disposables.push(colGeo, colMat)
    }

    // ---------- 灯光 ----------
    const hemi = new THREE.HemisphereLight(0x9dc0ff, 0x1a1410, 0.35)
    this.scene.add(hemi)
    this.disposables.push(hemi)

    this.keyLight = new THREE.SpotLight(0xfff1df, 240, 0, 0.55, 0.7, 1.6)
    this.keyLight.position.set(4.2, 7.2, 5.2)
    this.keyLight.target.position.set(0, 0.55, 0)
    this.keyLight.castShadow = true
    this.keyLight.shadow.mapSize.set(1024, 1024)
    this.keyLight.shadow.camera.near = 1
    this.keyLight.shadow.camera.far = 24
    this.keyLight.shadow.bias = -0.0004
    this.keyLight.shadow.normalBias = 0.02
    this.scene.add(this.keyLight, this.keyLight.target)
    this.disposables.push(this.keyLight, this.keyLight.target)

    this.rimCool = new THREE.SpotLight(0x49c6ff, 250, 0, 0.6, 0.7, 1.5)
    this.rimCool.position.set(-5.6, 4.2, -5.2)
    this.rimCool.target.position.set(0, 0.6, 0)
    this.scene.add(this.rimCool, this.rimCool.target)
    this.disposables.push(this.rimCool, this.rimCool.target)

    this.rimWarm = new THREE.SpotLight(0xff6a2a, 270, 0, 0.62, 0.7, 1.5)
    this.rimWarm.position.set(5.4, 3.2, -5.6)
    this.rimWarm.target.position.set(0, 0.5, 0)
    this.scene.add(this.rimWarm, this.rimWarm.target)
    this.disposables.push(this.rimWarm, this.rimWarm.target)

    // ---------- 环境反射：直接烘焙现场景 ----------
    // 车漆上反射的必须是头顶真正的灯箱。用 fromScene 烘焙，一次性完成；
    // 烘焙时车还没入场，接触阴影也还没加，不会把环境染黑。
    {
      const pmrem = new THREE.PMREMGenerator(this.renderer)
      this.envRT = pmrem.fromScene(this.scene, 0.02, 0.1, 60, { size: 512, position: new THREE.Vector3(0, 0.9, 0) })
      pmrem.dispose()
      this.scene.environment = this.envRT.texture
      this.scene.environmentIntensity = 0.6
      this.disposables.push(this.envRT)
    }

    // ---------- 车底接触阴影（放在反射层之上，压暗倒影让车"坐"在地上） ----------
    {
      const shadowTex = createSoftDiscTexture('rgba(0,0,0,0.9)', 'rgba(0,0,0,0.5)')
      const shadowGeo = new THREE.PlaneGeometry(2.7, 5.0)
      const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.8 })
      const shadow = new THREE.Mesh(shadowGeo, shadowMat)
      shadow.rotation.x = -Math.PI / 2
      shadow.position.y = 0.006
      shadow.renderOrder = 2
      this.scene.add(shadow)
      hideInMirror.push(shadow)
      this.disposables.push(shadowTex, shadowGeo, shadowMat)
    }

    // ---------- 地面镜像反射层 ----------
    this.mirror = new MirrorFloor(0, { radius: 7.5, resolution: 512, strength: 0.8, blur: 1.6, fadeRadius: 7.2, hide: hideInMirror })
    this.mirror.mesh.renderOrder = 1
    this.scene.add(this.mirror.mesh)

    // ---------- 浮尘粒子 ----------
    {
      const N = 90
      const base = new Float32Array(N * 3)
      const speeds = new Float32Array(N)
      let seed = 4242
      const rnd = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0
        return seed / 4294967296
      }
      for (let i = 0; i < N; i++) {
        const a = rnd() * Math.PI * 2
        const r = 1.8 + rnd() * 5.2
        base[i * 3] = Math.cos(a) * r
        base[i * 3 + 1] = 0.3 + rnd() * 3.4
        base[i * 3 + 2] = Math.sin(a) * r
        speeds[i] = 0.04 + rnd() * 0.1
      }
      this.dustBase = base
      this.dustSpeeds = speeds
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3))
      const tex = createSoftDiscTexture('rgba(255,240,220,0.95)', 'rgba(255,220,190,0.3)')
      const mat = new THREE.PointsMaterial({
        map: tex,
        size: 0.04,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true
      })
      this.dust = new THREE.Points(geo, mat)
      this.dust.frustumCulled = false
      this.scene.add(this.dust)
      this.disposables.push(geo, mat, tex)
    }

    // ---------- 后期处理链 ----------
    this.post = new PostPipeline(this.renderer, this.scene, this.camera, {
      maxLuma: 1.5,
      bloomStrength: 0.3,
      bloomRadius: 0.55,
      bloomThreshold: 0.92,
      vignette: 0.42,
      chromatic: 0.0011,
      grain: 0.02,
      msaaSamples: 4,
      quality: 'high'
    })

    this.scene.add(this.carPivot)

    this.setLayout(mode)
    this.resize()
    window.addEventListener('resize', this.onResize)
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize())
      this.resizeObserver.observe(container)
    }
    this.lastTime = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  /** 固定机位（ER-008-CAR 车辆审核展示用）：az/el 为角度，distMul 为距离倍率，tx/ty/tz 为观察目标 */
  setViewPreset(azDeg: number, elDeg: number, distMul = 1, tx = 0, ty = 0.52, tz = 0): void {
    this.presetActive = true
    this.preset = [azDeg, elDeg, distMul, tx, ty, tz]
    this.autoRotate = false
    this.yaw = 0
    this.applyPreset()
  }

  private applyPreset(): void {
    if (!this.preset) return
    const w = this.container.clientWidth || window.innerWidth || 1280
    const h = this.container.clientHeight || window.innerHeight || 720
    const aspect = w / Math.max(1, h)
    this.camera.aspect = aspect
    this.camera.fov = 30 // 审核图沿用原先的 30° 视角，保证已有角度的构图不变
    const [azDeg, elDeg, distMul, tx, ty, tz] = this.preset
    const az = (azDeg * Math.PI) / 180
    const el = (elDeg * Math.PI) / 180
    const fit = aspect < 1.45 ? 1.38 : aspect < 1.75 ? 1.12 : 1
    const dist = 6.9 * distMul * fit
    this.camera.clearViewOffset()
    this.camera.position.set(tx + Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, tz + Math.cos(az) * Math.cos(el) * dist)
    this.camera.lookAt(tx, ty, tz)
    this.camera.updateProjectionMatrix()
  }

  /** 布局：menu 把车放画面右侧（左侧留给菜单），garage 居中两侧留面板，studio 居中展示 */
  setLayout(mode: 'menu' | 'garage' | 'studio'): void {
    this.viewMode = mode
    const w = this.container.clientWidth || window.innerWidth || 1280
    const h = this.container.clientHeight || window.innerHeight || 720
    const aspect = w / Math.max(1, h)
    this.camera.aspect = aspect
    if (mode === 'studio' || this.presetActive) {
      this.applyPreset()
      return
    }
    this.camera.fov = 26
    if (mode === 'menu') {
      // 低机位：镜头几乎贴着地面，车身侧面线条与地面倒影同时入画
      this.camera.position.set(5.9, 1.02, 6.9)
      const shift = aspect >= 1.9 ? -0.17 : aspect >= 1.6 ? -0.13 : -0.07
      this.camera.setViewOffset(w, h, w * shift, h * 0.02, w, h)
    } else {
      this.camera.position.set(6.3, 1.16, 7.3)
      this.camera.setViewOffset(w, h, 0, h * 0.02, w, h)
    }
    this.camera.lookAt(0, 0.52, 0)
    this.camera.updateProjectionMatrix()
  }

  /** 切换展示车辆（换车漆 / 拉花 / 灯色；带弹入动画） */
  setCar(def: CarDef, animate = true): void {
    if (this.carId === def.id && this.car) return
    if (this.car) {
      this.carPivot.remove(this.car.root)
      this.car.dispose()
      this.car = null
    }
    const accent = accentForPaint(def.color)
    this.car = createCarModel(def.color, accent)
    this.car.root.position.set(0, 0, 0)
    // 游戏内车头朝 -Z；展厅固定机位与主菜单机位都在 +Z 一侧，展示时把车整体转 180° 让车头朝向镜头
    this.car.root.rotation.y = Math.PI
    this.carPivot.add(this.car.root)
    this.carId = def.id
    // 展台光环与补光颜色跟随车辆风格
    this.glowRingMat.color.setRGB(1.7, 0.58, 0.16)
    if (def.color === 0x2f8cff) this.glowRingMat.color.setRGB(0.28, 0.8, 1.7)
    else {
      const c = new THREE.Color(def.color)
      this.glowRingMat.color.setRGB(0.45 + c.r * 1.5, 0.45 + c.g * 1.5, 0.45 + c.b * 1.5)
    }
    this.rimWarm.color.setHex(def.color === 0x2f8cff ? 0x3a8dff : def.color)
    this.rimWarm.color.lerp(new THREE.Color(0xffffff), 0.25)
    if (animate) this.spawnAnim = 1
    else this.spawnAnim = 0
  }

  /** 当前展示车（供外部更新刹车灯 / 火焰演示等，可空） */
  get carModel(): CarModelApi | null {
    return this.car
  }

  setDragging(dragging: boolean): void {
    this.dragging = dragging
    if (dragging) this.presetActive = false
  }

  addYaw(delta: number): void {
    this.yaw += delta
  }

  setAutoRotate(on: boolean): void {
    this.autoRotate = on
  }

  /** 后期档位（off / low / high）；移动端降级用 */
  setPostQuality(q: 'off' | 'low' | 'high'): void {
    this.post.setQuality(q)
  }

  /**
   * 运行时熔断：展厅是常驻画面，中低端机开满（Bloom + MSAA + 镜像反射 + DPR 2）会持续掉帧。
   * 连续约 1.5 秒平均帧耗时 > 24ms 就降一档；只降不升，避免在阈值附近来回抖动。
   */
  private adaptQuality(dt: number): void {
    if (this.degradeLevel >= 2) return
    this.slowFrames = dt > 0.024 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2)
    if (this.slowFrames < 90) return
    this.slowFrames = 0
    this.degradeLevel++
    if (this.degradeLevel === 1) {
      this.post.setQuality('low')
    } else {
      this.post.setQuality('off')
      this.mirror.mesh.visible = false
      this.dprCap = 1.25
      this.resize()
    }
  }

  /** 当前车辆渲染明细（供车辆审核页显示） */
  getCarDetail(): Record<string, number> {
    let tris = 0
    let meshes = 0
    const mats = new Set<THREE.Material>()
    if (this.car) {
      this.car.root.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) {
          meshes++
          const g = m.geometry as THREE.BufferGeometry
          tris += (g.index ? g.index.count : g.attributes.position.count) / 3
          const mat = m.material as THREE.Material | THREE.Material[]
          if (Array.isArray(mat)) mat.forEach((x) => mats.add(x))
          else mats.add(mat)
        }
      })
    }
    return { carTriangles: Math.round(tris), carMeshes: meshes, carMaterials: mats.size }
  }

  getStats(): ShowroomStats {
    const info = this.renderer.info.render
    return {
      fps: Math.round(this.fps),
      drawCalls: info.calls,
      triangles: info.triangles,
      carId: this.carId,
      yaw: Math.round(this.yaw * 1000) / 1000,
      viewMode: this.viewMode
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.onResize)
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
    if (this.car) {
      this.car.dispose()
      this.car = null
    }
    this.mirror.dispose()
    this.post.dispose()
    for (const d of this.disposables) d.dispose()
    this.disposables.length = 0
    this.scene.environment = null
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private resize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1280)
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 720)
    const dpr = Math.min(window.devicePixelRatio || 1, this.dprCap)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.post.setSize(w, h, dpr)
    this.setLayout(this.viewMode)
  }

  private onResize = (): void => this.resize()

  private loop = (now: number): void => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const raw = (now - this.lastTime) / 1000
    this.lastTime = now
    const dt = Math.min(Math.max(raw, 0), 0.1)
    this.elapsed += dt

    this.adaptQuality(dt)

    // FPS 统计
    this.fpsAccum += dt
    this.fpsFrames++
    if (this.fpsAccum >= 0.5) {
      this.fps = this.fpsFrames / this.fpsAccum
      this.fpsAccum = 0
      this.fpsFrames = 0
    }

    // 自动旋转（未拖拽时缓转）
    if (!this.dragging && this.autoRotate) this.yaw += dt * 0.14
    this.carPivot.rotation.y = this.yaw

    // 换车弹入
    if (this.car) {
      const s = this.spawnAnim > 0 ? 0.9 + 0.1 * (1 - this.spawnAnim) : 1
      if (this.spawnAnim > 0) this.spawnAnim = Math.max(0, this.spawnAnim - dt * 2.6)
      this.car.root.scale.setScalar(s)
      this.car.root.position.y = 0
    }

    // 浮尘缓慢漂移
    {
      const pos = this.dust.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < this.dustSpeeds.length; i++) {
        let y = this.dustBase[i * 3 + 1] + ((this.elapsed * this.dustSpeeds[i]) % 3.4)
        if (y > 3.7) y -= 3.4
        pos.setY(i, 0.3 + ((y - 0.3) % 3.4))
        pos.setX(i, this.dustBase[i * 3] + Math.sin(this.elapsed * 0.35 + i) * 0.12)
      }
      pos.needsUpdate = true
    }

    this.renderer.info.reset()
    this.post.render(dt)
  }
}
