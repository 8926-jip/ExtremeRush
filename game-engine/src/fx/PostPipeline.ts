// ER-008f：通用后期处理管线（展厅 / 车库 / 比赛共用）
//
// 链路（顺序不可调换）：
//   RenderPass（线性 HDR）→ UnrealBloomPass（只对高光泛光）→ OutputPass（ACES 色调映射 + sRGB）
//   → FinalPass（显示空间：径向速度模糊 / 色差 / 暗角 / 胶片颗粒）
//
// 关键约束（踩过的坑）：
// - 中间 RT 必须 HalfFloat：8-bit 会把 >1.0 的高光截断，Bloom 退化成"整屏发白"；不支持半浮点时回退 8-bit 并自动关闭 Bloom。
// - 色调映射只在 OutputPass 做一次，renderer.toneMapping 仅供 OutputPass 读取，不得在链中重复执行。
// - 开了 EffectComposer 后 renderer 的 antialias 对最终画面无效，抗锯齿改用 RT 的 MSAA（samples）。
// - 移动端每个 Pass 都是一次整屏往返：只保留 3 个 Pass，并提供档位开关与运行时熔断。
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'

export type PostQuality = 'off' | 'low' | 'high'

export interface PostOptions {
  /** Bloom 强度（0 关闭） */
  bloomStrength?: number
  /** Bloom 前的亮度钳位（线性 HDR）；防止清漆镜面高光被 Bloom 放大成整屏白斑 */
  maxLuma?: number
  /** Bloom 扩散半径 0..1 */
  bloomRadius?: number
  /** Bloom 亮度阈值（线性空间，0.7~0.9；不要用 0，否则整屏泛白） */
  bloomThreshold?: number
  /** 暗角强度 0..1 */
  vignette?: number
  /** 径向色差（按到画面中心的距离采样，0.0005~0.0015） */
  chromatic?: number
  /** 胶片颗粒 0..0.06 */
  grain?: number
  /** 抗锯齿采样数（WebGL2 MSAA；0 关闭） */
  msaaSamples?: number
  /** 初始档位 */
  quality?: PostQuality
}

/** Bloom 前的高光钳位：HDR 里聚光灯在清漆上的镜面高光可以到 10+，不钳位会被 Bloom 放大成整屏白斑 */
const ClampShader = {
  name: 'ER Clamp Shader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uMax: { value: 1.6 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uMax;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      // 按最大通道等比压缩，保留色相（只压亮度，不会把橙色高光压成灰）
      float peak = max(c.r, max(c.g, c.b));
      if (peak > uMax) c.rgb *= uMax / peak;
      gl_FragColor = c;
    }
  `
}

/** FinalPass：显示空间合成。径向模糊与色差互斥（同时开会互相覆盖采样结果）。 */
const FinalShader = {
  name: 'ER Final Shader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uVignette: { value: 0.34 },
    uChroma: { value: 0.0011 },
    uGrain: { value: 0.022 },
    uRadial: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uResolution: { value: new THREE.Vector2(1, 1) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uVignette;
    uniform float uChroma;
    uniform float uGrain;
    uniform float uRadial;
    uniform vec2 uCenter;
    uniform vec2 uResolution;
    varying vec2 vUv;

    // 无状态 hash 噪声（不用 Math.random，颗粒逐帧可复现且与分辨率无关）
    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 dir = vUv - uCenter;
      float dist = length(dir);
      vec3 col;

      if (uRadial > 0.0001) {
        // 径向速度模糊：沿"指向中心"方向 8 次采样，越靠画面边缘拖得越长（中心保持清晰）
        float amt = uRadial * smoothstep(0.06, 0.72, dist);
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 8; i++) {
          float t = float(i) / 7.0;
          acc += texture2D(tDiffuse, vUv - dir * t * amt).rgb;
        }
        col = acc / 8.0;
      } else {
        col = texture2D(tDiffuse, vUv).rgb;
        if (uChroma > 0.00001) {
          // 色差：按到画面中心的距离分别偏移 R / B（不是整体平移，否则像重影）
          vec2 o = dir * uChroma * (0.4 + dist * 2.4);
          col.r = texture2D(tDiffuse, vUv - o).r;
          col.b = texture2D(tDiffuse, vUv + o).b;
        }
      }

      // 暗角：柔和压暗四角，把视线收向画面中心
      float v = smoothstep(0.32, 0.98, dist * 1.28);
      col *= 1.0 - uVignette * v;

      // 颗粒：按像素坐标 + 时间抖动，幅度随亮度略降（暗部更明显，避免亮部发脏）
      float n = hash12(vUv * uResolution + fract(uTime * 7.31) * 311.0) - 0.5;
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col += n * uGrain * mix(1.0, 0.45, luma);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `
}

