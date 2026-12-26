// ER-008 样板 A：3D 展厅（主菜单 / 车库共用）
// 内容：程序化影棚环境反射（PMREM）+ 环形暗场背景 + 高光地台 + 旋转展示转台 + 三灯位布光 + 接触阴影 + 浮尘粒子。
// 车辆由 CarModel（截面放样 GT 赛车）构建，支持拖拽旋转、自动缓转、换车（重建模型 + 车灯反射 + 缩放弹入）。
import * as THREE from 'three'
import { accentForPaint } from '../vehicle/CarModel'
import { createCarModel, type CarModelApi } from '../vehicle/CarGltf'
import type { CarDef } from '../vehicle/Vehicles'

const TURNTABLE_Y = 0.075

/** 影棚环境贴图（等距柱状）：暗场 + 顶部柔光灯带 + 两侧冷暖染色，PMREM 后供车漆 / 玻璃 / 地面反射 */
function createStudioEnvTexture(): THREE.CanvasTexture {
  const W = 1024
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    sky.addColorStop(0, '#05070b')
    sky.addColorStop(0.42, '#12161d')
    sky.addColorStop(0.5, '#202630')
    sky.addColorStop(0.54, '#0c0f14')
    sky.addColorStop(1, '#050608')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)

    // 顶部三条柔光灯带（宽亮带 → 车顶 / 引擎盖上的长条高光）
    const bar = (cx: number, cy: number, w: number, h: number, color: string, alpha: number): void => {
      const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(0.18, color)
      g.addColorStop(0.82, color)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.globalAlpha = alpha
      ctx.fillStyle = g
      ctx.fillRect(cx - w / 2, cy - h / 2, w, h)
      ctx.globalAlpha = 1
    }
    ctx.filter = 'blur(9px)'
    bar(W * 0.5, H * 0.2, W * 0.56, 46, '#ffffff', 1)
    bar(W * 0.22, H * 0.26, W * 0.22, 30, '#eaf3ff', 0.85)
    bar(W * 0.78, H * 0.26, W * 0.22, 30, '#fff0dd', 0.85)
    // 低位冷暖染色（侧裙 / 轮毂上的环境色）
    bar(W * 0.12, H * 0.47, W * 0.16, 26, '#ff6a2a', 0.55)
    bar(W * 0.88, H * 0.47, W * 0.16, 26, '#3ad7ff', 0.55)
    ctx.filter = 'none'
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.mapping = THREE.EquirectangularReflectionMapping
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

