// 通用赛道渲染（阶段 4）：根据 TrackSpec / TrackModel 的采样中心线程序化生成
// 路面（含断裂路面与移动平台）、路缘/桥体侧裙、护栏、起终点龙门、检查点拱门与各关卡场景装饰，
// 并托管交互实体（金币 / 巨锤 / 挡板 / 路障桶 / 车流）。
// 海岸贴图随本地构建内联，其余赛道沿用原有 Canvas 材质。
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  createBannerTexture,
  createCheckerTexture,
  createChevronTexture,
  createCloudFloorTexture,
  createGuardrailTexture,
  createHazardStripeTexture,
  createLampPoolTexture,
  createPlankTexture,
  createRoadTexture,
  createWaterTexture
} from '../core/ProceduralTextures'
import { TrackEntities } from './Entities'
import { coastGates } from './CoastGates'
import { coastMap } from './CoastMaps'
import {
  buildCoastShowcase,
  type CoastShowcaseHandle
} from './CoastShowcase'
import { TrackModel, type TrackSample, type TrackSpec } from './TrackModel'

interface PlatformRuntime {
  mesh: THREE.Mesh
  amp: number
  omega: number
  phase: number
  rightX: number
  rightZ: number
}

const ROAD_TILE_METERS = 23.5

export class Track {
  readonly group = new THREE.Group()
  readonly model: TrackModel
  readonly entities: TrackEntities

  private readonly spec: TrackSpec
  private readonly disposables: Array<{ dispose(): void }> = []
  private readonly checkpointMaterials: THREE.MeshStandardMaterial[] = []
  private readonly platforms: PlatformRuntime[] = []
  private readonly hazardTex: THREE.CanvasTexture
  private readonly roadTex: THREE.Texture
  private readonly roadMatAsphalt: THREE.MeshStandardMaterial
  private readonly roadMatCanyon: THREE.MeshStandardMaterial
  private readonly roadMatSky: THREE.MeshStandardMaterial
  private readonly roadMatBridge: THREE.MeshStandardMaterial
  private readonly roadMatPlatform: THREE.MeshStandardMaterial
  private readonly skirtMat: THREE.MeshStandardMaterial
  private readonly neonMat: THREE.MeshStandardMaterial
  private readonly hazardEdgeMat: THREE.MeshStandardMaterial
  // 阶段 6：程序化环境贴图与滚动动画（水面 / 云海）
  private readonly waterTex: THREE.CanvasTexture
  private readonly cloudTex: THREE.CanvasTexture
  private readonly lampPoolTex: THREE.CanvasTexture
  private readonly chevronTex: THREE.CanvasTexture
  private readonly animatedTextures: Array<{ tex: THREE.Texture; sx: number; sy: number }> = []
  // ER-008：海景示范赛道（仅 coast）的专项高细节场景
  private readonly isCoastShowcase: boolean
  private roadRoughTex: THREE.Texture | null = null
  private coastFx: CoastShowcaseHandle | null = null

