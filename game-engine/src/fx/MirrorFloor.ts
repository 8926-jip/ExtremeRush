// ER-008f：抛光地面镜像反射层（自实现，不用 three 自带 Reflector）
//
// 为什么自己写：
// - Reflector 不暴露镜像相机，无法控制"只反射车和灯箱、不反射地面与墙"，导致每帧整场景渲染两遍；
//   这里可以在 onBeforeRender 里隐藏指定对象，把反射那一遍的开销压到最低。
// - Reflector 的默认着色是"镜面替换"，这里要的是"在已有 PBR 地面之上叠加一层随视角增强的倒影"，
//   地面本身还要继续接收阴影与灯光高光。
//
// 做法：每帧在 mesh.onBeforeRender 里用镜像相机把场景渲染进离屏 RT（线性 HDR），
// 着色器按菲涅尔（掠射角反射更强）+ 9 次采样的粗糙抛光模糊 + 距离衰减叠加到地面。
import * as THREE from 'three'

export interface MirrorFloorOptions {
  /** 反射层半径（米）；圆形，贴合展台 */
  radius: number
  /** 离屏 RT 边长（像素）；移动端建议 512 */
  resolution?: number
  /** 倒影强度 */
  strength?: number
  /** 粗糙抛光模糊半径（UV 单位） */
  blur?: number
  /** 倒影衰减半径：离中心越远越淡（米）；默认等于 radius */
  fadeRadius?: number
  /** 反射那一遍里要隐藏的对象（地面自身、墙等） */
  hide?: THREE.Object3D[]
}

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)

export class MirrorFloor {
  readonly mesh: THREE.Mesh
  readonly material: THREE.ShaderMaterial
  private readonly rt: THREE.WebGLRenderTarget
  private readonly vcam = new THREE.PerspectiveCamera()
  private readonly texMatrix = new THREE.Matrix4()
  private readonly hide: THREE.Object3D[]
  private readonly y0: number
  // 临时量（避免每帧分配）
  private readonly vReflectorPos = new THREE.Vector3()
  private readonly vCamPos = new THREE.Vector3()
  private readonly vNormal = new THREE.Vector3(0, 1, 0)
  private readonly vView = new THREE.Vector3()
  private readonly vLookAt = new THREE.Vector3()
  private readonly vTarget = new THREE.Vector3()
  private readonly vRot = new THREE.Matrix4()
  private readonly vPlane = new THREE.Plane()
  private readonly vClip = new THREE.Vector4()
  private readonly vQ = new THREE.Vector4()
  private renders = 0

