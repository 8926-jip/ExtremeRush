// 阶段 6 视觉特效：速度线 + 粒子系统（漂移烟雾 / 碰撞火花 / 金币闪光）。
// 设计原则：
// - 全部程序化贴图 + 预分配粒子池（容量固定，运行期不新建几何 / 材质 / 纹理），单次绘制；
// - 粒子数量按画质档位缩放（high / medium / low），低端机也能保持帧率；
// - 所有随机仅用于视觉，不参与物理与判定，不影响自动化测试的确定性。
import * as THREE from 'three'

export type FxQuality = 'high' | 'medium' | 'low'

type RGB = [number, number, number]

/** 生成柔边圆形贴图（烟雾 / 光晕通用） */
function makeSoftTexture(size = 64, innerStops: Array<[number, string]> = [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    for (const [p, c] of innerStops) g.addColorStop(p, c)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

const PARTICLE_VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
uniform float uHeight;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  // 透视点尺寸：世界尺寸 aSize 按投影比例换算成像素
  gl_PointSize = min(uHeight * 0.14, aSize * 0.5 * uHeight * projectionMatrix[1][1] / max(0.1, -mv.z));
  gl_Position = projectionMatrix * mv;
}
`

const PARTICLE_FRAG = `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  float a = t.a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * t.rgb, a);
}
`

interface ParticleSystemOptions {
  capacity: number
  texture: THREE.Texture
  additive: boolean
  gravity: number
  drag: number
  grow: number
  baseAlpha: number
}

/** 固定容量粒子池：CPU 每帧更新位置 / 寿命，GPU 单次 Points 绘制 */
class ParticlePool {
  readonly points: THREE.Points
  readonly capacity: number
  private readonly geometry: THREE.BufferGeometry
  private readonly material: THREE.ShaderMaterial
  private readonly positions: Float32Array
  private readonly velocities: Float32Array
  private readonly life: Float32Array
  private readonly maxLife: Float32Array
  private readonly sizes: Float32Array
  private readonly colors: Float32Array
  private readonly alphas: Float32Array
  private readonly startAlpha: Float32Array
  private readonly startSize: Float32Array
  private readonly grow: number
  private readonly gravity: number
  private readonly drag: number
  private cursor = 0
  private alive = 0

  constructor(private readonly opts: ParticleSystemOptions) {
    this.capacity = opts.capacity
    this.grow = opts.grow
    this.gravity = opts.gravity
    this.drag = opts.drag
    this.positions = new Float32Array(opts.capacity * 3)
    this.velocities = new Float32Array(opts.capacity * 3)
    this.life = new Float32Array(opts.capacity)
    this.maxLife = new Float32Array(opts.capacity)
    this.sizes = new Float32Array(opts.capacity)
    this.colors = new Float32Array(opts.capacity * 3)
    this.alphas = new Float32Array(opts.capacity)
    this.startAlpha = new Float32Array(opts.capacity)
    this.startSize = new Float32Array(opts.capacity)
    // 初始全部放到视野外
    for (let i = 0; i < opts.capacity; i++) this.positions[i * 3 + 1] = -9999

    this.geometry = new THREE.BufferGeometry()
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    this.geometry.setAttribute('aSize', new THREE.BufferAttribute(this.sizes, 1))
    this.geometry.setAttribute('aColor', new THREE.BufferAttribute(this.colors, 3))
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1))
    this.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)

    this.material = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: opts.texture }, uHeight: { value: 720 } },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending
    })

    this.points = new THREE.Points(this.geometry, this.material)
    this.points.frustumCulled = false
    this.points.renderOrder = opts.additive ? 5 : 4
  }

  setPixelHeight(height: number): void {
    this.material.uniforms.uHeight.value = Math.max(1, height)
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, color: RGB, alpha: number): void {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.capacity
    const p3 = i * 3
    this.positions[p3] = x
    this.positions[p3 + 1] = y
    this.positions[p3 + 2] = z
    this.velocities[p3] = vx
    this.velocities[p3 + 1] = vy
    this.velocities[p3 + 2] = vz
    this.colors[p3] = color[0]
    this.colors[p3 + 1] = color[1]
    this.colors[p3 + 2] = color[2]
    this.life[i] = life
    this.maxLife[i] = life
    this.startSize[i] = size
    this.sizes[i] = size
    this.startAlpha[i] = alpha
    this.alphas[i] = alpha
  }

  update(dt: number): void {
    let alive = 0
    const damp = Math.max(0, 1 - this.drag * dt)
    for (let i = 0; i < this.capacity; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      const p3 = i * 3
      if (this.life[i] <= 0) {
        this.alphas[i] = 0
        this.positions[p3 + 1] = -9999
        continue
      }
      alive++
      this.velocities[p3 + 1] += this.gravity * dt
      this.velocities[p3] *= damp
      this.velocities[p3 + 1] *= damp
      this.velocities[p3 + 2] *= damp
      this.positions[p3] += this.velocities[p3] * dt
      this.positions[p3 + 1] += this.velocities[p3 + 1] * dt
      this.positions[p3 + 2] += this.velocities[p3 + 2] * dt
      const ratio = this.life[i] / Math.max(0.001, this.maxLife[i])
      // 先亮后淡：前 15% 寿命保持接近满透明度
      const fade = Math.min(1, ratio / 0.6)
      this.alphas[i] = this.startAlpha[i] * fade * fade
      this.sizes[i] = this.startSize[i] * (1 + (1 - ratio) * this.grow)
    }
    this.alive = alive
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.aSize.needsUpdate = true
    this.geometry.attributes.aColor.needsUpdate = true
    this.geometry.attributes.aAlpha.needsUpdate = true
  }

  get aliveCount(): number {
    return this.alive
  }

  reset(): void {
    this.life.fill(0)
    this.alphas.fill(0)
    for (let i = 0; i < this.capacity; i++) this.positions[i * 3 + 1] = -9999
    this.geometry.attributes.position.needsUpdate = true
    this.geometry.attributes.aAlpha.needsUpdate = true
    this.alive = 0
  }

  dispose(): void {
    this.points.removeFromParent()
    this.geometry.dispose()
    this.material.dispose()
  }
}

const QUALITY_SCALE: Record<FxQuality, number> = { high: 1, medium: 0.6, low: 0.3 }

export interface FxFrameInput {
  /** 0..1 速度占极速比例 */
  speedRatio: number
  drifting: boolean
  /** 是否在比赛中（倒计时 / 结算 / 暂停时不显示速度线） */
  racing: boolean
}

/** 场景级特效管理器：速度线 + 烟雾 / 火花 / 闪光三个粒子池 */
export class SceneFx {
  private readonly quality: FxQuality
  private readonly smokePool: ParticlePool
  private readonly sparkPool: ParticlePool
  private readonly glowPool: ParticlePool
  private readonly lineGeo: THREE.BufferGeometry
  private readonly lineMat: THREE.LineBasicMaterial
  private readonly lines: THREE.LineSegments
  private readonly lineData: Float32Array
  private readonly lineCount: number
  private readonly lineZ: Float32Array
  private readonly lineLen: Float32Array
  private readonly textures: THREE.Texture[] = []
  private lineOpacity = 0

  private cockpit = false

  constructor(private readonly camera: THREE.PerspectiveCamera, quality: FxQuality) {
    this.quality = quality
    const k = QUALITY_SCALE[quality]
    const soft = makeSoftTexture(64)
    const sharp = makeSoftTexture(32, [
      [0, 'rgba(255,255,255,1)'],
      [0.25, 'rgba(255,255,255,0.95)'],
      [0.55, 'rgba(255,255,255,0.35)'],
      [1, 'rgba(255,255,255,0)']
    ])
    this.textures.push(soft, sharp)

    // 烟雾：柔和、上浮、缓慢扩散（普通混合）；低画质下进一步减量
    this.smokePool = new ParticlePool({
      capacity: Math.max(24, Math.round(180 * k)),
      texture: soft,
      additive: false,
      gravity: 0.9,
      drag: 1.3,
      grow: 1.8,
      baseAlpha: 0.5
    })
    this.smokePool.points.renderOrder = 4
    // 火花：加色混合、受重力下坠
    this.sparkPool = new ParticlePool({
      capacity: Math.max(36, Math.round(240 * k)),
      texture: sharp,
      additive: true,
      gravity: -16,
      drag: 0.5,
      grow: -0.35,
      baseAlpha: 1
    })
    // 金币闪光：金色上浮光点
    this.glowPool = new ParticlePool({
      capacity: Math.max(24, Math.round(140 * k)),
      texture: soft,
      additive: true,
      gravity: 2.2,
      drag: 1.6,
      grow: 0.4,
      baseAlpha: 1
    })

    // 速度线：贴在相机坐标系里的短线段，随速度提高透明度并向相机方向流动
    this.lineCount = quality === 'low' ? 12 : quality === 'medium' ? 20 : 28
    this.lineData = new Float32Array(this.lineCount * 6)
    this.lineZ = new Float32Array(this.lineCount)
    this.lineLen = new Float32Array(this.lineCount)
    for (let i = 0; i < this.lineCount; i++) this.resetLine(i, true)
    this.lineGeo = new THREE.BufferGeometry()
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.lineData, 3))
    this.lineGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6)
    this.lineMat = new THREE.LineBasicMaterial({
      color: 0xcfe8ff,
      transparent: true,
      opacity: 0,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
    this.lines = new THREE.LineSegments(this.lineGeo, this.lineMat)
    this.lines.visible = false
    this.lines.frustumCulled = false
    this.lines.renderOrder = 6
    camera.add(this.lines)
  }

  /** 粒子系统容器（由调用方挂进场景） */
  get groups(): THREE.Object3D[] {
    return [this.smokePool.points, this.sparkPool.points, this.glowPool.points]
  }

  /** 画布缓冲高度变化时更新点尺寸换算 */
  setPixelHeight(height: number): void {
    this.smokePool.setPixelHeight(height)
    this.sparkPool.setPixelHeight(height)
    this.glowPool.setPixelHeight(height)
  }

  setCockpit(on: boolean): void {
    this.cockpit = on
    if (on) this.clearStreaks()
  }

  private clearStreaks(): void {
    this.lines.visible = false
    this.lineOpacity = 0
    this.lineMat.opacity = 0
  }

  /** 每次重新开始 / 重置时清空全部粒子与速度线 */
  reset(): void {
    this.smokePool.reset()
    this.sparkPool.reset()
    this.glowPool.reset()
    this.clearStreaks()
    for (let i = 0; i < this.lineCount; i++) this.resetLine(i, true)
    this.lineGeo.attributes.position.needsUpdate = true
  }

  /** 漂移 / 落地 / 高速气流：从车尾排出的灰白烟雾 */
  emitSmoke(x: number, y: number, z: number, intensity = 1): void {
    const c = 0.62 + Math.random() * 0.18
    this.smokePool.spawn(
      x + (Math.random() - 0.5) * 0.25,
      y + 0.12 + Math.random() * 0.15,
      z + (Math.random() - 0.5) * 0.25,
      (Math.random() - 0.5) * 1.4 * intensity,
      0.5 + Math.random() * 0.9,
      (Math.random() - 0.5) * 1.4 * intensity,
      0.55 + Math.random() * 0.5,
      0.32 + Math.random() * 0.25,
      [c, c, c * 1.04],
      0.34 + Math.random() * 0.18
    )
  }

  /** 碰撞火花：dirX / dirZ 为飞溅主方向（可省略为全向） */
  emitSparks(x: number, y: number, z: number, count = 14, color: RGB = [1, 0.72, 0.32], dirX = 0, dirZ = 0): void {
    const n = Math.max(4, Math.round(count * (this.quality === 'low' ? 0.5 : this.quality === 'medium' ? 0.75 : 1)))
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const sp = 2.5 + Math.random() * 7.5
      const up = 1.2 + Math.random() * 5.5
      this.sparkPool.spawn(
        x + (Math.random() - 0.5) * 0.3,
        y + Math.random() * 0.35,
        z + (Math.random() - 0.5) * 0.3,
        Math.cos(a) * sp + dirX * 3,
        up,
        Math.sin(a) * sp + dirZ * 3,
        0.24 + Math.random() * 0.32,
        0.09 + Math.random() * 0.1,
        [color[0], color[1] * (0.75 + Math.random() * 0.25), color[2]],
        0.95
      )
    }
  }

  /** 金币拾取：金色光点向上散开 */
  emitCoinBurst(x: number, y: number, z: number): void {
    const n = this.quality === 'low' ? 5 : 9
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 0.6 + Math.random() * 1.8
      this.glowPool.spawn(
        x,
        y,
        z,
        Math.cos(a) * r,
        1.2 + Math.random() * 2.2,
        Math.sin(a) * r,
        0.35 + Math.random() * 0.3,
        0.064 + Math.random() * 0.075,
        [1, 0.82 + Math.random() * 0.12, 0.32],
        0.95
      )
    }
    // 中心亮斑
    this.glowPool.spawn(x, y, z, 0, 0.4, 0, 0.14, 0.19, [1, 0.72, 0.28], 0.55)
  }

  /** 落地 / 撞击扬尘（贴近地面的灰白烟） */
  emitDust(x: number, y: number, z: number, count = 6): void {
    const n = Math.max(2, Math.round(count * (this.quality === 'low' ? 0.5 : 1)))
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 1.2 + Math.random() * 2.2
      this.smokePool.spawn(
        x + Math.cos(a) * 0.3,
        y + 0.1,
        z + Math.sin(a) * 0.3,
        Math.cos(a) * r,
        0.3 + Math.random() * 0.6,
        Math.sin(a) * r,
        0.45 + Math.random() * 0.35,
        0.3 + Math.random() * 0.22,
        [0.72, 0.7, 0.66],
        0.3
      )
    }
  }

  /** 每帧更新：粒子推进 + 速度线流动与透明度 */
  update(dt: number, input: FxFrameInput): void {
    this.smokePool.update(dt)
    this.sparkPool.update(dt)
    this.glowPool.update(dt)

    if (this.cockpit) return

    // 速度线：55% 极速以下不显示；向上快速淡入；漂移时额外增强
    let target = 0
    if (input.racing && input.speedRatio > 0.55) {
      target = Math.min(0.26, ((input.speedRatio - 0.55) / 0.45) * 0.26)
      if (input.drifting) target = Math.min(0.34, target + 0.08)
    }
    const k = 1 - Math.exp(-6 * Math.max(0, dt))
    this.lineOpacity += (target - this.lineOpacity) * k
    if (this.lineOpacity < 0.004) {
      this.clearStreaks()
      return
    }
    this.lines.visible = true
    // Convert the lateral offsets to frustum units. The farthest segment endpoint
    // stays beyond |NDC x| = 6.6 / (9.5 + 1.3), including on ultrawide phones.
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * .5))
    this.lines.scale.set(halfHeight * this.camera.aspect, halfHeight, 1)
    this.lineMat.opacity = this.lineOpacity
    // 流动速度：随车速加快（单位 m/s，相机空间 +Z 方向朝相机移动）
    const flow = 8 + input.speedRatio * 21
    for (let i = 0; i < this.lineCount; i++) {
      this.lineZ[i] += flow * dt
      if (this.lineZ[i] > -4) this.resetLine(i, false)
      const p = i * 6
      this.lineData[p + 2] = this.lineZ[i]
      this.lineData[p + 5] = this.lineZ[i] - this.lineLen[i]
    }
    this.lineGeo.attributes.position.needsUpdate = true
  }

  /** 当前活跃粒子数 / 线段数（诊断用） */
  getCounts(): { particles: number; lines: number; lineOpacity: number } {
    return {
      particles: this.smokePool.aliveCount + this.sparkPool.aliveCount + this.glowPool.aliveCount,
      lines: this.lines.visible ? this.lineCount : 0,
      lineOpacity: Math.round(this.lineOpacity * 100) / 100
    }
  }

  dispose(): void {
    this.lines.removeFromParent()
    this.lineGeo.dispose()
    this.lineMat.dispose()
    this.smokePool.dispose()
    this.sparkPool.dispose()
    this.glowPool.dispose()
    for (const t of this.textures) t.dispose()
    this.textures.length = 0
  }

  private resetLine(i: number, initial: boolean): void {
    const x = (i % 2 ? 1 : -1) * (6.6 + Math.random() * 1.7)
    const y = (Math.random() * 2 - 1) * 8
    const z = initial ? -4 - Math.random() * 5.5 : -8.6 - Math.random() * .9
    const len = .45 + Math.random() * .85
    this.lineZ[i] = z
    this.lineLen[i] = len
    const p = i * 6
    this.lineData[p] = x
    this.lineData[p + 1] = y
    this.lineData[p + 2] = z
    this.lineData[p + 3] = x
    this.lineData[p + 4] = y
    this.lineData[p + 5] = z - len
  }
}