  constructor(spec: TrackSpec, maxAnisotropy: number) {
    this.spec = spec
    this.isCoastShowcase = spec.kind === 'coast'
    this.group.name = 'Track'
    this.model = new TrackModel(spec)

    // ---------- 共享材质 ----------
    // ER-008：海景直道使用高细节沥青贴图（骨料颗粒 / 轮迹 / 修补块 / 清晰标线）
    this.roadTex = this.isCoastShowcase ? coastMap('road', Math.min(8, maxAnisotropy)) : createRoadTexture(maxAnisotropy)
    this.roadTex.wrapS = THREE.ClampToEdgeWrapping
    this.roadTex.wrapT = THREE.RepeatWrapping
    this.hazardTex = createHazardStripeTexture()
    this.hazardTex.repeat.set(1, 1)
    const plankTex = createPlankTexture()
    this.disposables.push(this.roadTex, this.hazardTex, plankTex)

    // ---------- 阶段 6：环境贴图（水面流动 / 云海漂移 / 路灯地面光池 / 弯道箭头牌） ----------
    this.waterTex = createWaterTexture()
    this.waterTex.repeat.set(40, 40)
    this.cloudTex = createCloudFloorTexture()
    this.cloudTex.repeat.set(16, 16)
    this.lampPoolTex = createLampPoolTexture()
    this.chevronTex = createChevronTexture()
    this.disposables.push(this.waterTex, this.cloudTex, this.lampPoolTex, this.chevronTex)
    this.animatedTextures.push({ tex: this.waterTex, sx: 0.004, sy: 0.012 })
    this.animatedTextures.push({ tex: this.cloudTex, sx: 0.0022, sy: 0.0016 })

    let roadNormal: THREE.Texture | null = null
    if (this.isCoastShowcase) {
      this.roadRoughTex = coastMap('roughness', Math.min(4, maxAnisotropy))
      roadNormal = coastMap('roadNormal', Math.min(4, maxAnisotropy))
      roadNormal.repeat.set(3, 4)
      this.disposables.push(this.roadRoughTex, roadNormal)
    }
    this.roadMatAsphalt = new THREE.MeshStandardMaterial({
      map: this.roadTex,
      normalMap: roadNormal,
      normalScale: new THREE.Vector2(0.74, 0.74),
      roughnessMap: this.roadRoughTex,
      roughness: this.isCoastShowcase ? 1.0 : 0.88,
      metalness: this.isCoastShowcase ? 0.0 : 0.06,
      color: 0xffffff,
      envMapIntensity: this.isCoastShowcase ? 0.5 : 1.0
    })
    this.roadMatCanyon = new THREE.MeshStandardMaterial({ map: this.roadTex, roughness: 0.92, metalness: 0.04, color: 0xd7b396 })
    this.roadMatSky = new THREE.MeshStandardMaterial({ color: 0x1c2b48, roughness: 0.48, metalness: 0.42, emissive: 0x091726, emissiveIntensity: 0.5 })
    this.roadMatBridge = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.86, metalness: 0.05, color: 0xffffff })
    this.roadMatPlatform = new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.55, metalness: 0.3, color: 0xffffff, emissive: 0x3a2c00, emissiveIntensity: 0.25 })
    this.skirtMat = new THREE.MeshStandardMaterial({ color: 0x2a323d, roughness: 0.82, metalness: 0.2 })
    this.neonMat = new THREE.MeshStandardMaterial({ color: 0x0a2733, emissive: 0x37dcff, emissiveIntensity: 1.5, roughness: 0.35, metalness: 0.2 })
    this.hazardEdgeMat = new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.6, metalness: 0.2, emissive: 0x2a1e00, emissiveIntensity: 0.2 })
    this.disposables.push(
      this.roadMatAsphalt,
      this.roadMatCanyon,
      this.roadMatSky,
      this.roadMatBridge,
      this.roadMatPlatform,
      this.skirtMat,
      this.neonMat,
      this.hazardEdgeMat
    )

    // ---------- 静态几何 ----------
    this.buildRoadRibbons()
    if (!this.isCoastShowcase) this.buildEdgeStrips()
    this.buildSkirts()
    // ER-008：海景直道由 CoastShowcase 构建 W 型护栏与完整海岸环境，其余关卡保持通用护栏
    if (!this.isCoastShowcase) this.buildGuards()
    this.buildGantries()
    if (!this.isCoastShowcase) this.buildCheckpoints()
    if (!this.isCoastShowcase) this.buildDecor()
    this.buildCurveChevrons()

    // ---------- 交互实体 ----------
    this.entities = new TrackEntities(this.model)
    this.group.add(this.entities.group)
    if (this.isCoastShowcase) {
      this.coastFx = buildCoastShowcase(this.group, this.model, maxAnisotropy)
    }
    this.updateDynamic(0)
  }

  /** 每帧更新动态视觉：移动平台、金币、巨锤、挡板、车流（纯时间函数，便于复现） */
  updateDynamic(time: number, camera?: THREE.Camera): void {
    // 阶段 6：水面 / 云海贴图 UV 缓慢滚动（纯视觉动画，与判定无关）
    for (const a of this.animatedTextures) {
      a.tex.offset.x = (time * a.sx) % 1
      a.tex.offset.y = (time * a.sy) % 1
    }
    // ER-008：海岸专项场景动画（海面着色器时间 + 相机位置）
    if (this.coastFx) this.coastFx.update(time, camera)
    for (const p of this.platforms) {
      const off = p.amp * Math.sin(p.omega * time + p.phase)
      p.mesh.position.set(p.rightX * off, 0, p.rightZ * off)
    }
    this.entities.updateDynamic(time, camera)
  }

  // 检查点拱门两种状态：待通过（冷色微光）/ 已通过（暗绿微光）。
  private static readonly CP_IDLE = { color: 0x0a2a3a, emissive: 0x2cc8ff, intensity: 0.85 }
  private static readonly CP_PASSED = { color: 0x123524, emissive: 0x2fd17a, intensity: 0.38 }

  markCheckpointPassed(index: number): void {
    const mat = this.checkpointMaterials[index]
    if (!mat) return
    mat.color.setHex(Track.CP_PASSED.color)
    mat.emissive.setHex(Track.CP_PASSED.emissive)
    mat.emissiveIntensity = Track.CP_PASSED.intensity
  }

  resetCheckpoints(): void {
    for (const mat of this.checkpointMaterials) {
      mat.color.setHex(Track.CP_IDLE.color)
      mat.emissive.setHex(Track.CP_IDLE.emissive)
      mat.emissiveIntensity = Track.CP_IDLE.intensity
    }
  }

  /** ER-008：海景示范赛道的大气覆盖（天空穹顶 + 暖色海雾），其余关卡不做处理 */
  applySceneAtmosphere(scene: THREE.Scene): void {
    if (this.coastFx) this.coastFx.applyAtmosphere(scene)
  }

  /** ER-008f：用场景真实天空烘焙环境反射（仅海岸示范赛道有；其余关卡返回 null，沿用通用环境贴图） */
  createSceneEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget | null {
    return this.coastFx ? this.coastFx.createEnvironment(renderer) : null
  }

  dispose(): void {
    if (this.coastFx) {
      this.coastFx.dispose()
      this.coastFx = null
    }
    for (const d of this.disposables) d.dispose()
    this.disposables.length = 0
    this.entities.dispose()
    this.group.removeFromParent()
    this.group.clear()
  }

  // ================= 路面 =================

  private materialForStyle(style: TrackSample['style']): THREE.Material {
    switch (style) {
      case 'sky':
        return this.roadMatSky
      case 'canyon':
        return this.roadMatCanyon
      case 'bridge':
        return this.roadMatBridge
      case 'platform':
        return this.roadMatPlatform
      default:
        return this.roadMatAsphalt
    }
  }

  /**
   * 生成路面带状网格：把连续、同材质、非移动平台的采样点合并为一个 Mesh。
   * 断裂路面（bandFn）按每个采样点自己的 band 生成，缺掉的那一半自然没有几何。
   */
  private buildRoadRibbons(): void {
    const samples = this.model.samples
    let run: TrackSample[] = []
    const flush = (): void => {
      if (run.length >= 2) this.createRoadMesh(run, null)
      run = []
    }
    for (const sp of samples) {
      const piece = this.model.pieces[sp.pieceIndex]
      const movable = piece.spec.surface === 'platform'
      if (movable) {
        flush()
        continue
      }
      if (!sp.hasSurface) {
        flush()
        continue
      }
      const style = sp.style
      if (run.length > 0 && run[run.length - 1].style !== style) flush()
      run.push(sp)
    }
    flush()

    // 移动平台：独立网格，按 slide 公式整体横向平移；警示条带作为子网格随平台一起移动
    for (const piece of this.model.pieces) {
      const slide = piece.spec.slide
      if (piece.spec.surface !== 'platform' || !slide) continue
      const list = samples.filter((sp) => sp.pieceIndex === piece.index)
      const mesh = this.createRoadMesh(list, piece.spec.surfaceStyle ?? 'platform')
      if (!mesh) continue
      const edgeL = this.createEdgeStripMesh(list, 'left', 0.45, this.hazardEdgeMat, 0.03, 3)
      const edgeR = this.createEdgeStripMesh(list, 'right', 0.45, this.hazardEdgeMat, 0.03, 3)
      if (edgeL) mesh.add(edgeL)
      if (edgeR) mesh.add(edgeR)
      const mid = list[Math.floor(list.length / 2)]
      const rightX = Math.cos(mid.heading)
      const rightZ = -Math.sin(mid.heading)
      this.platforms.push({
        mesh,
        amp: slide.amp,
        omega: slide.omega,
        phase: slide.phase ?? 0,
        rightX,
        rightZ
      })
    }
  }

  private createRoadMesh(list: TrackSample[], styleOverride: TrackSample['style'] | null): THREE.Mesh | null {
    if (list.length < 2) return null
    const style = styleOverride ?? list[0].style
    const uvMode: 'road' | 'plank' | 'hazard' =
      style === 'bridge' ? 'plank' : style === 'platform' ? 'hazard' : 'road'
    const positions: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    for (let k = 0; k < list.length; k++) {
      const sp = list[k]
      const rx = Math.cos(sp.heading)
      const rz = -Math.sin(sp.heading)
      const dL = sp.bandMin
      const dR = sp.bandMax
      positions.push(sp.x + rx * dL, sp.y, sp.z + rz * dL)
      positions.push(sp.x + rx * dR, sp.y, sp.z + rz * dR)
      const piece = this.model.pieces[sp.pieceIndex]
      const hw = piece.halfWidth
      let uL: number
      let uR: number
      let v: number
      if (uvMode === 'road') {
        uL = 0.5 + dL / (2 * hw)
        uR = 0.5 + dR / (2 * hw)
        v = sp.s / ROAD_TILE_METERS
      } else if (uvMode === 'plank') {
        uL = 0
        uR = 1
        v = sp.s / 3
      } else {
        uL = 0
        uR = 1
        v = sp.s / 4
      }
      uvs.push(uL, v, uR, v)
      if (k > 0) {
        const a = (k - 1) * 2
        const b = a + 1
        const d = k * 2
        const c = d + 1
        // 三角形绕序保证法线朝上（见 Track 开发说明）
        indices.push(a, b, d, b, c, d)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mat = this.materialForStyle(style)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.name = 'Road'
    this.group.add(mesh)
    this.disposables.push(geo)
    return mesh
  }

  /** 生成一条沿可通行带边缘的窄条带网格（顶点为世界坐标，可单独挂到平台网格上随之移动） */
  private createEdgeStripMesh(
    list: TrackSample[],
    edge: 'left' | 'right',
    width: number,
    mat: THREE.Material,
    yLift: number,
    uvScaleS = 2
  ): THREE.Mesh | null {
    if (list.length < 2) return null
    const positions: number[] = []
    const uvs: number[] = []
    const indices: number[] = []
    for (let k = 0; k < list.length; k++) {
      const sp = list[k]
      const rx = Math.cos(sp.heading)
      const rz = -Math.sin(sp.heading)
      const edgeD = edge === 'left' ? sp.bandMin : sp.bandMax
      const inner = edge === 'left' ? edgeD + width : edgeD - width
      positions.push(sp.x + rx * edgeD, sp.y + yLift, sp.z + rz * edgeD)
      positions.push(sp.x + rx * inner, sp.y + yLift, sp.z + rz * inner)
      uvs.push(0, sp.s / uvScaleS, 1, sp.s / uvScaleS)
      if (k > 0) {
        const a = (k - 1) * 2
        const b = a + 1
        const d = k * 2
        const c = d + 1
        indices.push(a, b, d, b, c, d)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, mat)
    mesh.name = 'EdgeStrip'
    this.disposables.push(geo)
    return mesh
  }

  /** 路面边缘条带：天空赛道发光路缘；断裂路面沿可通行带边缘贴黄黑警示条（移动平台的边缘条带在 buildRoadRibbons 中作为平台子网格生成） */
  private buildEdgeStrips(): void {
    const samples = this.model.samples
    const collectRuns = (predicate: (sp: TrackSample) => boolean): TrackSample[][] => {
      const runs: TrackSample[][] = []
      let cur: TrackSample[] = []
      for (const sp of samples) {
        const piece = this.model.pieces[sp.pieceIndex]
        const movable = piece.spec.surface === 'platform'
        if (predicate(sp) && sp.hasSurface && !movable) cur.push(sp)
        else {
          if (cur.length >= 2) runs.push(cur)
          cur = []
        }
      }
      if (cur.length >= 2) runs.push(cur)
      return runs
    }

    // 天空赛道：两侧青色发光路缘
    for (const run of collectRuns((sp) => sp.style === 'sky')) {
      const l = this.createEdgeStripMesh(run, 'left', 0.22, this.neonMat, 0.04, 2)
      const r = this.createEdgeStripMesh(run, 'right', 0.22, this.neonMat, 0.04, 2)
      if (l) this.group.add(l)
      if (r) this.group.add(r)
    }
    // 断裂路面：沿实际可通行带边缘贴黄黑警示条
    for (const run of collectRuns((sp) => !!this.model.pieces[sp.pieceIndex].spec.bandFn)) {
      const l = this.createEdgeStripMesh(run, 'left', 0.42, this.hazardEdgeMat, 0.025, 3)
      const r = this.createEdgeStripMesh(run, 'right', 0.42, this.hazardEdgeMat, 0.025, 3)
      if (l) this.group.add(l)
      if (r) this.group.add(r)
    }
  }


  /** 桥体侧裙：沿可通行带两侧向下延伸 1.3m，让高架 / 悬浮赛道有厚度 */
  private buildSkirts(): void {
    const samples = this.model.samples
    const positions: number[] = []
    const indices: number[] = []
    let vertexCount = 0
    const addRun = (list: TrackSample[]): void => {
      if (list.length < 2) return
      const start = vertexCount
      for (const sp of list) {
        const rx = Math.cos(sp.heading)
        const rz = -Math.sin(sp.heading)
        for (const d of [sp.bandMin, sp.bandMax]) {
          const bx = sp.x + rx * d
          const bz = sp.z + rz * d
          positions.push(bx, sp.y + 0.01, bz, bx, sp.y - 1.3, bz)
          vertexCount += 2
        }
      }
      // 每个采样点 4 个顶点：[leftTop, leftBottom, rightTop, rightBottom]
      for (let k = 1; k < list.length; k++) {
        const p0 = start + (k - 1) * 4
        const p1 = start + k * 4
        // 左侧面 (leftTop, leftBottom) 与右侧面 (rightTop, rightBottom)
        indices.push(p0, p0 + 1, p1, p0 + 1, p1 + 1, p1)
        indices.push(p0 + 2, p1 + 2, p0 + 3, p0 + 3, p1 + 2, p1 + 3)
      }
    }
    let run: TrackSample[] = []
    for (const sp of samples) {
      const piece = this.model.pieces[sp.pieceIndex]
      const movable = piece.spec.surface === 'platform'
      if (sp.hasSurface && !movable) run.push(sp)
      else {
        addRun(run)
        run = []
      }
    }
    addRun(run)
    if (indices.length === 0) return
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mesh = new THREE.Mesh(geo, this.skirtMat)
    mesh.material.side = THREE.DoubleSide
    mesh.name = 'Skirts'
    this.group.add(mesh)
    this.disposables.push(geo)
  }

  // ================= 护栏 =================

  private buildGuards(): void {
    const samples = this.model.samples
    const guardTex = createGuardrailTexture()
    this.disposables.push(guardTex)
    const metalMat = new THREE.MeshStandardMaterial({
      map: guardTex,
      metalness: 0.82,
      roughness: 0.34,
      color: 0xffffff,
      side: THREE.DoubleSide
    })
    this.disposables.push(metalMat)

    const postGeo = new THREE.BoxGeometry(0.12, 0.8, 0.14)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6d7782, metalness: 0.7, roughness: 0.45 })
    this.disposables.push(postGeo, postMat)
    const postMatrices: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()

    for (const side of ['left', 'right'] as const) {
      const offsetKey = side === 'left' ? 'guardLeft' : 'guardRight'
      // 连续有效采样点组成一段护栏
      let run: TrackSample[] = []
      const flush = (): void => {
        if (run.length < 2) {
          run = []
          return
        }
        const style = run[0].style
        const neon = style === 'sky'
        const positions: number[] = []
        const uvs: number[] = []
        const indices: number[] = []
        for (let k = 0; k < run.length; k++) {
          const sp = run[k]
          const g = (sp[offsetKey] ?? 0) * (side === 'left' ? -1 : 1)
          const rx = Math.cos(sp.heading)
          const rz = -Math.sin(sp.heading)
          const bx = sp.x + rx * g
          const bz = sp.z + rz * g
          positions.push(bx, sp.y + 0.45, bz, bx, sp.y + 0.95, bz)
          uvs.push(sp.s / 4, 0, sp.s / 4, 1)
          if (k > 0) {
            const a = (k - 1) * 2
            const b = a + 1
            const d = k * 2
            const c = d + 1
            indices.push(a, b, d, b, c, d)
          }
        }
        const geo = new THREE.BufferGeometry()
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
        geo.setIndex(indices)
        geo.computeVertexNormals()
        const mesh = new THREE.Mesh(geo, neon ? this.neonMat : metalMat)
        mesh.name = 'Guardrail'
        this.group.add(mesh)
        this.disposables.push(geo)

        // 立柱：每 2 个采样点（4m）一根；天空赛道用细发光柱
        if (!neon) {
          for (let k = 0; k < run.length; k += 2) {
            const sp = run[k]
            const g = (sp[offsetKey] ?? 0) * (side === 'left' ? -1 : 1)
            const rx = Math.cos(sp.heading)
            const rz = -Math.sin(sp.heading)
            const g2 = g + (side === 'left' ? -0.14 : 0.14)
            dummy.position.set(sp.x + rx * g2, sp.y + 0.4, sp.z + rz * g2)
            dummy.rotation.set(0, sp.heading, 0)
            dummy.scale.setScalar(1)
            dummy.updateMatrix()
            postMatrices.push(dummy.matrix.clone())
          }
        }
        run = []
      }

      for (const sp of samples) {
        const active = sp.hasSurface && sp[offsetKey] !== null
        if (active) {
          if (run.length > 0 && run[run.length - 1].style !== sp.style) flush()
          run.push(sp)
        } else {
          flush()
        }
      }
      flush()
    }

    if (postMatrices.length > 0) {
      const posts = new THREE.InstancedMesh(postGeo, postMat, postMatrices.length)
      posts.name = 'GuardPosts'
      postMatrices.forEach((m, i) => posts.setMatrixAt(i, m))
      posts.instanceMatrix.needsUpdate = true
      this.group.add(posts)
    }
  }

  // ================= 龙门 / 检查点 =================

  private buildGantries(): void {
    if (this.isCoastShowcase) {
      coastGates(this.group, this.spec, this.disposables, this.checkpointMaterials, Track.CP_IDLE)
    } else {
      const startTex = createBannerTexture('EXTREME RUSH', '极速狂飙：极限赛道 · START', '#0c1524', '#ff7a2f')
      const finishTex = createBannerTexture('FINISH', '终点 · 全速冲线', '#0b1c2e', '#3ddcff')
      this.disposables.push(startTex, finishTex)
      this.buildGantry(this.spec.startLineS, startTex, 0x1e2836)
      this.buildGantry(this.spec.finishS, finishTex, 0x162a3d)
    }

    const checker = createCheckerTexture()
    checker.wrapS = THREE.RepeatWrapping
    checker.repeat.set(12, 1)
    this.disposables.push(checker)
    const lineMat = new THREE.MeshStandardMaterial({
      map: checker,
      roughness: 0.7,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
    this.disposables.push(lineMat)
    for (const [s, depth] of [
      [this.spec.startLineS, 2.2],
      [this.spec.finishS, 2.6]
    ] as Array<[number, number]>) {
      const sp = this.model.sampleAt(s)
      const piece = this.model.pieces[sp.pieceIndex]
      const width = Math.min(piece.halfWidth * 2, this.isCoastShowcase ? 13.68 : 17.2)
      const geo = new THREE.PlaneGeometry(width, depth)
      const line = new THREE.Mesh(geo, lineMat)
      const p = this.model.pointAt(s, 0)
      line.rotation.order = 'YXZ'
      line.rotation.y = p.heading
      line.rotation.x = -Math.PI / 2
      line.position.set(p.x, p.y + 0.02, p.z)
      line.receiveShadow = true
      this.group.add(line)
      this.disposables.push(geo)
    }
  }

  private buildGantry(s: number, banner: THREE.Texture, pillarColor: number): void {
    const sp = this.model.sampleAt(s)
    const piece = this.model.pieces[sp.pieceIndex]
    const halfSpan = Math.max(2.6, piece.halfWidth - 0.5)
    const mat = new THREE.MeshStandardMaterial({ color: pillarColor, metalness: 0.6, roughness: 0.4 })
    const p1 = new THREE.BoxGeometry(0.5, 7.4, 0.5).translate(-halfSpan, 3.7, 0)
    const p2 = new THREE.BoxGeometry(0.5, 7.4, 0.5).translate(halfSpan, 3.7, 0)
    const top = new THREE.BoxGeometry(halfSpan * 2 + 0.5, 0.9, 0.5).translate(0, 7.3, 0)
    const frameGeo = mergeGeometries([p1, p2, top])
    p1.dispose()
    p2.dispose()
    top.dispose()
    if (!frameGeo) return
    const p = this.model.pointAt(s, 0)
    const frame = new THREE.Mesh(frameGeo, mat)
    frame.position.set(p.x, p.y, p.z)
    frame.rotation.y = p.heading
    this.group.add(frame)

    const bannerGeo = new THREE.PlaneGeometry(halfSpan * 2 - 1.2, 1.9)
    const bannerMat = new THREE.MeshBasicMaterial({ map: banner, toneMapped: false })
    const front = new THREE.Mesh(bannerGeo, bannerMat)
    front.position.set(p.x, p.y + 5.9, p.z)
    front.rotation.y = p.heading
    front.translateZ(0.3)
    this.group.add(front)
    const back = new THREE.Mesh(bannerGeo, bannerMat)
    back.position.set(p.x, p.y + 5.9, p.z)
    back.rotation.y = p.heading + Math.PI
    back.translateZ(0.3)
    this.group.add(back)

    this.disposables.push(frameGeo, mat, bannerGeo, bannerMat)
  }

  private buildCheckpoints(): void {
    for (const s of this.spec.checkpointsS) {
      const sp = this.model.sampleAt(s)
      const piece = this.model.pieces[sp.pieceIndex]
      const half = piece.halfWidth >= 6 ? Math.min(7.2, piece.halfWidth - 0.4) : Math.max(1.4, piece.halfWidth - 0.35)
      const height = piece.halfWidth >= 6 ? 5.4 : 4.2
      const left = new THREE.BoxGeometry(0.34, height, 0.34).translate(-half, height / 2, 0)
      const right = new THREE.BoxGeometry(0.34, height, 0.34).translate(half, height / 2, 0)
      const top = new THREE.BoxGeometry(half * 2 + 0.35, 0.4, 0.4).translate(0, height + 0.1, 0)
      const geo = mergeGeometries([left, right, top])
      left.dispose()
      right.dispose()
      top.dispose()
      if (!geo) continue
      const mat = new THREE.MeshStandardMaterial({
        color: Track.CP_IDLE.color,
        emissive: Track.CP_IDLE.emissive,
        emissiveIntensity: Track.CP_IDLE.intensity,
        roughness: 0.4,
        metalness: 0.3
      })
      const p = this.model.pointAt(s, 0)
      const arch = new THREE.Mesh(geo, mat)
      arch.position.set(p.x, p.y, p.z)
      arch.rotation.y = p.heading
      this.group.add(arch)
      this.checkpointMaterials.push(mat)
      this.disposables.push(geo, mat)
    }
  }

  // ================= 场景装饰（按关卡类型） =================

  private buildDecor(): void {
    const kind = this.spec.kind
    if (kind === 'coast') this.buildCoastDecor()
    else if (kind === 'stunt') this.buildStuntDecor()
    else if (kind === 'obstacle') this.buildObstacleDecor()
    else if (kind === 'highway') this.buildHighwayDecor()
    else if (kind === 'physics') this.buildPhysicsDecor()
  }

  /** 收集某个分区内的采样点（按固定步长） */
  private zoneSamples(zone: TrackSample['zone'], stepMeters: number): TrackSample[] {
    const out: TrackSample[] = []
    let next = 0
    for (const sp of this.model.samples) {
      if (sp.zone !== zone || !sp.hasSurface) continue
      if (sp.s >= next) {
        out.push(sp)
        next = sp.s + stepMeters
      }
    }
    return out
  }

  private bounds(): { cx: number; cz: number; minX: number; maxX: number; minZ: number; maxZ: number } {
    let minX = Infinity
    let maxX = -Infinity
    let minZ = Infinity
    let maxZ = -Infinity
    for (const sp of this.model.samples) {
      minX = Math.min(minX, sp.x)
      maxX = Math.max(maxX, sp.x)
      minZ = Math.min(minZ, sp.z)
      maxZ = Math.max(maxZ, sp.z)
    }
    return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, minX, maxX, minZ, maxZ }
  }

  /** 合并一组变换后的几何体为单个 Mesh（降低 draw call） */
  private addMerged(geos: THREE.BufferGeometry[], mat: THREE.Material, matrices: THREE.Matrix4[], name: string): THREE.Mesh | null {
    if (matrices.length === 0) return null
    const parts: THREE.BufferGeometry[] = []
    for (const base of geos) {
      for (const m of matrices) {
        const g = base.clone()
        g.applyMatrix4(m)
        parts.push(g)
      }
    }
    const merged = mergeGeometries(parts)
    parts.forEach((g) => g.dispose())
    if (!merged) return null
    const mesh = new THREE.Mesh(merged, mat)
    mesh.name = name
    this.group.add(mesh)
    this.disposables.push(merged)
    return mesh
  }

  private matrixAt(x: number, y: number, z: number, heading: number, sx = 1, sy = 1, sz = 1): THREE.Matrix4 {
    const dummy = new THREE.Object3D()
    dummy.position.set(x, y, z)
    dummy.rotation.set(0, heading, 0)
    dummy.scale.set(sx, sy, sz)
    dummy.updateMatrix()
    return dummy.matrix.clone()
  }

  // ---------- 1. 海景直道（与阶段 2/3 观感保持一致） ----------

  private buildCoastDecor(): void {
    const seaGeo = new THREE.PlaneGeometry(5200, 5200)
    const seaMat = new THREE.MeshStandardMaterial({ map: this.waterTex, color: 0xffffff, roughness: 0.3, metalness: 0.3 })
    const sea = new THREE.Mesh(seaGeo, seaMat)
    sea.rotation.x = -Math.PI / 2
    sea.position.set(0, -32, -420)
    this.group.add(sea)
    this.disposables.push(seaGeo, seaMat)

    const islandGeo = new THREE.ConeGeometry(1, 1, 7)
    const islandMat = new THREE.MeshStandardMaterial({ color: 0x2c3e56, roughness: 1, metalness: 0 })
    const layout: Array<[number, number, number, number]> = [
      [-560, -560, 190, 62],
      [-820, -980, 250, 96],
      [-700, -1520, 220, 80],
      [-1040, -340, 260, 88],
      [600, -500, 180, 56],
      [880, -920, 260, 102],
      [760, -1560, 240, 88],
      [1080, -300, 270, 84],
      [-360, 260, 160, 48],
      [420, 300, 160, 46],
      [-980, 180, 240, 80],
      [1000, 160, 230, 74],
      [-1420, -720, 300, 110],
      [1460, -780, 300, 104]
    ]
    const islands = new THREE.InstancedMesh(islandGeo, islandMat, layout.length)
    const dummy = new THREE.Object3D()
    layout.forEach(([x, z, r, h], i) => {
      dummy.position.set(x, -32 + h / 2 - 1, z)
      dummy.scale.set(r, h, r)
      dummy.rotation.set(0, i * 0.7, 0)
      dummy.updateMatrix()
      islands.setMatrixAt(i, dummy.matrix)
    })
    islands.instanceMatrix.needsUpdate = true
    this.group.add(islands)
    this.disposables.push(islandGeo, islandMat)

    // 路灯：两侧每 45m 一根（与阶段 2 相同：灯臂朝路内）
    this.buildStreetLights(0, this.model.totalLength - 10, 45)
  }

  private buildStreetLights(fromS: number, toS: number, spacing: number): void {
    const poles: THREE.Matrix4[] = []
    const arms: THREE.Matrix4[] = []
    const lamps: THREE.Matrix4[] = []
    const pools: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()
    for (let s = fromS; s <= toS; s += spacing) {
      const sp = this.model.sampleAt(s)
      const piece = this.model.pieces[sp.pieceIndex]
      if (!sp.hasSurface) continue
      const hw = piece.halfWidth
      if (hw < 4) continue
      for (const side of [-1, 1]) {
        const cx = sp.x + Math.cos(sp.heading) * side * (hw - 0.45)
        const cz = sp.z - Math.sin(sp.heading) * side * (hw - 0.45)
        // 灯杆
        dummy.position.set(cx, sp.y + 4.1, cz)
        dummy.rotation.set(0, sp.heading, 0)
        dummy.updateMatrix()
        poles.push(dummy.matrix.clone())
        // 灯臂（朝路内）
        dummy.position.set(cx, sp.y + 8.16, cz)
        dummy.rotation.set(0, sp.heading, 0)
        dummy.updateMatrix()
        dummy.translateX(-side * 0.95)
        dummy.updateMatrix()
        arms.push(dummy.matrix.clone())
        // 灯头
        dummy.position.set(cx, sp.y + 8.08, cz)
        dummy.rotation.set(0, sp.heading, 0)
        dummy.updateMatrix()
        dummy.translateX(-side * 1.9)
        dummy.updateMatrix()
        lamps.push(dummy.matrix.clone())
        // 阶段 6：灯头下方的路面暖色光池（加色平面）
        const poolX = cx + Math.cos(sp.heading) * (-side * 1.9)
        const poolZ = cz - Math.sin(sp.heading) * (-side * 1.9)
        pools.push(this.matrixAt(poolX, sp.y + 0.06, poolZ, sp.heading))
      }
    }
    if (poles.length === 0) return
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.14, 8.2, 8)
    const armGeo = new THREE.BoxGeometry(1.9, 0.09, 0.12)
    const lampGeo = new THREE.BoxGeometry(0.55, 0.1, 0.24)
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, metalness: 0.65, roughness: 0.42 })
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0x111111,
      emissive: 0xffe2a8,
      emissiveIntensity: 2.4,
      roughness: 0.4
    })
    const poleMesh = new THREE.InstancedMesh(poleGeo, poleMat, poles.length)
    poles.forEach((m, i) => poleMesh.setMatrixAt(i, m))
    poleMesh.instanceMatrix.needsUpdate = true
    const armMesh = new THREE.InstancedMesh(armGeo, poleMat, arms.length)
    arms.forEach((m, i) => armMesh.setMatrixAt(i, m))
    armMesh.instanceMatrix.needsUpdate = true
    const lampMesh = new THREE.InstancedMesh(lampGeo, lampMat, lamps.length)
    lamps.forEach((m, i) => lampMesh.setMatrixAt(i, m))
    lampMesh.instanceMatrix.needsUpdate = true
    this.group.add(poleMesh, armMesh, lampMesh)
    this.disposables.push(poleGeo, armGeo, lampGeo, poleMat, lampMat)

    // 路面暖色光池：单次绘制（合并所有路灯下的光斑）
    const poolGeo = new THREE.PlaneGeometry(8.6, 5.8)
    poolGeo.rotateX(-Math.PI / 2)
    const poolMat = new THREE.MeshBasicMaterial({
      map: this.lampPoolTex,
      color: 0xffd9a8,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
    const poolMesh = this.addMerged([poolGeo], poolMat, pools, 'LampPools')
    if (poolMesh) poolMesh.renderOrder = 2
    poolGeo.dispose()
    this.disposables.push(poolMat)
  }

  /** 弯道导向箭头牌（阶段 6）：在急弯外侧护栏旁放置黄色人字箭头，提示弯向并增强速度感 */
  private buildCurveChevrons(): void {
    const boards: THREE.Matrix4[] = []
    const dummy = new THREE.Object3D()
    for (const piece of this.model.pieces) {
      const turn = piece.spec.turn ?? 0
      if (Math.abs(turn) < 35) continue
      if (piece.length < 40) continue
      // 左转（turn>0）外侧在右侧（d 为正），右转外侧在左侧
      const outside = turn > 0 ? 1 : -1
      const guard = piece.spec.guard ?? 'both'
      const guarded = guard === 'both' || (guard === 'left' && outside < 0) || (guard === 'right' && outside > 0)
      if (!guarded) continue
      const start = piece.startS + 10
      const end = piece.startS + piece.length - 10
      for (let s = start; s <= end; s += 18) {
        const sp = this.model.sampleAt(s)
        if (!sp.hasSurface) continue
        const d = outside * (piece.halfWidth + 0.85)
        dummy.position.set(
          sp.x + Math.cos(sp.heading) * d,
          sp.y + 0.62,
          sp.z - Math.sin(sp.heading) * d
        )
        dummy.rotation.set(0, sp.heading, 0)
        // 左弯（outside>0）箭头朝左：水平镜像箭头贴图
        dummy.scale.set(outside > 0 ? -1 : 1, 1, 1)
        dummy.updateMatrix()
        boards.push(dummy.matrix.clone())
      }
    }
    if (boards.length === 0) return
    const boardGeo = new THREE.PlaneGeometry(1.7, 0.85)
    const boardMat = new THREE.MeshStandardMaterial({
      map: this.chevronTex,
      emissive: 0xffb400,
      emissiveIntensity: 0.22,
      emissiveMap: this.chevronTex,
      roughness: 0.55,
      metalness: 0.15,
      side: THREE.DoubleSide
    })
    const mesh = this.addMerged([boardGeo], boardMat, boards, 'CurveChevrons')
    if (mesh) mesh.castShadow = false
    boardGeo.dispose()
    this.disposables.push(boardMat)
  }

  // ---------- 2. A 特技飞车：高空云海 + 浮空岩岛 ----------

  private buildStuntDecor(): void {
    const b = this.bounds()
    // 云海平面
    const cloudGeo = new THREE.PlaneGeometry(3600, 3600)
    const cloudMat = new THREE.MeshStandardMaterial({ map: this.cloudTex, color: 0xffffff, roughness: 1, metalness: 0, emissive: 0x3d5a80, emissiveIntensity: 0.18 })
    const cloudSea = new THREE.Mesh(cloudGeo, cloudMat)
    cloudSea.rotation.x = -Math.PI / 2
    cloudSea.position.set(b.cx, 26, b.cz)
    this.group.add(cloudSea)
    this.disposables.push(cloudGeo, cloudMat)

    // 低多边形云团（实例化）
    const puffGeo = new THREE.SphereGeometry(1, 8, 6)
    const puffMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 1, metalness: 0, emissive: 0x9fbfe0, emissiveIntensity: 0.2 })
    let rng = 20261226
    const rnd = (): number => {
      rng = (rng * 1664525 + 1013904223) >>> 0
      return rng / 4294967296
    }
    const count = 34
    const puffs = new THREE.InstancedMesh(puffGeo, puffMat, count)
    const dummy = new THREE.Object3D()
    for (let i = 0; i < count; i++) {
      const ang = rnd() * Math.PI * 2
      const rad = 70 + rnd() * 220
      dummy.position.set(b.cx + Math.cos(ang) * rad, 30 + rnd() * 14, b.cz + Math.sin(ang) * rad)
      dummy.scale.set(16 + rnd() * 22, 3.5 + rnd() * 4, 12 + rnd() * 16)
      dummy.rotation.set(0, rnd() * Math.PI, 0)
      dummy.updateMatrix()
      puffs.setMatrixAt(i, dummy.matrix)
    }
    puffs.instanceMatrix.needsUpdate = true
    this.group.add(puffs)
    this.disposables.push(puffGeo, puffMat)

    // 悬浮岩岛（倒锥体，位于赛道下方远处）
    const rockGeo = new THREE.ConeGeometry(1, 1, 6)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x5a6b82, roughness: 0.95, metalness: 0.05 })
    const rockCount = 12
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount)
    for (let i = 0; i < rockCount; i++) {
      const ang = (i / rockCount) * Math.PI * 2 + rnd() * 0.5
      const rad = 120 + rnd() * 200
      const h = 22 + rnd() * 24
      dummy.position.set(b.cx + Math.cos(ang) * rad, 26 - h * 0.15, b.cz + Math.sin(ang) * rad)
      dummy.scale.set(14 + rnd() * 14, h, 14 + rnd() * 14)
      dummy.rotation.set(Math.PI, rnd() * Math.PI, 0) // 倒锥：尖头朝下
      dummy.updateMatrix()
      rocks.setMatrixAt(i, dummy.matrix)
    }
    rocks.instanceMatrix.needsUpdate = true
    this.group.add(rocks)
    this.disposables.push(rockGeo, rockMat)
  }

  // ---------- 3. B 障碍挑战：工业钢构 + 警示 + 顶棚桁架 ----------

  private buildObstacleDecor(): void {
    const b = this.bounds()
    const floorGeo = new THREE.PlaneGeometry(1600, 1600)
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x171a20, roughness: 0.92, metalness: 0.15 })
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(b.cx, -7, b.cz)
    floor.receiveShadow = true
    this.group.add(floor)
    this.disposables.push(floorGeo, floorMat)

    // 钢构门架：每 32m 一座，跨在赛道外侧
    const frames: THREE.Matrix4[] = []
    const base = new THREE.BoxGeometry(1, 1, 1)
    for (let s = 16; s <= this.model.totalLength - 8; s += 32) {
      const sp = this.model.sampleAt(s)
      const piece = this.model.pieces[sp.pieceIndex]
      const half = piece.halfWidth + 1.0
      const rx = Math.cos(sp.heading)
      const rz = -Math.sin(sp.heading)
      for (const side of [-1, 1]) {
        frames.push(
          this.matrixAt(sp.x + rx * side * half, sp.y + 3.6, sp.z + rz * side * half, sp.heading, 0.34, 7.2, 0.34)
        )
      }
      frames.push(this.matrixAt(sp.x, sp.y + 7.3, sp.z, sp.heading, half * 2 + 0.4, 0.32, 0.34))
    }
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x4a3b2c, metalness: 0.55, roughness: 0.5 })
    this.disposables.push(base, frameMat)
    this.addMerged([base], frameMat, frames, 'SteelFrames')

    // 警示灯柱（沿路边每 24m）
    const lampGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.5, 8)
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x2a1400, emissive: 0xff8a1f, emissiveIntensity: 2.0, roughness: 0.4 })
    const lampMatrices: THREE.Matrix4[] = []
    for (let s = 8; s <= this.model.totalLength - 6; s += 24) {
      const sp = this.model.sampleAt(s)
      const piece = this.model.pieces[sp.pieceIndex]
      if (!sp.hasSurface) continue
      const half = piece.halfWidth + 0.4
      const rx = Math.cos(sp.heading)
      const rz = -Math.sin(sp.heading)
      for (const side of [-1, 1]) {
        lampMatrices.push(this.matrixAt(sp.x + rx * side * half, sp.y + 1.0, sp.z + rz * side * half, sp.heading))
      }
    }
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, lampMatrices.length)
    lampMatrices.forEach((m, i) => lamps.setMatrixAt(i, m))
    lamps.instanceMatrix.needsUpdate = true
    this.group.add(lamps)
    this.disposables.push(lampGeo, lampMat)
  }

  // ---------- 4. C 公路竞速：城市楼群 / 盘山树林 / 沿海 ---- ----------

  private buildHighwayDecor(): void {
    let rng = 20261226
    const rnd = (): number => {
      rng = (rng * 1664525 + 1013904223) >>> 0
      return rng / 4294967296
    }

    // --- 城市楼群（实例化 + 每实例颜色） ---
    const citySamples = this.zoneSamples('city', 22)
    const boxGeo = new THREE.BoxGeometry(1, 1, 1)
    const buildingMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.12 })
    const bMats: THREE.Matrix4[] = []
    const bColors: number[] = []
    const palette = [0x33465e, 0x3d516b, 0x2c3b50, 0x4a5a70, 0x263243, 0x53657c]
    for (const sp of citySamples) {
      const piece = this.model.pieces[sp.pieceIndex]
      const rx = Math.cos(sp.heading)
      const rz = -Math.sin(sp.heading)
      for (const side of [-1, 1]) {
        const dist = piece.halfWidth + 9 + rnd() * 7
        const w = 9 + rnd() * 6
        const d = 9 + rnd() * 6
        const h = 10 + rnd() * 26
        const x = sp.x + rx * side * dist
        const z = sp.z + rz * side * dist
        bMats.push(this.matrixAt(x, sp.y + h / 2, z, sp.heading, w, h, d))
        bColors.push(palette[Math.floor(rnd() * palette.length)])
      }
    }
    if (bMats.length > 0) {
      const buildings = new THREE.InstancedMesh(boxGeo, buildingMat, bMats.length)
      const col = new THREE.Color()
      bMats.forEach((m, i) => {
        buildings.setMatrixAt(i, m)
        col.setHex(bColors[i])
        buildings.setColorAt(i, col)
      })
      buildings.instanceMatrix.needsUpdate = true
      if (buildings.instanceColor) buildings.instanceColor.needsUpdate = true
      buildings.castShadow = false
      buildings.name = 'CityBuildings'
      this.group.add(buildings)
    }
    this.disposables.push(boxGeo, buildingMat)

    // --- 盘山段：高架桥墩 + 松树 + 山峰 ---
    const pillarMats: THREE.Matrix4[] = []
    const mountSamples = this.zoneSamples('mountain', 26)
    for (const sp of mountSamples) {
      const piece = this.model.pieces[sp.pieceIndex]
      const groundY = -4
      const height = sp.y - 1.2 - groundY
      if (height > 1) {
        pillarMats.push(this.matrixAt(sp.x, groundY + height / 2, sp.z, sp.heading, 1.6, height, 1.6))
      }
      void piece
    }
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x6f7680, roughness: 0.9, metalness: 0.05 })
    this.addMerged([boxGeo], concreteMat, pillarMats, 'MountainPiers')
    this.disposables.push(concreteMat)

    // 松树（圆锥）与山体（大圆锥）
    const treeGeo = new THREE.ConeGeometry(1, 1, 7)
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x2f5a3c, roughness: 0.95, metalness: 0 })
    const treeMats: THREE.Matrix4[] = []
    const hillMats: THREE.Matrix4[] = []
    for (const sp of mountSamples) {
      const piece = this.model.pieces[sp.pieceIndex]
      const rx = Math.cos(sp.heading)
      const rz = -Math.sin(sp.heading)
      for (const side of [-1, 1]) {
        const near = piece.halfWidth + 6 + rnd() * 5
        const th = 4 + rnd() * 3.5
        treeMats.push(this.matrixAt(sp.x + rx * side * near, sp.y - 2 + th / 2, sp.z + rz * side * near, 0, 1.5 + rnd(), th, 1.5 + rnd()))
        if (rnd() > 0.35) {
          const far = piece.halfWidth + 26 + rnd() * 34
          const hh = 16 + rnd() * 22
          hillMats.push(this.matrixAt(sp.x + rx * side * far, -6 + hh / 2, sp.z + rz * side * far, rnd() * 3, 16 + rnd() * 14, hh, 16 + rnd() * 14))
        }
      }
    }
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x44595c, roughness: 1, metalness: 0 })
    this.addMerged([treeGeo], treeMat, treeMats, 'MountainTrees')
    this.addMerged([treeGeo], hillMat, hillMats, 'Mountains')
    this.disposables.push(treeGeo, treeMat, hillMat)

    // --- 沿海段：海面 + 远岛 ---
    const seaSamples = this.zoneSamples('sea', 60)
    if (seaSamples.length > 0) {
      let sx = 0
      let sz = 0
      for (const sp of seaSamples) {
        sx += sp.x
        sz += sp.z
      }
      sx /= seaSamples.length
      sz /= seaSamples.length
      const seaGeo = new THREE.PlaneGeometry(3200, 3200)
      const seaMat = new THREE.MeshStandardMaterial({ map: this.waterTex, color: 0xffffff, roughness: 0.28, metalness: 0.32 })
      const sea = new THREE.Mesh(seaGeo, seaMat)
      sea.rotation.x = -Math.PI / 2
      sea.position.set(sx, -6, sz)
      this.group.add(sea)
      this.disposables.push(seaGeo, seaMat)
      const islandGeo = new THREE.ConeGeometry(1, 1, 7)
      const islandMat = new THREE.MeshStandardMaterial({ color: 0x2f4c63, roughness: 1, metalness: 0 })
      const islandMats: THREE.Matrix4[] = []
      for (let i = 0; i < 10; i++) {
        const ang = rnd() * Math.PI * 2
        const rad = 240 + rnd() * 600
        const h = 26 + rnd() * 48
        islandMats.push(this.matrixAt(sx + Math.cos(ang) * rad, -6 + h / 2 - 1, sz + Math.sin(ang) * rad, rnd() * 3, 90 + rnd() * 110, h, 90 + rnd() * 110))
      }
      this.addMerged([islandGeo], islandMat, islandMats, 'SeaIslands')
      this.disposables.push(islandGeo, islandMat)
    }

    // 路灯：城市段 + 沿海段
    this.buildStreetLights(10, 590, 42)
    this.buildStreetLights(1220, this.model.totalLength - 10, 42)
  }

  // ---------- 5. D 物理挑战：峡谷谷底 + 岩柱 ----------

  private buildPhysicsDecor(): void {
    const b = this.bounds()
    const floorGeo = new THREE.PlaneGeometry(1800, 1800)
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x8f6244, roughness: 1, metalness: 0 })
    const floor = new THREE.Mesh(floorGeo, floorMat)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(b.cx, -10, b.cz)
    floor.receiveShadow = true
    this.group.add(floor)
    this.disposables.push(floorGeo, floorMat)

    let rng = 20261226
    const rnd = (): number => {
      rng = (rng * 1664525 + 1013904223) >>> 0
      return rng / 4294967296
    }
    const rockGeo = new THREE.CylinderGeometry(0.72, 1, 1, 7)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xb07a55, roughness: 0.96, metalness: 0 })
    const rockMatrices: THREE.Matrix4[] = []
    const step = this.zoneSamples('canyon', 26)
    for (const sp of step) {
      const piece = this.model.pieces[sp.pieceIndex]
      const rx = Math.cos(sp.heading)
      const rz = -Math.sin(sp.heading)
      for (const side of [-1, 1]) {
        const dist = piece.halfWidth + 10 + rnd() * 20
        const h = 10 + rnd() * 22
        rockMatrices.push(this.matrixAt(sp.x + rx * side * dist, -10 + h / 2, sp.z + rz * side * dist, rnd() * 3, 5 + rnd() * 6, h, 5 + rnd() * 6))
      }
    }
    this.addMerged([rockGeo], rockMat, rockMatrices, 'CanyonRocks')
    this.disposables.push(rockGeo, rockMat)
  }
}
