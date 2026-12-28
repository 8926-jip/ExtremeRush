// ER-008 GT. Shared showroom controller for the menu and garage.
import { createBay } from './ShowroomBay'
import { parseSettingsFromQuery, QUALITY_PROFILES, renderRatio } from '../core/Settings'
import * as THREE from 'three'
import { createCarModel, type CarModelApi } from '../vehicle/GTAdapter'
import type { CarDef } from '../vehicle/Vehicles'
import { PostPipeline } from '../fx/PostPipeline'
import { MirrorFloor } from '../fx/MirrorFloor'
import { FrameBudget } from '../core/Diagnostics'

const AZIMUTH = 50 * Math.PI / 180

export interface ShowroomStats {
  fps: number
  drawCalls: number
  triangles: number
  carId: string | null
  yaw: number
  viewMode: 'menu' | 'garage' | 'studio'
  frames: number
  spinning: boolean
}

export class Showroom {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera

  private readonly container: HTMLElement
  private readonly disposables: Array<{ dispose(): void }> = []
  private readonly carPivot = new THREE.Group()
  private needsRender = true
  private rendered = 0
  private movedAt = 0
  private readonly post: PostPipeline
  private readonly mirror: MirrorFloor
  private car: CarModelApi | null = null
  private carId: string | null = null
  private viewMode: 'menu' | 'garage' | 'studio' = 'menu'
  private presetActive = false
  private preset: [number, number, number, number, number, number] | null = null
  private yaw = 0
  private autoRotate = false
  private dragging = false
  private raf = 0
  private lastTime = 0
  private disposed = false
  private spawnAnim = 0
  private fps = 60
  private fpsAccum = 0
  private fpsFrames = 0
  private resizeObserver: ResizeObserver | null = null
  /** 自适应降级：连续慢帧计数与已降档级（0 未降 / 1 关 Bloom+MSAA / 2 再关反射与高分屏） */
  private readonly frameBudget = new FrameBudget()
  private degradeLevel = 0
  private dprCap = 2