/** 环形背景墙贴图：深色 + 地平线暖光晕 + 顶部冷光 */
function createBackdropTexture(): THREE.CanvasTexture {
  const W = 1024
  const H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, '#05070b')
    g.addColorStop(0.45, '#0b0f16')
    g.addColorStop(0.78, '#161b24')
    g.addColorStop(0.9, '#241a15')
    g.addColorStop(1, '#0a0c10')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    // 竖向日光缝隙（背景层次）
    for (let i = 0; i < 26; i++) {
      const x = (i / 26) * W + (i % 3) * 6
      const a = 0.05 + 0.08 * Math.abs(Math.sin(i * 1.7))
      const lg = ctx.createLinearGradient(0, H * 0.28, 0, H * 0.82)
      lg.addColorStop(0, 'rgba(0,0,0,0)')
      lg.addColorStop(0.5, `rgba(120,170,220,${a.toFixed(3)})`)
      lg.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = lg
      ctx.fillRect(x, H * 0.28, 3, H * 0.54)
    }
    // 左右两处暖橙品牌光晕
    for (const cx of [W * 0.2, W * 0.8]) {
      const rg = ctx.createRadialGradient(cx, H * 0.74, 0, cx, H * 0.74, W * 0.16)
      rg.addColorStop(0, 'rgba(255,106,42,0.32)')
      rg.addColorStop(1, 'rgba(255,106,42,0)')
      ctx.fillStyle = rg
      ctx.fillRect(cx - W * 0.2, H * 0.4, W * 0.4, H * 0.6)
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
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

/** 地台边缘刻度环贴图（贴图沿圆周重复，带橙 / 青两色刻度） */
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
      ctx.fillStyle = major ? 'rgba(255,150,70,0.95)' : 'rgba(180,200,220,0.5)'
      ctx.fillRect(x, major ? 8 : 26, major ? 8 : 3, major ? 48 : 22)
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)'
    ctx.font = 'bold 28px sans-serif'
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
  private car: CarModelApi | null = null
  private carId: string | null = null
  private viewMode: 'menu' | 'garage' | 'studio' = 'menu'
  private presetActive = false
  private preset: [number, number, number, number, number, number] | null = null
  private cockpitDemo = false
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

  constructor(container: HTMLElement, mode: 'menu' | 'garage' | 'studio') {
    this.container = container
    this.viewMode = mode
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.98
    this.renderer.setClearColor(0x05070b, 1)
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    // ---------- 环境反射（PMREM） ----------
    const envSource = createStudioEnvTexture()
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.envRT = pmrem.fromEquirectangular(envSource)
    envSource.dispose()
    pmrem.dispose()
    this.scene.environment = this.envRT.texture
    this.scene.environmentIntensity = 1.0
    this.disposables.push(this.envRT)

    // ---------- 相机 ----------
    this.camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 120)
    this.camera.position.set(6.2, 2.1, 6.8)
    this.camera.lookAt(0, 0.52, 0)

    // ---------- 背景环形墙 + 地面 ----------
    {
      const wallTex = createBackdropTexture()
      const wallGeo = new THREE.CylinderGeometry(17, 17, 16, 48, 1, true)
      const wallMat = new THREE.MeshBasicMaterial({ map: wallTex, side: THREE.BackSide, depthWrite: false })
      const wall = new THREE.Mesh(wallGeo, wallMat)
      wall.position.y = 5.4
      wall.rotation.y = Math.PI * 0.5
      this.scene.add(wall)
      this.disposables.push(wallTex, wallGeo, wallMat)

      const floorGeo = new THREE.CircleGeometry(17.2, 64)
      const floorMat = new THREE.MeshPhysicalMaterial({
        color: 0x14171d,
        metalness: 0.55,
        roughness: 0.44,
        clearcoat: 0.4,
        clearcoatRoughness: 0.36,
        envMapIntensity: 0.55
      })
      const floor = new THREE.Mesh(floorGeo, floorMat)
      floor.rotation.x = -Math.PI / 2
      floor.receiveShadow = true
      this.scene.add(floor)
      this.disposables.push(floorGeo, floorMat)

      // 地面上环形白色引导线（细）
      const lineGeo = new THREE.RingGeometry(4.2, 4.245, 96)
      const lineMat = new THREE.MeshBasicMaterial({ color: 0x3a4656, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      const line = new THREE.Mesh(lineGeo, lineMat)
      line.rotation.x = -Math.PI / 2
      line.position.y = 0.006
      this.scene.add(line)
      this.disposables.push(lineGeo, lineMat)

      // 展台：深色金属圆台 + 发光边环 + 刻度环
      const stageGeo = new THREE.CylinderGeometry(2.95, 3.02, TURNTABLE_Y, 64)
      const stageMat = new THREE.MeshPhysicalMaterial({
        color: 0x161a20,
        metalness: 0.8,
        roughness: 0.24,
        clearcoat: 0.8,
        clearcoatRoughness: 0.15
      })
      const stage = new THREE.Mesh(stageGeo, stageMat)
      stage.position.y = TURNTABLE_Y / 2
      stage.receiveShadow = true
      this.scene.add(stage)
      this.disposables.push(stageGeo, stageMat)

      const ringGeo = new THREE.TorusGeometry(2.96, 0.02, 8, 96).rotateX(Math.PI / 2)
      this.glowRingMat = new THREE.MeshBasicMaterial({ color: 0xff6a2a, toneMapped: false })
      const ring = new THREE.Mesh(ringGeo, this.glowRingMat)
      ring.position.y = TURNTABLE_Y + 0.005
      this.scene.add(ring)
      this.disposables.push(ringGeo, this.glowRingMat)

      const tickTex = createTickRingTexture()
      tickTex.repeat.set(1, 1)
      const tickGeo = new THREE.RingGeometry(2.62, 2.86, 96, 1)
      // RingGeometry 的 uv 是平面映射，这里改写成沿圆周展开的 u，让刻度均匀绕圈
      {
        const pos = tickGeo.attributes.position as THREE.BufferAttribute
        const uv = tickGeo.attributes.uv as THREE.BufferAttribute
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i)
          const y = pos.getY(i)
          const a = (Math.atan2(y, x) + Math.PI) / (Math.PI * 2)
          const r = (Math.hypot(x, y) - 2.62) / (2.86 - 2.62)
          uv.setXY(i, a, r)
        }
      }
      this.tickMat = new THREE.MeshBasicMaterial({ map: tickTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
      const tick = new THREE.Mesh(tickGeo, this.tickMat)
      tick.rotation.x = -Math.PI / 2
      tick.position.y = TURNTABLE_Y + 0.004
      this.scene.add(tick)
      this.disposables.push(tickTex, tickGeo, this.tickMat)

      // 车底接触阴影（柔边椭圆）
      const shadowTex = createSoftDiscTexture('rgba(0,0,0,0.92)', 'rgba(0,0,0,0.55)')
      const shadowGeo = new THREE.PlaneGeometry(2.9, 5.2)
      const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.85 })
      const shadow = new THREE.Mesh(shadowGeo, shadowMat)
      shadow.rotation.x = -Math.PI / 2
      shadow.position.y = TURNTABLE_Y + 0.008
      shadow.renderOrder = 1
      this.scene.add(shadow)
      this.disposables.push(shadowTex, shadowGeo, shadowMat)
    }

    // ---------- ER-008-CAR：专业影棚建筑层次（顶部灯架 / 墙面灯带 / 品牌墙 / 立柱） ----------
    {
      const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number): void => {
        const m = new THREE.Mesh(geo, mat)
        m.position.set(x, y, z)
        this.scene.add(m)
        this.disposables.push(geo, mat)
      }
      addMesh(new THREE.TorusGeometry(9.4, 0.16, 8, 64).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x232933, metalness: 0.7, roughness: 0.45 }), 0, 8.2, 0)
      const barGeo = new THREE.BoxGeometry(3.4, 0.1, 0.42)
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.3
        const r = 6.4
        const mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xeaf2ff : 0xffe4c4, toneMapped: false })
        const m = new THREE.Mesh(barGeo, mat)
        m.position.set(Math.cos(a) * r, 7.85, Math.sin(a) * r)
        m.rotation.y = -a + Math.PI / 2
        this.scene.add(m)
        this.disposables.push(mat)
      }
      this.disposables.push(barGeo)
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.1
        const r = 14.6
        const mat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xff6a2a : 0x3ad7ff, toneMapped: false })
        const geo = new THREE.BoxGeometry(0.1, 5.6, 0.1)
        const m = new THREE.Mesh(geo, mat)
        m.position.set(Math.cos(a) * r, 3.1, Math.sin(a) * r)
        this.scene.add(m)
        this.disposables.push(geo, mat)
      }
      const wc = document.createElement('canvas')
      wc.width = 1024
      wc.height = 256
      const wx = wc.getContext('2d')
      if (wx) {
        wx.clearRect(0, 0, 1024, 256)
        wx.fillStyle = 'rgba(238,244,255,0.92)'
        wx.font = 'italic 900 132px "Helvetica Neue", Arial, sans-serif'
        wx.textBaseline = 'middle'
        wx.fillText('EXTREME RUSH', 34, 118)
        wx.fillStyle = '#ff6a2a'
        wx.fillRect(38, 196, 520, 8)
        wx.fillStyle = 'rgba(160,190,225,0.85)'
        wx.font = '700 36px "Helvetica Neue", Arial, sans-serif'
        wx.fillText('PERFORMANCE  STUDIO  ·  ER-008', 38, 232)
      }
      const wtex = new THREE.CanvasTexture(wc)
      wtex.colorSpace = THREE.SRGBColorSpace
      const wmat = new THREE.MeshBasicMaterial({ map: wtex, transparent: true, toneMapped: false, depthWrite: false })
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), wmat)
      const wa = -2.5
      wall.position.set(Math.cos(wa) * 15.0, 5.6, Math.sin(wa) * 15.0)
      wall.lookAt(0, 2.2, 0)
      this.scene.add(wall)
      this.disposables.push(wtex, wmat, wall.geometry)
      for (const a of [-1.05, -0.35, 0.35, 1.05, 2.25, 3.55]) {
        const rr = 11.6
        addMesh(new THREE.BoxGeometry(0.55, 9, 0.55), new THREE.MeshStandardMaterial({ color: 0x1b2029, metalness: 0.5, roughness: 0.5 }), Math.cos(a) * rr, 4.5, Math.sin(a) * rr)
      }
    }

    // ---------- 灯光 ----------
    const hemi = new THREE.HemisphereLight(0x8fb6ff, 0x1a1410, 0.4)
    this.scene.add(hemi)
    this.disposables.push(hemi)

    this.keyLight = new THREE.SpotLight(0xfff1df, 430, 0, 0.55, 0.7, 1.6)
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

    this.rimCool = new THREE.SpotLight(0x49c6ff, 420, 0, 0.6, 0.7, 1.5)
    this.rimCool.position.set(-5.6, 4.2, -5.2)
    this.rimCool.target.position.set(0, 0.6, 0)
    this.scene.add(this.rimCool, this.rimCool.target)
    this.disposables.push(this.rimCool, this.rimCool.target)

    this.rimWarm = new THREE.SpotLight(0xff6a2a, 480, 0, 0.62, 0.7, 1.5)
    this.rimWarm.position.set(5.4, 3.2, -5.6)
    this.rimWarm.target.position.set(0, 0.5, 0)
    this.scene.add(this.rimWarm, this.rimWarm.target)
    this.disposables.push(this.rimWarm, this.rimWarm.target)

    // ---------- 浮尘粒子（氛围） ----------
    {
      const N = 90
      const base = new Float32Array(N * 3)
      const speeds = new Float32Array(N)
      for (let i = 0; i < N; i++) {
        const a = Math.random() * Math.PI * 2
        const r = 1.8 + Math.random() * 5.2
        base[i * 3] = Math.cos(a) * r
        base[i * 3 + 1] = 0.3 + Math.random() * 3.4
        base[i * 3 + 2] = Math.sin(a) * r
        speeds[i] = 0.04 + Math.random() * 0.1
      }
      this.dustBase = base
      this.dustSpeeds = speeds
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3))
      const tex = createSoftDiscTexture('rgba(255,240,220,0.95)', 'rgba(255,220,190,0.3)')
      const mat = new THREE.PointsMaterial({
        map: tex,
        size: 0.045,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true
      })
      this.dust = new THREE.Points(geo, mat)
      this.dust.frustumCulled = false
      this.scene.add(this.dust)
      this.disposables.push(geo, mat, tex)
    }

    this.carPivot.position.y = TURNTABLE_Y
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
    if (mode === 'menu') {
      this.camera.position.set(6.4, 2.1, 6.9)
      const shift = aspect >= 1.9 ? -0.15 : aspect >= 1.6 ? -0.11 : -0.06
      this.camera.setViewOffset(w, h, w * shift, 0, w, h)
    } else {
      this.camera.position.set(5.9, 2.0, 6.35)
      this.camera.setViewOffset(w, h, 0, 0, w, h)
    }
    this.camera.lookAt(0, 0.5, 0)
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
    this.car.root.position.set(0, 0.015, 0)
    // 游戏内车头朝 -Z；展厅固定机位与主菜单机位都在 +Z 一侧，展示时把车整体转 180° 让车头朝向镜头
    this.car.root.rotation.y = Math.PI
    this.carPivot.add(this.car.root)
    this.carId = def.id
    // 车灯颜色与展示环、补光颜色跟随车辆风格
    this.glowRingMat.color.setHex(def.color)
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
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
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

    // FPS 统计
    this.fpsAccum += dt
    this.fpsFrames++
    if (this.fpsAccum >= 0.5) {
      this.fps = this.fpsFrames / this.fpsAccum
      this.fpsAccum = 0
      this.fpsFrames = 0
    }

    // 自动旋转（未拖拽时缓转）
    if (!this.dragging && this.autoRotate) this.yaw += dt * 0.16
    this.carPivot.rotation.y = this.yaw

    // 换车弹入
    if (this.car) {
      const s = this.spawnAnim > 0 ? 0.9 + 0.1 * (1 - this.spawnAnim) : 1
      if (this.spawnAnim > 0) this.spawnAnim = Math.max(0, this.spawnAnim - dt * 2.6)
      this.car.root.scale.setScalar(s)
      // 车灯常亮 / 尾灯呼吸（展厅静态展示，无物理状态）
      const pulse = 0.86 + 0.14 * Math.sin(this.elapsed * 2.2)
      this.car.root.position.y = 0.015
      void pulse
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

    // 展台光环呼吸
    this.glowRingMat.opacity = 1
    this.renderer.render(this.scene, this.camera)
  }
}
