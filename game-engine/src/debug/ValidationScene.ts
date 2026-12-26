// 阶段 1 验证场景：一个测试立方体 + 贴图地面 + 基础灯光阴影
// 目的：验证 Three.js 渲染管线、贴图上传、阴影、缩放适配是否正常。
// 注意：本场景只是技术验证内容，不是游戏最终画面，阶段 2 会被赛车场景替换。
import * as THREE from 'three'
import inlineTextureUrl from '../assets/test-texture.png?inline'

export interface SceneController {
  update(delta: number, elapsed: number): void
  dispose(): void
}

export function createValidationScene(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer
): SceneController {
  const root = new THREE.Group()
  root.name = 'ValidationScene'
  scene.add(root)

  const disposables: Array<{ dispose(): void }> = []

  // ---------- 背景与雾 ----------
  scene.background = new THREE.Color(0x070c16)
  scene.fog = new THREE.Fog(0x070c16, 26, 92)

  // ---------- 地面（内联贴图，验证本地贴图上传不依赖网络/文件请求） ----------
  const textureLoader = new THREE.TextureLoader()
  const groundTex = textureLoader.load(inlineTextureUrl)
  groundTex.colorSpace = THREE.SRGBColorSpace
  groundTex.wrapS = THREE.RepeatWrapping
  groundTex.wrapT = THREE.RepeatWrapping
  groundTex.repeat.set(18, 18)
  groundTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())

  const groundGeo = new THREE.PlaneGeometry(140, 140)
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    color: 0x9dc0ff,
    roughness: 0.72,
    metalness: 0.18
  })
  const ground = new THREE.Mesh(groundGeo, groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  root.add(ground)

  // ---------- 旋转测试立方体 ----------
  const cubeGeo = new THREE.BoxGeometry(2.2, 2.2, 2.2)
  const cubeMat = new THREE.MeshStandardMaterial({
    color: 0xff6a1f,
    metalness: 0.72,
    roughness: 0.22
  })
  const cube = new THREE.Mesh(cubeGeo, cubeMat)
  cube.position.set(0, 1.8, 0)
  cube.castShadow = true
  root.add(cube)

  // ---------- 地面装饰环（验证场景中多物体、多材质渲染与阴影） ----------
  const ringGeo = new THREE.TorusGeometry(4.4, 0.06, 8, 96)
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x6fd3ff,
    emissive: 0x1b5f8a,
    metalness: 0.5,
    roughness: 0.35
  })
  const ring = new THREE.Mesh(ringGeo, ringMat)
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.08
  root.add(ring)

  // ---------- 灯光 ----------
  const hemiLight = new THREE.HemisphereLight(0x9cc7ff, 0x1a2334, 0.85)
  root.add(hemiLight)

  const dirLight = new THREE.DirectionalLight(0xffffff, 2.4)
  dirLight.position.set(6, 12, 7)
  dirLight.castShadow = true
  dirLight.shadow.mapSize.set(1024, 1024)
  dirLight.shadow.camera.near = 1
  dirLight.shadow.camera.far = 40
  dirLight.shadow.camera.left = -12
  dirLight.shadow.camera.right = 12
  dirLight.shadow.camera.top = 12
  dirLight.shadow.camera.bottom = -12
  dirLight.shadow.bias = -0.0005
  root.add(dirLight)
  dirLight.target.position.set(0, 0, 0)
  root.add(dirLight.target)

  const rimLight = new THREE.DirectionalLight(0x4f8cff, 0.9)
  rimLight.position.set(-8, 5, -6)
  root.add(rimLight)

  disposables.push(
    groundTex, groundGeo, groundMat, cubeGeo, cubeMat, ringGeo, ringMat,
    dirLight.shadow.map || { dispose: () => undefined }
  )

  return {
    update(_delta: number, elapsed: number): void {
      // 测试物体持续旋转并上下浮动，便于肉眼确认渲染循环在运行
      cube.rotation.x = elapsed * 0.6
      cube.rotation.y = elapsed * 0.9
      cube.position.y = 1.8 + Math.sin(elapsed * 1.6) * 0.18
      ring.rotation.z = elapsed * 0.25
    },
    dispose(): void {
      for (const item of disposables) {
        item.dispose()
      }
      scene.remove(root)
    }
  }
}