  constructor(container: HTMLElement, mode: 'menu' | 'garage' | 'studio') {
    this.container = container
    this.viewMode = mode
    const quality = parseSettingsFromQuery(location.search).quality
    const profile = QUALITY_PROFILES[quality]
    const mobile = /Android|iPhone|iPad/i.test(navigator.userAgent)
    const compact = quality !== 'high' || mobile
    this.dprCap = Math.min(profile.pixelRatioCap,compact ? 1.5 : 2)
    this.renderer = new THREE.WebGLRenderer({ antialias: quality !== 'high' && !mobile, powerPreference: 'high-performance', alpha: false })
    this.renderer.shadowMap.enabled = profile.shadows
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = .74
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

    const hide = createBay(this.scene,this.renderer,this.carPivot,this.disposables,AZIMUTH,compact,profile.shadowMapSize)
    this.mirror = new MirrorFloor(0, {
      radius: 7, resolution: compact ? 256 : 512, strength: .44, blur: 1.54, fadeRadius: 5.1, hide
    })
    this.mirror.mesh.visible = quality === 'high' && !compact
    this.scene.add(this.mirror.mesh)
    this.post = new PostPipeline(this.renderer,this.scene,this.camera,{
      maxLuma: 2.9, bloomStrength: .15, bloomRadius: .51, bloomThreshold: 1.15,
      vignette: .17, chromatic: 0, grain: .004, msaaSamples: mobile ? 2 : 4,
      quality: quality === 'high' ? 'high' : 'off'
    })
    this.renderer.domElement.addEventListener('webglcontextrestored', () => { this.invalidate() })

    this.scene.add(this.carPivot)

    this.setLayout(mode)
    this.resize()
    window.addEventListener('resize', this.onResize)
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize())
      this.resizeObserver.observe(container)
    }
    this.lastTime = performance.now()
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  private invalidate(): void {
    this.needsRender = true
    if (!this.raf && !this.disposed && !document.hidden) this.raf = requestAnimationFrame(this.loop)
  }

  private onVisibility = (): void => {
    if (document.hidden) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    } else {
      this.lastTime = performance.now()
      this.invalidate()
    }
  }

  /** 固定机位（ER-008-CAR 车辆审核展示用）：az/el 为角度，distMul 为距离倍率，tx/ty/tz 为观察目标 */
  setViewPreset(azDeg: number, elDeg: number, distMul = 1, tx = 0, ty = 0.52, tz = 0): void {
    this.invalidate()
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
    this.invalidate()
    const w = this.container.clientWidth || window.innerWidth || 1280
    const h = this.container.clientHeight || window.innerHeight || 720
    const aspect = w / Math.max(1, h)
    this.camera.aspect = aspect
    if (mode === 'studio' || this.presetActive) {
      this.applyPreset()
      return
    }
    this.camera.fov = 27
    const garage = mode === 'garage'
    const tall = aspect < 1.3
    // Fit the widest profile even while dragging. Reserve space for navigation and the tray.
    const targetX = garage ? (tall ? .334 : .35) : (tall ? .639 : .646)
    const targetY = garage ? .437 : .512
    const span = garage ? (tall ? 9.15 : 8.76) : 8.34
    const dist = Math.max(span / aspect, garage ? 3.97 : 3.57) / (2*Math.tan(this.camera.fov * Math.PI / 360))
    const elev = (garage ? 11.7 : 10.2) * Math.PI / 180
    this.camera.position.set(-Math.sin(AZIMUTH)*Math.cos(elev), Math.sin(elev), -Math.cos(AZIMUTH)*Math.cos(elev))
      .multiplyScalar(dist)
    this.camera.position.y += .565
    this.camera.lookAt(0,.565,0)
    this.camera.setViewOffset(w,h,w*(.5-targetX),h*(.5-targetY),w,h)
    this.camera.updateProjectionMatrix()
  }

  /** 切换已配置的车型与漆色，继承当前展示角。 */
  setCar(def: CarDef, animate = true): void {
    if (this.carId === def.id && this.car) return
    if (this.car) {
      this.carPivot.remove(this.car.root)
      this.car.dispose()
      this.car = null
    }
    this.car = createCarModel(def.color)
    this.car.root.position.set(0, 0, 0)
    this.carPivot.add(this.car.root)
    this.carId = def.id
    this.invalidate()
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
    this.invalidate()
    this.yaw += delta
  }

  setAutoRotate(on: boolean): void {
    this.autoRotate = on
    this.invalidate()
  }

  /** 后期档位（off / low / high）；移动端降级用 */
  setPostQuality(q: 'off' | 'low' | 'high'): void {
    this.post.setQuality(q)
    this.invalidate()
  }

  /**
   * 运行时熔断：展厅是常驻画面，中低端机开满（Bloom + MSAA + 镜像反射 + DPR 2）会持续掉帧。
   * 活动绘制期间每 2.5 秒测一次平均帧耗时，超过 24ms 降一档。
   */
  private adaptQuality(dt: number): void {
    if (this.degradeLevel >= 2 || this.post.currentQuality === 'off') return
    if (!this.frameBudget.observe(dt)) return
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
      viewMode: this.viewMode, frames:this.rendered, spinning:this.autoRotate
    }
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.raf)
    window.removeEventListener('resize', this.onResize)
    document.removeEventListener('visibilitychange', this.onVisibility)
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
    const dpr = renderRatio(w, h, this.dprCap)
    this.renderer.setPixelRatio(dpr)
    this.renderer.setSize(w, h, false)
    this.post.setSize(w, h, dpr)
    this.setLayout(this.viewMode)
  }

  private onResize = (): void => this.resize()

  private loop = (now: number): void => {
    this.raf = 0
    if (this.disposed || document.hidden) return
    const raw = (now - this.lastTime) / 1000
    this.lastTime = now
    const dt = Math.min(Math.max(raw, 0), 0.1)
    if (!this.needsRender && !this.autoRotate && this.spawnAnim <= 0) return
    this.needsRender = false
    if (now - this.movedAt < 120) {
      this.adaptQuality(dt)
      this.fpsAccum += dt
      this.fpsFrames++
      if (this.fpsAccum >= .5) {
        this.fps = this.fpsFrames / this.fpsAccum
        this.fpsAccum = 0
        this.fpsFrames = 0
      }
    }
    this.movedAt = now
    if (!this.dragging && this.autoRotate) this.yaw += dt * .28
    this.spawnAnim = Math.max(0,this.spawnAnim - dt * 2.9)
    this.carPivot.rotation.y = this.yaw - .085*this.spawnAnim*this.spawnAnim
    this.rendered++
    this.renderer.info.reset()
    if (this.post.currentQuality === 'off') this.renderer.render(this.scene,this.camera)
    else this.post.render(dt)
    if (this.autoRotate || this.spawnAnim > 0) this.invalidate()
  }
}
