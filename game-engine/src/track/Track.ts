// 基础赛道：高架海景直道（阶段 2 原型）
// - 路面物理上为平面（y = 0），但提供 supportHeightAt(x, z) 接口，便于后续阶段接入起伏/跳台
// - 两侧护栏为碰撞边界；赛道尽头（z < deckEndZ）无路面也无护栏 → 冲出后坠落，触发跌落检测
// - 所有外观均由程序化几何 + Canvas 贴图生成，不加载任何外部模型/图片
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {
  createBannerTexture,
  createCheckerTexture,
  createGuardrailTexture,
  createRoadTexture
} from '../core/ProceduralTextures'

export const TRACK = {
  /** 路面半宽（14m 宽，4 车道） */
  roadHalfWidth: 7.0,
  /** 单侧路肩宽 */
  shoulderWidth: 1.6,
  /** 桥面半宽（路面 + 路肩） */
  deckHalfWidth: 8.6,
  /** 桥面起点（出生点后方） */
  deckStartZ: 40,
  /** 桥面终点：z 小于该值后没有路面 → 悬空坠落 */
  deckEndZ: -900,
  /** 护栏起点 / 终点 */
  guardStartZ: 30,
  guardEndZ: -880,
  /** 护栏内侧碰撞面 X 坐标 */
  guardInnerX: 7.5,
  /** 检查点位置（从起点向终点依次经过） */
  checkpoints: [-200, -400, -600, -780] as number[],
  startLineZ: 10,
  finishLineZ: -860,
  /** 路肩外沿到海面的高度差（用于视觉参考） */
  seaY: -32
} as const

const DECK_LENGTH = TRACK.deckStartZ - TRACK.deckEndZ
const DECK_CENTER_Z = (TRACK.deckStartZ + TRACK.deckEndZ) / 2
const ROAD_TILE_METERS = 23.5

export interface BarrierHit {
  /** 碰撞发生在左侧还是右侧 */
  side: 'left' | 'right'
  /** 钳制后的合法 X */
  clampedX: number
}

export class Track {
  readonly group = new THREE.Group()
  private readonly disposables: Array<{ dispose(): void }> = []
  private readonly checkpointMaterials: THREE.MeshStandardMaterial[] = []

  constructor(maxAnisotropy: number) {
    this.group.name = 'Track'
    this.buildRoad(maxAnisotropy)
    this.buildGirders()
    this.buildGuardrails()
    this.buildStreetLights()
    this.buildSeaAndIslands()
    this.buildStartGantry()
    this.buildFinishGantry()
    this.buildCheckpoints()
  }

  /** 该点是否有可行路面：返回路面高度（y），悬空返回 null */
  supportHeightAt(x: number, z: number): number | null {
    if (Math.abs(x) > TRACK.deckHalfWidth) return null
    if (z > TRACK.deckStartZ || z < TRACK.deckEndZ) return null
    return 0
  }

  /**
   * 护栏碰撞检测：在护栏区段内且车辆横向越界时返回钳制结果。
   * 车体按半宽参与计算，避免车身一半嵌入护栏。
   */
  resolveBarrier(x: number, z: number, carHalfWidth: number): BarrierHit | null {
    if (z > TRACK.guardStartZ || z < TRACK.guardEndZ) return null
    const limit = TRACK.guardInnerX - carHalfWidth
    if (x > limit) {
      return { side: 'right', clampedX: limit }
    }
    if (x < -limit) {
      return { side: 'left', clampedX: -limit }
    }
    return null
  }

  /** 下一个检查点的 z 坐标；全部通过后返回 null */
  nextCheckpointZ(passedCount: number): number | null {
    if (passedCount < 0 || passedCount >= TRACK.checkpoints.length) return null
    return TRACK.checkpoints[passedCount]
  }