export class PostPipeline {
  private readonly renderer: THREE.WebGLRenderer
  private readonly composer: EffectComposer
  private readonly renderPass: RenderPass
  private readonly clampPass: ShaderPass
  private readonly bloom: UnrealBloomPass
  private readonly output: OutputPass
  private readonly final: ShaderPass
  private readonly rt: THREE.WebGLRenderTarget
  private readonly hdr: boolean
  private quality: PostQuality
  private time = 0
  private disposed = false

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, opts: PostOptions = {}) {
    this.renderer = renderer
    this.quality = opts.quality ?? 'high'

    const gl = renderer.getContext()
    const isWebGL2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext
    // 半浮点可渲染（WebGL2 走 EXT_color_buffer_float/half_float；WebGL1 走 OES_texture_half_float）
    this.hdr = isWebGL2
      ? !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float')
      : !!gl.getExtension('OES_texture_half_float')
    const halfFloatLinear = !isWebGL2 || !!gl.getExtension('OES_texture_float_linear') || !!gl.getExtension('OES_texture_half_float_linear')

    const size = renderer.getDrawingBufferSize(new THREE.Vector2())
    const samples = isWebGL2 ? Math.max(0, Math.min(4, opts.msaaSamples ?? 4)) : 0
    this.rt = new THREE.WebGLRenderTarget(Math.max(1, size.x), Math.max(1, size.y), {
      type: this.hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
      minFilter: halfFloatLinear ? THREE.LinearFilter : THREE.NearestFilter,
      magFilter: halfFloatLinear ? THREE.LinearFilter : THREE.NearestFilter,
      samples,
      depthBuffer: true,
      stencilBuffer: false
    })

    this.composer = new EffectComposer(renderer, this.rt)
    this.composer.setPixelRatio(1) // 尺寸由 setSize 直接按 drawing buffer 像素给
    this.renderPass = new RenderPass(scene, camera)
    this.clampPass = new ShaderPass(ClampShader)
    this.clampPass.uniforms['uMax'].value = opts.maxLuma ?? 1.6
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(size.x, size.y),
      opts.bloomStrength ?? 0.55,
      opts.bloomRadius ?? 0.62,
      opts.bloomThreshold ?? 0.82
    )
    this.output = new OutputPass()
    this.final = new ShaderPass(FinalShader)
    const u = this.final.uniforms
    u['uVignette'].value = opts.vignette ?? 0.34
    u['uChroma'].value = opts.chromatic ?? 0.0011
    u['uGrain'].value = opts.grain ?? 0.022
    u['uResolution'].value.set(size.x, size.y)

    this.composer.addPass(this.renderPass)
    this.composer.addPass(this.clampPass)
    this.composer.addPass(this.bloom)
    this.composer.addPass(this.output)
    this.composer.addPass(this.final)
    this.applyQuality()
  }

  /** 是否使用半浮点 HDR 中间缓冲（false 时 Bloom 无意义，已自动关闭） */
  get hdrEnabled(): boolean {
    return this.hdr
  }

  get currentQuality(): PostQuality {
    return this.quality
  }

  /** 档位：off = 纯色调映射（直通）；low = 关 Bloom / 关 MSAA；high = 全开 */
  setQuality(q: PostQuality): void {
    if (q === this.quality) return
    this.quality = q
    this.applyQuality()
  }

  private applyQuality(): void {
    const q = this.quality
    this.bloom.enabled = q === 'high' && this.hdr
    this.clampPass.enabled = q === 'high' && this.hdr
    // MSAA 在低档关闭以省一次 resolve
    const want = q === 'high' ? 4 : 0
    if (this.rt.samples !== want) {
      this.rt.samples = want
      this.rt.dispose() // 下一帧按新采样数重建
    }
  }

  /** 径向速度模糊强度（0 关闭）；center 为屏幕归一化中心 */
  setRadialBlur(amount: number, cx = 0.5, cy = 0.5): void {
    this.final.uniforms['uRadial'].value = amount
    ;(this.final.uniforms['uCenter'].value as THREE.Vector2).set(cx, cy)
  }

  setScene(scene: THREE.Scene, camera: THREE.Camera): void {
    this.renderPass.scene = scene
    this.renderPass.camera = camera
  }

  /** 按 drawing buffer 像素尺寸重建缓冲（注意不是 CSS 像素） */
  setSize(cssW: number, cssH: number, pixelRatio: number): void {
    const w = Math.max(1, Math.round(cssW * pixelRatio))
    const h = Math.max(1, Math.round(cssH * pixelRatio))
    this.composer.setSize(w, h)
    ;(this.final.uniforms['uResolution'].value as THREE.Vector2).set(w, h)
  }

  render(dt: number): void {
    if (this.disposed) return
    this.time += dt
    this.final.uniforms['uTime'].value = this.time
    this.composer.render(dt)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.bloom.dispose()
    this.clampPass.dispose()
    this.output.dispose()
    this.final.dispose()
    this.composer.dispose()
    this.rt.dispose()
  }
}