  constructor(y0: number, opts: MirrorFloorOptions) {
    this.y0 = y0
    this.hide = opts.hide ?? []
    const res = opts.resolution ?? 512
    // 倒影不需要 HDR（着色器里会钳位），用 8-bit + mipmap：
    // 粗糙抛光所需的模糊直接靠 mip 偏置采样一次完成，比多次固定偏移采样更平滑，
    // 也不会出现"低分辨率锯齿 × 规则偏移"叠出来的格纹。
    this.rt = new THREE.WebGLRenderTarget(res, res, {
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: true
    })
    this.rt.texture.name = 'ER MirrorFloor RT'

    this.material = new THREE.ShaderMaterial({
      name: 'ER MirrorFloor',
      uniforms: {
        tMirror: { value: this.rt.texture },
        textureMatrix: { value: this.texMatrix },
        uStrength: { value: opts.strength ?? 0.85 },
        uBlur: { value: opts.blur ?? 0.0045 },
        uFadeRadius: { value: opts.fadeRadius ?? opts.radius }
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 vUvMirror;
        varying vec3 vWorld;
        void main() {
          vUvMirror = textureMatrix * vec4(position, 1.0);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMirror;
        uniform float uStrength;
        uniform float uBlur;
        uniform float uFadeRadius;
        varying vec4 vUvMirror;
        varying vec3 vWorld;

        void main() {
          vec3 V = normalize(cameraPosition - vWorld);
          float ndv = clamp(V.y, 0.0, 1.0);
          // 菲涅尔：正视时倒影弱，掠射角（低机位）倒影强
          float fres = 0.16 + 0.84 * pow(1.0 - ndv, 3.0);

          vec2 uv = vUvMirror.xy / vUvMirror.w;
          // 粗糙抛光：mip 偏置采样（uBlur 越大取越糊的 mip），1 次采样即可，边缘不产生格纹
          float lod = uBlur;
          vec3 acc = texture2D(tMirror, uv, lod).rgb * 0.5;
          acc += texture2D(tMirror, uv + vec2( uBlur * 0.012, 0.0), lod).rgb * 0.125;
          acc += texture2D(tMirror, uv - vec2( uBlur * 0.012, 0.0), lod).rgb * 0.125;
          acc += texture2D(tMirror, uv + vec2(0.0, uBlur * 0.02), lod).rgb * 0.125;
          acc += texture2D(tMirror, uv - vec2(0.0, uBlur * 0.02), lod).rgb * 0.125;

          // 倒影里的灯箱不设上限会把整块地面带过曝，钳在一个合理的高光量级
          acc = min(acc, vec3(0.9));

          float d = length(vWorld.xz);
          float fade = 1.0 - smoothstep(uFadeRadius * 0.4, uFadeRadius, d);

          gl_FragColor = vec4(acc * uStrength * fres * fade, 1.0);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })

    const geo = new THREE.CircleGeometry(opts.radius, 72)
    geo.rotateX(-Math.PI / 2)
    this.mesh = new THREE.Mesh(geo, this.material)
    this.mesh.name = 'ER MirrorFloor'
    this.mesh.position.y = y0 + 0.002
    this.mesh.renderOrder = 0
    this.mesh.frustumCulled = false
    this.mesh.onBeforeRender = (renderer, scene, camera) => {
      this.renderMirror(renderer, scene, camera as THREE.PerspectiveCamera)
    }
  }

  get renderCount(): number {
    return this.renders
  }

  private renderMirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    const n = this.vNormal
    const rp = this.vReflectorPos.set(0, this.y0, 0)
    const cp = this.vCamPos.setFromMatrixPosition(camera.matrixWorld)
    // 相机在反射平面下方时不渲染（否则镜像矩阵退化）
    if (cp.y - this.y0 <= 0.001) return

    const view = this.vView.subVectors(rp, cp)
    view.reflect(n).negate().add(rp)

    this.vRot.extractRotation(camera.matrixWorld)
    const lookAt = this.vLookAt.set(0, 0, -1).applyMatrix4(this.vRot).add(cp)
    const target = this.vTarget.subVectors(rp, lookAt)
    target.reflect(n).negate().add(rp)

    const vc = this.vcam
    vc.position.copy(view)
    vc.up.set(0, 1, 0).applyMatrix4(this.vRot).reflect(n)
    vc.lookAt(target)
    vc.near = camera.near
    vc.far = camera.far
    vc.updateMatrixWorld()
    vc.projectionMatrix.copy(camera.projectionMatrix)

    this.texMatrix.copy(BIAS)
    this.texMatrix.multiply(vc.projectionMatrix)
    this.texMatrix.multiply(vc.matrixWorldInverse)
    this.texMatrix.multiply(this.mesh.matrixWorld)

    // 斜近裁剪面：把平面以下的东西裁掉（否则地面下的物体会被镜像相机"翻"上来）
    const plane = this.vPlane.setFromNormalAndCoplanarPoint(n, rp)
    plane.applyMatrix4(vc.matrixWorldInverse)
    const clip = this.vClip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const pm = vc.projectionMatrix
    const q = this.vQ
    q.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0]
    q.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5]
    q.z = -1
    q.w = (1 + pm.elements[10]) / pm.elements[14]
    clip.multiplyScalar(2 / clip.dot(q))
    pm.elements[2] = clip.x
    pm.elements[6] = clip.y
    pm.elements[10] = clip.z + 1 - 0.003
    pm.elements[14] = clip.w

    // 反射那一遍里隐藏地面自身 / 墙等（只留车与发光体）
    const prevVisible: boolean[] = []
    for (let i = 0; i < this.hide.length; i++) {
      prevVisible.push(this.hide[i].visible)
      this.hide[i].visible = false
    }
    const selfVisible = this.mesh.visible
    this.mesh.visible = false

    const prevRT = renderer.getRenderTarget()
    const prevXr = renderer.xr.enabled
    const prevShadowAuto = renderer.shadowMap.autoUpdate
    renderer.xr.enabled = false
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(this.rt)
    renderer.state.buffers.depth.setMask(true)
    if (renderer.autoClear === false) renderer.clear()
    renderer.render(scene, vc)
    renderer.xr.enabled = prevXr
    renderer.shadowMap.autoUpdate = prevShadowAuto
    renderer.setRenderTarget(prevRT)

    this.mesh.visible = selfVisible
    for (let i = 0; i < this.hide.length; i++) this.hide[i].visible = prevVisible[i]
    this.renders++
  }

  dispose(): void {
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.rt.dispose()
  }
}