  // 检查点拱门两种状态：待通过（冷色微光）/ 已通过（暗绿微光）。
  // 自发光强度控制在 1 以下——阶段 2 真机反馈「已通过」拱门荧光绿过亮刺眼，近距离像发光柱。
  private static readonly CP_IDLE = { color: 0x0a2a3a, emissive: 0x2cc8ff, intensity: 0.85 }
  private static readonly CP_PASSED = { color: 0x123524, emissive: 0x2fd17a, intensity: 0.38 }

  /** 将已通过的检查点拱门变为暗绿色 */
  markCheckpointPassed(index: number): void {
    const mat = this.checkpointMaterials[index]
    if (!mat) return
    mat.color.setHex(Track.CP_PASSED.color)
    mat.emissive.setHex(Track.CP_PASSED.emissive)
    mat.emissiveIntensity = Track.CP_PASSED.intensity
  }

  /** 重新开始关卡时把所有检查点拱门恢复为待通过状态 */
  resetCheckpoints(): void {
    for (const mat of this.checkpointMaterials) {
      mat.color.setHex(Track.CP_IDLE.color)
      mat.emissive.setHex(Track.CP_IDLE.emissive)
      mat.emissiveIntensity = Track.CP_IDLE.intensity
    }
  }

  dispose(): void {
    for (const d of this.disposables) d.dispose()
    this.disposables.length = 0
    this.group.removeFromParent()
    this.group.clear()
  }

  // ---------------- 构建：路面与桥体 ----------------

  private buildRoad(maxAnisotropy: number): void {
    const roadTex = createRoadTexture(maxAnisotropy)
    roadTex.repeat.set(1, DECK_LENGTH / ROAD_TILE_METERS)
    const roadGeo = new THREE.PlaneGeometry(TRACK.deckHalfWidth * 2, DECK_LENGTH)
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.88,
      metalness: 0.06,
      color: 0xffffff
    })
    const road = new THREE.Mesh(roadGeo, roadMat)
    road.rotation.x = -Math.PI / 2
    road.position.set(0, 0, DECK_CENTER_Z)
    road.receiveShadow = true
    road.name = 'RoadSurface'
    this.group.add(road)
    this.disposables.push(roadTex, roadGeo, roadMat)
  }

  private buildGirders(): void {
    const geo = new THREE.BoxGeometry(0.32, 1.6, DECK_LENGTH)
    const mat = new THREE.MeshStandardMaterial({ color: 0x3b434d, roughness: 0.82, metalness: 0.15 })
    for (const side of [-1, 1]) {
      const girder = new THREE.Mesh(geo, mat)
      girder.position.set(side * (TRACK.deckHalfWidth + 0.12), -0.8, DECK_CENTER_Z)
      this.group.add(girder)
    }
    this.disposables.push(geo, mat)
  }

  // ---------------- 构建：护栏 ----------------

  private buildGuardrails(): void {
    const length = TRACK.guardStartZ - TRACK.guardEndZ
    const centerZ = (TRACK.guardStartZ + TRACK.guardEndZ) / 2

    const beamGeo = new THREE.BoxGeometry(0.1, 0.5, length)
    const beamTex = createGuardrailTexture()
    const beamMat = new THREE.MeshStandardMaterial({
      map: beamTex,
      metalness: 0.82,
      roughness: 0.34,
      color: 0xffffff
    })
    for (const side of [-1, 1]) {
      const beam = new THREE.Mesh(beamGeo, beamMat)
      beam.position.set(side * (TRACK.guardInnerX + 0.06), 0.68, centerZ)
      this.group.add(beam)
    }
    this.disposables.push(beamGeo, beamTex, beamMat)

    // 立柱：每 4m 一根，两侧合并为一个 InstancedMesh（1 次 draw call）
    const spacing = 4
    const perSide = Math.floor(length / spacing) + 1
    const postGeo = new THREE.BoxGeometry(0.12, 0.8, 0.14)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6d7782, metalness: 0.7, roughness: 0.45 })
    const posts = new THREE.InstancedMesh(postGeo, postMat, perSide * 2)
    const dummy = new THREE.Object3D()
    let idx = 0
    for (const side of [-1, 1]) {
      for (let i = 0; i < perSide; i++) {
        dummy.position.set(side * (TRACK.guardInnerX + 0.2), 0.4, TRACK.guardStartZ - i * spacing)
        dummy.updateMatrix()
        posts.setMatrixAt(idx++, dummy.matrix)
      }
    }
    posts.instanceMatrix.needsUpdate = true
    posts.name = 'GuardPosts'
    this.group.add(posts)
    this.disposables.push(postGeo, postMat)
  }

  // ---------------- 构建：路灯 ----------------

  private buildStreetLights(): void {
    const spacing = 45
    const zList: number[] = []
    for (let z = 0; z >= -855; z -= spacing) zList.push(z)
    const count = zList.length * 2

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

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, count)
    const arms = new THREE.InstancedMesh(armGeo, poleMat, count)
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, count)
    const dummy = new THREE.Object3D()
    let idx = 0
    for (const side of [-1, 1]) {
      for (const z of zList) {
        const poleX = side * (TRACK.deckHalfWidth - 0.45)
        dummy.position.set(poleX, 4.1, z)
        dummy.rotation.set(0, 0, 0)
        dummy.updateMatrix()
        poles.setMatrixAt(idx, dummy.matrix)

        dummy.position.set(poleX - side * 0.95, 8.16, z)
        dummy.updateMatrix()
        arms.setMatrixAt(idx, dummy.matrix)

        dummy.position.set(poleX - side * 1.9, 8.08, z)
        dummy.updateMatrix()
        lamps.setMatrixAt(idx, dummy.matrix)
        idx++
      }
    }
    poles.instanceMatrix.needsUpdate = true
    arms.instanceMatrix.needsUpdate = true
    lamps.instanceMatrix.needsUpdate = true
    this.group.add(poles, arms, lamps)
    this.disposables.push(poleGeo, armGeo, lampGeo, poleMat, lampMat)
  }

  // ---------------- 构建：海面与远山 ----------------

  private buildSeaAndIslands(): void {
    const seaGeo = new THREE.PlaneGeometry(5200, 5200)
    const seaMat = new THREE.MeshStandardMaterial({
      color: 0x123654,
      roughness: 0.24,
      metalness: 0.6
    })
    const sea = new THREE.Mesh(seaGeo, seaMat)
    sea.rotation.x = -Math.PI / 2
    sea.position.set(0, TRACK.seaY, -420)
    this.group.add(sea)
    this.disposables.push(seaGeo, seaMat)

    // 远海低矮岛屿剪影：数量多、体量小、距离远，在雾中自然淡化成灰蓝色远景（1 次 draw call）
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
      dummy.position.set(x, TRACK.seaY + h / 2 - 1, z)
      dummy.scale.set(r, h, r)
      dummy.rotation.set(0, i * 0.7, 0)
      dummy.updateMatrix()
      islands.setMatrixAt(i, dummy.matrix)
    })
    islands.instanceMatrix.needsUpdate = true
    this.group.add(islands)
    this.disposables.push(islandGeo, islandMat)
  }

  // ---------------- 构建：起点 / 终点龙门 ----------------

  private buildGantry(
    z: number,
    banner: THREE.Texture,
    pillarColor: number
  ): void {
    const mat = new THREE.MeshStandardMaterial({ color: pillarColor, metalness: 0.6, roughness: 0.4 })

    // 龙门由 3 个盒子组成，合并为一个几何体（1 次 draw call）
    const p1 = new THREE.BoxGeometry(0.5, 7.4, 0.5).translate(-8.1, 3.7, 0)
    const p2 = new THREE.BoxGeometry(0.5, 7.4, 0.5).translate(8.1, 3.7, 0)
    const top = new THREE.BoxGeometry(16.7, 0.9, 0.5).translate(0, 7.3, 0)
    const frameGeo = mergeGeometries([p1, p2, top])
    p1.dispose()
    p2.dispose()
    top.dispose()
    if (!frameGeo) return
    const frame = new THREE.Mesh(frameGeo, mat)
    frame.position.set(0, 0, z)
    this.group.add(frame)

    const bannerGeo = new THREE.PlaneGeometry(15, 1.9)
    const bannerMat = new THREE.MeshBasicMaterial({ map: banner, toneMapped: false })
    const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat)
    bannerMesh.position.set(0, 5.9, z + 0.3)
    this.group.add(bannerMesh)
    // 背面也放一张，从赛道另一侧回看时不至于空白
    const bannerBack = new THREE.Mesh(bannerGeo, bannerMat)
    bannerBack.position.set(0, 5.9, z - 0.3)
    bannerBack.rotation.y = Math.PI
    this.group.add(bannerBack)

    this.disposables.push(frameGeo, mat, bannerGeo, bannerMat)
  }

  private buildStartGantry(): void {
    const tex = createBannerTexture(
      'EXTREME RUSH',
      '极速狂飙：极限赛道 · START',
      '#0c1524',
      '#ff7a2f'
    )
    this.buildGantry(TRACK.startLineZ, tex, 0x1e2836)
    this.disposables.push(tex)

    // 起点格子线
    const checker = createCheckerTexture()
    checker.wrapS = THREE.RepeatWrapping
    checker.repeat.set(12, 1)
    const lineGeo = new THREE.PlaneGeometry(TRACK.deckHalfWidth * 2, 2.2)
    const lineMat = new THREE.MeshStandardMaterial({
      map: checker,
      roughness: 0.7,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
    const line = new THREE.Mesh(lineGeo, lineMat)
    line.rotation.x = -Math.PI / 2
    line.position.set(0, 0.01, TRACK.startLineZ)
    line.receiveShadow = true
    this.group.add(line)
    this.disposables.push(checker, lineGeo, lineMat)
  }

  private buildFinishGantry(): void {
    const tex = createBannerTexture(
      'FINISH',
      '终点 · 全速冲线',
      '#0b1c2e',
      '#3ddcff'
    )
    this.buildGantry(TRACK.finishLineZ, tex, 0x162a3d)
    this.disposables.push(tex)

    const checker = createCheckerTexture()
    checker.wrapS = THREE.RepeatWrapping
    checker.repeat.set(12, 1)
    const lineGeo = new THREE.PlaneGeometry(TRACK.deckHalfWidth * 2, 2.6)
    const lineMat = new THREE.MeshStandardMaterial({
      map: checker,
      roughness: 0.7,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    })
    const line = new THREE.Mesh(lineGeo, lineMat)
    line.rotation.x = -Math.PI / 2
    line.position.set(0, 0.01, TRACK.finishLineZ)
    line.receiveShadow = true
    this.group.add(line)
    this.disposables.push(checker, lineGeo, lineMat)
  }

  // ---------------- 构建：检查点拱门 ----------------

  private buildCheckpoints(): void {
    TRACK.checkpoints.forEach((z) => {
      const left = new THREE.BoxGeometry(0.34, 5.4, 0.34).translate(-7.2, 2.7, 0)
      const right = new THREE.BoxGeometry(0.34, 5.4, 0.34).translate(7.2, 2.7, 0)
      const top = new THREE.BoxGeometry(14.75, 0.4, 0.4).translate(0, 5.5, 0)
      const geo = mergeGeometries([left, right, top])
      left.dispose()
      right.dispose()
      top.dispose()
      if (!geo) return
      const mat = new THREE.MeshStandardMaterial({
        color: Track.CP_IDLE.color,
        emissive: Track.CP_IDLE.emissive,
        emissiveIntensity: Track.CP_IDLE.intensity,
        roughness: 0.4,
        metalness: 0.3
      })
      const arch = new THREE.Mesh(geo, mat)
      arch.position.set(0, 0, z)
      this.group.add(arch)
      this.checkpointMaterials.push(mat)
      this.disposables.push(geo, mat)
    })
  }
}
