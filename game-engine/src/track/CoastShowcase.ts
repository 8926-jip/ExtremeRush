// 海景直道专项视觉层。道路与判定沿用 TrackModel，贴图来源见 ASSET_LICENSES。
import { coastMap, COAST_LIGHT } from './CoastMaps'
import { dressCoast } from './CoastLandscape'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { TrackModel } from './TrackModel'

// ============================================================================
// 通用工具
// ============================================================================

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453
  return s - Math.floor(s)
}
function vnoise(x: number, z: number): number {
  const xi = Math.floor(x)
  const zi = Math.floor(z)
  const xf = x - xi
  const zf = z - zi
  const u = xf * xf * (3 - 2 * xf)
  const v = zf * zf * (3 - 2 * zf)
  const a = hash2(xi, zi)
  const b = hash2(xi + 1, zi)
  const c = hash2(xi, zi + 1)
  const d = hash2(xi + 1, zi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
function fbm(x: number, z: number, oct = 3): number {
  let amp = 0.5
  let sum = 0
  let norm = 0
  for (let i = 0; i < oct; i++) {
    sum += vnoise(x, z) * amp
    norm += amp
    x *= 2.03
    z *= 2.03
    amp *= 0.5
  }
  return sum / norm
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  return ctx ? { canvas, ctx } : null
}

function canvasTex(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

// ============================================================================
// 程序化贴图
// ============================================================================

/** 红白震动带贴图 */
function createRumbleTexture(): THREE.CanvasTexture {
  const c = makeCanvas(64, 64)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  ctx.fillStyle = '#cfd1cc'
  ctx.fillRect(0, 0, 64, 64)
  ctx.fillStyle = '#c1222c'
  ctx.fillRect(0, 0, 64, 32)
  ctx.fillStyle = '#413f42'
  ctx.fillRect(0, 0, 3, 64)
  ctx.fillRect(61, 0, 3, 64)
  const tex = canvasTex(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  return tex
}

/** 柔边光晕贴图（路灯 / 太阳 / 灯塔） */
function createGlowTexture(inner = 'rgba(255,255,255,1)', mid = 'rgba(255,214,160,0.55)'): THREE.CanvasTexture {
  const c = makeCanvas(128, 128)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, inner)
  g.addColorStop(0.3, mid)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return canvasTex(canvas)
}

/** 龙门指路牌贴图（绿底白字 + 箭头） */
function createHighwaySignTexture(lines: string[], footer: string, arrow: 'up' | 'upleft' | 'upright' = 'up'): THREE.CanvasTexture {
  const W = 512
  const H = 224
  const c = makeCanvas(W, H)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  // 绿色反光底 + 边框
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#0f6b45')
  bg.addColorStop(1, '#0a4f33')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#eef6f1'
  ctx.lineWidth = 7
  ctx.strokeRect(7, 7, W - 14, H - 14)
  ctx.fillStyle = '#f4faf6'
  ctx.textBaseline = 'middle'
  ctx.font = '900 62px "Microsoft YaHei", "PingFang SC", sans-serif'
  const startX = 34
  lines.forEach((line, i) => {
    ctx.fillStyle = i === 0 ? '#ffffff' : '#d7ece1'
    ctx.font = i === 0 ? '900 64px "Microsoft YaHei", "PingFang SC", sans-serif' : '700 36px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillText(line, startX, i === 0 ? H * 0.36 : H * 0.62)
  })
  ctx.font = '700 30px "Helvetica Neue", Arial, sans-serif'
  ctx.fillStyle = '#b9dfca'
  ctx.fillText(footer, startX, H * 0.84)
  // 箭头（右 / 上）
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 16
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (arrow === 'up') {
    ctx.moveTo(W - 76, H - 44)
    ctx.lineTo(W - 76, 58)
    ctx.moveTo(W - 112, 96)
    ctx.lineTo(W - 76, 54)
    ctx.lineTo(W - 40, 96)
  } else {
    const dir = arrow === 'upleft' ? -1 : 1
    ctx.moveTo(W - 76 - dir * 30, H - 52)
    ctx.lineTo(W - 76, 96)
    ctx.lineTo(W - 76 + dir * 44, 50)
    ctx.moveTo(W - 76 + dir * 6, 52)
    ctx.lineTo(W - 76 + dir * 46, 48)
    ctx.lineTo(W - 76 + dir * 40, 92)
  }
  ctx.stroke()
  const tex = canvasTex(canvas)
  tex.anisotropy = 4
  return tex
}

/** 原创广告牌贴图 */
function createBillboardTexture(kind: 0 | 1 | 2): THREE.CanvasTexture {
  const W = 768
  const H = 320
  const c = makeCanvas(W, H)
  if (!c) return new THREE.CanvasTexture(document.createElement('canvas'))
  const { canvas, ctx } = c
  if (kind === 0) {
    // ER 极速机油
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#0b1220')
    g.addColorStop(0.55, '#141d2e')
    g.addColorStop(1, '#2a1408')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = '#ff6a2a'
    ctx.beginPath()
    ctx.moveTo(0, H)
    ctx.lineTo(W * 0.42, 0)
    ctx.lineTo(W * 0.6, 0)
    ctx.lineTo(W * 0.18, H)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#ffb347'
    ctx.beginPath()
    ctx.moveTo(W * 0.5, H)
    ctx.lineTo(W * 0.92, 0)
    ctx.lineTo(W * 0.98, 0)
    ctx.lineTo(W * 0.56, H)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = 'italic 900 92px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('ER 极速机油', W - 36, 132)
    ctx.font = 'italic 800 44px "Helvetica Neue", Arial, sans-serif'
    ctx.fillStyle = '#ffb347'
    ctx.fillText('EXTREME OIL · 0W-20', W - 36, 196)
    ctx.font = '700 30px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillStyle = '#d7e2f2'
    ctx.fillText('为每一脚油门而生', W - 36, 250)
  } else if (kind === 1) {
    // 海岸赛车节
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#062033')
    g.addColorStop(0.6, '#0e3a5a')
    g.addColorStop(1, '#0b6a80')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(58,215,255,0.22)'
    ctx.beginPath()
    ctx.arc(W * 0.82, H * 0.25, 150, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#3ad7ff'
    ctx.fillRect(44, 42, 10, 120)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'italic 900 86px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillText('海岸赛车节', 70, 128)
    ctx.font = 'italic 800 48px "Helvetica Neue", Arial, sans-serif'
    ctx.fillStyle = '#7fe6ff'
    ctx.fillText('COAST RACE FEST 2027', 72, 198)
    ctx.font = '700 28px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillStyle = '#cfe6f5'
    ctx.fillText('极速狂飙 · 海岸大道站', 72, 258)
  } else {
    // VOLT-X 能量
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#170a26')
    g.addColorStop(0.55, '#2b0e3a')
    g.addColorStop(1, '#0a1630')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = '#ffd166'
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.moveTo(W * 0.14, 30)
    ctx.lineTo(W * 0.06, 170)
    ctx.lineTo(W * 0.12, 170)
    ctx.lineTo(W * 0.08, 292)
    ctx.lineTo(W * 0.2, 140)
    ctx.lineTo(W * 0.13, 140)
    ctx.lineTo(W * 0.19, 30)
    ctx.closePath()
    ctx.stroke()
    ctx.fillStyle = '#ffd166'
    ctx.font = 'italic 900 104px "Helvetica Neue", Arial, sans-serif'
    ctx.fillText('VOLT-X', 190, 142)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'italic 800 52px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillText('能量饮料', 194, 210)
    ctx.font = '700 28px "Microsoft YaHei", "PingFang SC", sans-serif'
    ctx.fillStyle = '#b9a8d8'
    ctx.fillText('一秒回满 · 冲刺每一段直道', 194, 262)
  }
  const tex = canvasTex(canvas)
  tex.anisotropy = 4
  return tex
}

/** 合并几何前统一为非索引并释放源 */
function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  const normalized = parts.map((g) => (g.index ? g.toNonIndexed() : g))
  const merged = mergeGeometries(normalized)
  parts.forEach((g) => g.dispose())
  normalized.forEach((g) => {
    if (!parts.includes(g)) g.dispose()
  })
  return merged
}

/** 帆船：船体 + 桅杆 + 双帆（顶点色） */
function buildSailboatGeometry(): THREE.BufferGeometry {
  const paint = (g: THREE.BufferGeometry, r: number, gr: number, b: number): THREE.BufferGeometry => {
    if (g.getAttribute('uv')) g.deleteAttribute('uv')
    const n = g.attributes.position.count
    const arr = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      arr[i * 3] = r
      arr[i * 3 + 1] = gr
      arr[i * 3 + 2] = b
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    return g
  }
  const parts: THREE.BufferGeometry[] = []
  const hull = new THREE.SphereGeometry(1, 10, 6)
  hull.scale(1.4, 0.42, 4.2)
  hull.translate(0, 0.2, 0)
  parts.push(paint(hull, 0.92, 0.93, 0.95))
  const cabin = new THREE.BoxGeometry(0.9, 0.4, 1.6)
  cabin.translate(0, 0.66, 0.3)
  parts.push(paint(cabin, 0.8, 0.82, 0.86))
  const mast = new THREE.CylinderGeometry(0.05, 0.07, 7.4, 6)
  mast.translate(0, 3.9, -0.3)
  parts.push(paint(mast, 0.55, 0.52, 0.48))
  const sail = (pts: number[][]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry()
    const arr: number[] = []
    for (const p of pts) arr.push(p[0], p[1], p[2])
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3))
    g.computeVertexNormals()
    return g
  }
  parts.push(paint(sail([[0, 1.0, -0.15], [0, 7.5, -0.3], [0, 1.3, 2.3]]), 0.96, 0.94, 0.9))
  parts.push(paint(sail([[0, 1.2, -0.7], [0, 6.6, -0.55], [0, 1.2, -2.2]]), 0.93, 0.9, 0.86))
  return mergeParts(parts) ?? new THREE.BufferGeometry()
}

// ============================================================================
// 海岸场景构建
// ============================================================================

export interface CoastShowcaseHandle {
  update(time: number, camera?: THREE.Camera): void
  applyAtmosphere(scene: THREE.Scene): void
  /**
   * 用本场景的真实天空 + 太阳烘焙环境反射（PMREM）。
   * 天空照片辐射度已压缩，单独恢复日轮高光。
   */
  createEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget
  dispose(): void
}

export function buildCoastShowcase(group: THREE.Group, model: TrackModel, maxAnisotropy = 4): CoastShowcaseHandle {
  const disposables: Array<{ dispose(): void }> = []
  const totalS = model.totalLength
  const zAt = (s: number): number => -s
  const zStart = zAt(-60) // 起点后方延伸
  const zEnd = zAt(totalS + 90)
  const zMid = (zStart + zEnd) / 2
  const fogColor = new THREE.Color(0xa1c6e4)

  // ---------------- 天空穹顶 ----------------
  const skyTex = coastMap('sky')
  // The panorama covers a hemisphere. Place the photographed sun on the light vector.
  const sunDir = COAST_LIGHT.clone().normalize()
  const phi = Math.atan2(sunDir.z, -sunDir.x) + 2 * Math.PI * (1 - 0.59497)
  const skyGeo = new THREE.SphereGeometry(1100, 72, 32, phi, 2 * Math.PI, 0, Math.PI * 0.54)
  const skyUv = skyGeo.attributes.uv
  const elevation = Math.asin(sunDir.y) * 2 / Math.PI
  const solarV = 47.9 / 90
  for (let i = 0; i < skyUv.count; i++) {
    const v = 1 - (1 - skyUv.getY(i)) * 1.08
    skyUv.setY(i, v <= elevation ? v * solarV / elevation : solarV + (v - elevation) * (1 - solarV) / (1 - elevation))
  }
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
  const sky = new THREE.Mesh(skyGeo, skyMat)
  sky.name = 'Coast / cloud panorama'
  // Render last among opaque objects to skip sky fragments hidden by ground.
  sky.renderOrder = 10
  sky.frustumCulled = false
  group.add(sky)
  disposables.push(skyTex, skyGeo, skyMat)
  const glowTex = createGlowTexture('rgba(255,250,235,1)', 'rgba(255,200,130,0.55)')
  disposables.push(glowTex)

  // ---------------- 海面（自定义着色器：深浅渐变 / 波光 / 岸线浪花 / 远处雾化） ----------------
  const seaUniforms = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uSunDir: { value: sunDir.clone() },
    uFog: { value: fogColor },
    uShoreX: { value: -22.0 }
  }
  const seaMat = new THREE.ShaderMaterial({
    uniforms: seaUniforms,
    transparent: false,
    fog: false,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uTime;
      uniform vec3 uCam;
      uniform vec3 uSunDir;
      uniform vec3 uFog;
      uniform float uShoreX;
      varying vec3 vWorld;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){
        vec2 i = floor(p); vec2 f = fract(p);
        vec2 u = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1.0,0.0)), u.x), mix(hash(i+vec2(0.0,1.0)), hash(i+vec2(1.0,1.0)), u.x), u.y);
      }
      float waveH(vec2 p, float t){
        return sin(p.x * 0.32 + t * 1.25) * 0.5
             + sin(p.y * 0.24 - t * 1.05 + p.x * 0.1) * 0.42
             + sin((p.x + p.y) * 0.62 + t * 2.1) * 0.24
             + noise(p * 0.55 + vec2(t * 0.35, -t * 0.22)) * 0.55;
      }
      void main() {
        vec2 p = vWorld.xz;
        float wob = sin(p.y*.11 + uTime*.68)*1.4 + sin(p.y*.42 - uTime*.44)*.67;
        float coast = max(exp(-pow(abs(p.y+284.)/66.,2.)),max(exp(-pow(abs(p.y+447.)/94.,2.)),exp(-pow(abs(p.y+757.)/89.,2.))));
        float depth = max(0., uShoreX + 10. * smoothstep(.25,.78,coast) - p.x + wob);
        float dist = length(uCam - vWorld);
        vec3 viewDir = normalize(uCam - vWorld);
        vec3 col = mix(vec3(.015,.53,.44),vec3(.007,.28,.42),smoothstep(0.,32.,depth));
        col = mix(col, vec3(.008,.09,.24), smoothstep(27.,170.,depth));
        float e = .33;
        float h = waveH(p, uTime);
        float dx = waveH(p + vec2(e,0.), uTime);
        float dz = waveH(p + vec2(0.,e), uTime);
        vec2 r = p * vec2(2.5, 4.3) + vec2(uTime*1.2, uTime*.6);
        float micro = (noise(r)-.5) * (1. - smoothstep(35.,150.,dist));
        vec3 n = normalize(vec3((h-dx)*2.7 + micro*.28, 1., (h-dz)*2.9 + micro*.16));
        vec3 refl = reflect(-uSunDir,n);
        float spec = pow(max(dot(refl, viewDir),0.),160.);
        float fres = pow(1.-clamp(dot(n,viewDir),0.,1.),3.);
        vec3 skyRef = mix(vec3(.31,.61,.91),vec3(.97,.95,.89),smoothstep(.51,.85,noise(p*.032+uTime*.013)));
        col = mix(col,skyRef,fres*.20) + vec3(5.,4.7,3.8)*spec;
        float foamNoise = noise(p*vec2(.9,.46)+vec2(uTime*.54,0.));
        float surf = abs(sin(depth*.61-uTime*1.25+foamNoise*1.3));
        float foam = (1.-smoothstep(.04,.32,surf)) * (1.-smoothstep(.5,12.,depth)) * smoothstep(.22,.72,foamNoise);
        col = mix(col,vec3(.88,.95,.98),foam);
        col = mix(col, uFog, smoothstep(110., 965., dist));
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const seaGeo = new THREE.PlaneGeometry(1500, 3000)
  seaGeo.rotateX(-Math.PI / 2)
  const sea = new THREE.Mesh(seaGeo, seaMat)
  // Extend below the beach and the end of the road, never expose a gap at the horizon.
  sea.position.set(-440, -2.55, zMid - 260)
  sea.frustumCulled = false
  group.add(sea)
  disposables.push(seaGeo, seaMat)

  // ---------------- 地形细节贴图（反照率斑驳 + 法线），地形与远山共用 ----------------
  const detail = { albedo: coastMap('stone', Math.min(4, maxAnisotropy)), normal: coastMap('stoneNormal', 2) }
  disposables.push(detail.albedo, detail.normal)

  // ---------------- 地形：右侧灌木丘陵 ----------------
  const buildTerrain = (
    x0: number,
    x1: number,
    segX: number,
    segZ: number,
    heightAt: (x: number, z: number) => number,
    colorAt: (x: number, z: number, y: number) => [number, number, number]
  ): THREE.Mesh => {
    const nx = segX + 1
    const nz = segZ + 1
    const positions = new Float32Array(nx * nz * 3)
    const colors = new Float32Array(nx * nz * 3)
    const uvs = new Float32Array(nx * nz * 2)
    const indices: number[] = []
    for (let iz = 0; iz < nz; iz++) {
      const z = zStart + (zEnd - zStart) * (iz / segZ)
      for (let ix = 0; ix < nx; ix++) {
        const x = x0 + (x1 - x0) * (ix / segX)
        const y = heightAt(x, z)
        const i = iz * nx + ix
        positions[i * 3] = x
        positions[i * 3 + 1] = y
        positions[i * 3 + 2] = z
        const col = colorAt(x, z, y)
        colors[i * 3] = col[0]
        colors[i * 3 + 1] = col[1]
        colors[i * 3 + 2] = col[2]
        // 世界坐标平铺：细节贴图不随网格密度变化，近处 9m 一个周期
        uvs[i * 2] = x / 18
        uvs[i * 2 + 1] = (z + y * .8) / 18
      }
    }
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * nx + ix
        const b = a + 1
        const c = a + nx
        const d = c + 1
        // iz 增大方向为 -Z、ix 增大为 +X：a,b,c / b,d,c 使法线朝上（+Y）
        indices.push(a, b, c, b, d, c)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detail.albedo,
      normalMap: detail.normal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 0.93,
      metalness: 0.0,
      envMapIntensity: 0.35
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    group.add(mesh)
    disposables.push(geo, mat)
    return mesh
  }

  const rightColor = (x: number, z: number, y: number): [number, number, number] => {
    const dx = x - 8.6
    if (dx < 1.6) return [0.4, 0.37, 0.31] // 路肩外的碎石带
    const n = fbm(x * 0.09 + 3, z * 0.09 + 5, 3)
    const patch = fbm(x * 0.026 + 21, z * 0.026 + 9, 2)
    const dry = clamp((y - 2) / 10, 0, 1)
    // 干草橄榄绿丘陵：大块深浅斑 + 高处露岩
    const rock = smoothstep(0.6, 0.8, n) * clamp(y / 9, 0.15, 1)
    let r = 0.23 + patch * 0.16 + dry * 0.14
    let g = 0.3 + patch * 0.15 + dry * 0.02
    let b = 0.13 + patch * 0.05
    r = r * (1 - rock) + 0.46 * rock
    g = g * (1 - rock) + 0.42 * rock
    b = b * (1 - rock) + 0.37 * rock
    return [r, g, b]
  }
  const rightHeight = (x: number, z: number): number => {
    const dx = Math.max(0, x - 8.6)
    const t = smoothstep(0.2, 70, dx)
    const hills = fbm(x * 0.021 + 11, z * 0.023 + 7, 3) * 26 * t
    const roll = Math.sin(z * 0.017 + 1.2) * 2.4 * smoothstep(2, 34, dx)
    const ridge = smoothstep(26, 120, dx) * 16
    return -0.08 + smoothstep(0.2, 7, dx) * 0.55 + hills + roll + ridge
  }
  buildTerrain(8.6, 168, 51, 218, rightHeight, rightColor)

  // ---------------- 地形：左侧海滩 + 岬角（伸入海中的高地） ----------------
  const headland = (z: number, zc: number, zw: number): number => Math.exp(-Math.pow((z - zc) / zw, 2))
  const leftHeight = (x: number, z: number): number => {
    const dx = Math.max(0, -x - 8.8) // 离路肩的水平距离
    const causeway = Math.max(headland(z, -284, 66), headland(z, -447, 94), headland(z, -757, 89))
    const baseSlope = -3.98 * causeway * smoothstep(0, 6, dx) -0.05 - smoothstep(0, 6, dx) * 0.55 - smoothstep(5, 16, dx) * 2.1 - smoothstep(16, 44, dx) * 1.5
    // 三个岬角：z=-170（灯塔）、z=-610、z=-930
    const hl = Math.max(headland(z, -175, 46) * 10, headland(z, -610, 42) * 12, headland(z, -953, 57) * 8)
    const hlShape = hl * smoothstep(3, 15, dx) * (0.55 + 0.45 * fbm(x * 0.05 + 5, z * 0.05 + 9, 3)) * (1 - smoothstep(34, 58, dx) * 0.55)
    const rough = (fbm(x * 0.12, z * 0.12, 2) - 0.5) * 0.6 * smoothstep(1, 5, dx)
    return baseSlope + hlShape + rough
  }
  const leftColor = (x: number, z: number, y: number): [number, number, number] => {
    const dx = Math.max(0, -x - 8.8)
    if (y < -2.2) return [0.36, 0.3, 0.22] // 水下 / 湿沙
    if (y < -0.75) return [0.76, 0.66, 0.5] // 沙滩
    const n = fbm(x * 0.11 + 1, z * 0.11 + 4, 2)
    if (y > 1.4 || dx > 12) {
      const strata = 0.5 + 0.5 * Math.sin(y * 2.2 + n * 5)
      if (y > 3.4 || strata > 0.34) {
        return [0.56 - strata * 0.1, 0.49 - strata * 0.08, 0.4 - strata * 0.06] // 暖色层岩
      }
    }
    return [0.24 + n * 0.1, 0.32 + n * 0.1, 0.16 + n * 0.04] // 海滨草地
  }
  buildTerrain(-82, -8.6, 37, 200, leftHeight, leftColor)

  // ---------------- 远景山脊 / 岛屿（真正的噪声高度场，不是单个三角） ----------------
  const buildRidge = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    seed: number,
    low: [number, number, number],
    high: [number, number, number],
    segX = 56,
    segZ = 12
  ): void => {
    const nx = segX + 1
    const nz = segZ + 1
    const positions = new Float32Array(nx * nz * 3)
    const colors = new Float32Array(nx * nz * 3)
    const uvs = new Float32Array(nx * nz * 2)
    const indices: number[] = []
    for (let iz = 0; iz < nz; iz++) {
      const v = iz / segZ
      const z = cz + (v - 0.5) * d
      for (let ix = 0; ix < nx; ix++) {
        const u = ix / segX
        const x = cx + (u - 0.5) * w
        uvs[(iz * nx + ix) * 2] = x / 55
        uvs[(iz * nx + ix) * 2 + 1] = z / 55
        const env = Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.55) * Math.pow(Math.sin(Math.PI * clamp(v, 0, 1)), 0.5)
        const ridged = 1 - Math.abs(fbm(x * 0.0045 + seed, z * 0.0045 + seed * 2, 4) * 2 - 1)
        const peaks = ridged * ridged * 0.9 + fbm(x * 0.012 + seed, z * 0.012, 3) * 0.35
        const terrace = fbm(x * .031 + seed, z * .021, 3)
        const y = -6 + env * (peaks * .73 + terrace * .17) * h
        const i = iz * nx + ix
        positions[i * 3] = x
        positions[i * 3 + 1] = y
        positions[i * 3 + 2] = z
        const t = clamp(y / h, 0, 1)
        colors[i * 3] = low[0] + (high[0] - low[0]) * t
        colors[i * 3 + 1] = low[1] + (high[1] - low[1]) * t
        colors[i * 3 + 2] = low[2] + (high[2] - low[2]) * t
      }
    }
    for (let iz = 0; iz < segZ; iz++) {
      for (let ix = 0; ix < segX; ix++) {
        const a = iz * nx + ix
        const b = a + 1
        const c = a + nx
        const dd = c + 1
        indices.push(a, c, b, b, c, dd)
      }
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: detail.albedo,
      normalMap: detail.normal,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.25
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    group.add(mesh)
    disposables.push(geo, mat)
  }
  buildRidge(65, -1170, 1570, 334, 142, 1.7, [.15, .24, .27], [.6, .58, .53], 182, 26)
  buildRidge(-650, -530, 480, 1070, 85, 4.2, [.12, .24, .28], [.44, .51, .54], 29, 64)
  buildRidge(-277, -996, 338, 146, 65, 7.9, [.12, .26, .23], [.48, .54, .49], 65, 16)
  buildRidge(270, -480, 382, 1230, 141, 11.3, [.15, .27, .22], [.54, .49, .41], 34, 94)
  buildRidge(87, -1042, 261, 125, 65, 16.7, [.08, .18, .13], [.33, .4, .27], 56, 15)

  // ---------------- 护栏：W 型波形梁 + 立柱 + 反光片 ----------------
  const railStartS = 10
  const railEndS = totalS - 20
  {
    const profile: Array<[number, number]> = [
      [0, 0.42],
      [0.055, 0.47],
      [0.005, 0.52],
      [0.06, 0.58],
      [0.005, 0.64],
      [0.055, 0.69],
      [0, 0.745]
    ]
    const step = 4
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xb9c7d4, metalness: 0.66, flatShading: true, roughness: 0.49, side: THREE.DoubleSide, envMapIntensity: 1.0 })
    disposables.push(metalMat)
    for (const side of [-1, 1] as const) {
      const positions: number[] = []
      const indices: number[] = []
      const railBaseX = side * 7.5
      const rows: number[] = []
      for (let s = railStartS; s < railEndS + step; s += step) {
        const z = zAt(Math.min(s, railEndS))
        const rowStart = positions.length / 3
        for (const [off, y] of profile) {
          // 波形朝向路面一侧凸出
          positions.push(railBaseX + side * off, y, z)
        }
        rows.push(rowStart)
      }
      const P = profile.length
      for (let r = 0; r < rows.length - 1; r++) {
        const a0 = rows[r]
        const b0 = rows[r + 1]
        for (let k = 0; k < P - 1; k++) {
          const a = a0 + k
          const b = b0 + k
          const c = a0 + k + 1
          const d = b0 + k + 1
          indices.push(a, c, b, c, d, b)
        }
      }
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geo.setIndex(indices)
      geo.computeVertexNormals()
      const mesh = new THREE.Mesh(geo, metalMat)
      mesh.receiveShadow = true
      mesh.castShadow = true
      group.add(mesh)
      disposables.push(geo)
    }
    // 立柱
    const postGeo = new THREE.BoxGeometry(0.11, 0.8, 0.13)
    const postMatrices: THREE.Matrix4[] = []
    const reflParts: THREE.BufferGeometry[] = []
    const dummy = new THREE.Object3D()
    for (let s = railStartS; s <= railEndS; s += 4) {
      for (const side of [-1, 1] as const) {
        dummy.position.set(side * 7.606, 0.4, zAt(s))
        dummy.rotation.set(0, 0, 0)
        dummy.updateMatrix()
        postMatrices.push(dummy.matrix.clone())
        if (Math.round(s / 4) % 2 === 0) {
          const refl = new THREE.BoxGeometry(0.078, 0.127, 0.14)
          refl.translate(side * 7.498, 0.72, zAt(s))
          reflParts.push(refl)
        }
      }
    }
    const postMat = new THREE.MeshStandardMaterial({ color: 0x8a939c, metalness: 0.75, roughness: 0.42 })
    const posts = new THREE.InstancedMesh(postGeo, postMat, postMatrices.length)
    postMatrices.forEach((m, i) => posts.setMatrixAt(i, m))
    posts.instanceMatrix.needsUpdate = true
    group.add(posts)
    disposables.push(postGeo, postMat, posts)
    const reflMerged = reflParts.length > 0 ? mergeParts(reflParts) : null
    if (reflMerged) {
      const reflMat = new THREE.MeshBasicMaterial({ color: 0xffb347, toneMapped: false })
      const reflMesh = new THREE.Mesh(reflMerged, reflMat)
      group.add(reflMesh)
      disposables.push(reflMerged, reflMat)
    }
  }

  // ---------------- 震动带（红白路缘） ----------------
  {
    const rumbleTex = createRumbleTexture()
    rumbleTex.repeat.set(1, 249)
    rumbleTex.anisotropy = Math.min(8, maxAnisotropy)
    const mat = new THREE.MeshStandardMaterial({ map: rumbleTex, roughness: 0.8, metalness: 0.05 })
    disposables.push(rumbleTex, mat)
    for (const side of [-1, 1] as const) {
      const geo = new THREE.PlaneGeometry(0.46, railEndS - railStartS + 6, 1, 1)
      geo.rotateX(-Math.PI / 2)
      const m = new THREE.Mesh(geo, mat)
      m.receiveShadow = true
      m.position.set(side * 7.14, 0.018, zAt((railStartS + railEndS) / 2))
      group.add(m)
      disposables.push(geo)
    }
  }

  // Continuous swept steel arm, cast housing and a recessed diffuser. Daylight scene.
  {
    const steel: THREE.BufferGeometry[] = []
    const glass: THREE.BufferGeometry[] = []
    for (let s = 62, i = 0; s <= totalS - 30; s += 46, i++) {
      const z = zAt(s)
      const side = i % 2 ? -1 : 1
      const px = side * 8.22
      const lampX = px - side * 2.75
      steel.push(new THREE.CylinderGeometry(.072, .14, 7.9, 9).translate(px, 3.95, z))
      steel.push(new THREE.CylinderGeometry(.17, .215, .57, 9).translate(px, .286, z))
      const arm = new THREE.CubicBezierCurve3(
        new THREE.Vector3(px, 7.89, z), new THREE.Vector3(px, 9.85, z),
        new THREE.Vector3(px - side * 1.2, 10.1, z), new THREE.Vector3(lampX, 10.1, z))
      steel.push(new THREE.TubeGeometry(arm, 12, .073, 6))
      steel.push(new THREE.SphereGeometry(1, 10, 6).scale(.66, .13, .24).translate(lampX, 10.08, z))
      glass.push(new THREE.SphereGeometry(1, 10, 4).scale(.54, .08, .192).translate(lampX, 10.0, z))
    }
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x576373, metalness: .74, roughness: .38 })
    const headMat = new THREE.MeshStandardMaterial({ color: 0xe3ebe7, emissive: 0xffe5bc, emissiveIntensity: .36, roughness: .27 })
    const poles = new THREE.Mesh(mergeParts(steel)!, poleMat)
    const heads = new THREE.Mesh(mergeParts(glass)!, headMat)
    poles.castShadow = true
    group.add(poles, heads)
    disposables.push(poleMat, headMat, poles.geometry, heads.geometry)
  }

  // ---------------- 龙门指路牌（3 座） ----------------
  {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4a525c, metalness: 0.75, roughness: 0.4 })
    disposables.push(steelMat)
    const signs: Array<{ s: number; tex: THREE.CanvasTexture; w: number }> = [
      { s: 135, tex: createHighwaySignTexture(['白岬灯塔', '灯塔湾'], 'CAPE LIGHT'), w: 6.1 },
      { s: 390, tex: createHighwaySignTexture(['棕榈海湾', '滨海度假区'], 'PALM BAY'), w: 6.1 },
      { s: 700, tex: createHighwaySignTexture(['终点', '前方 200 m'], 'FINISH'), w: 6.1 }
    ]
    for (const sg of signs) {
      const z = zAt(sg.s)
      const g = new THREE.Group()
      // 两侧立柱 + 横桁架
      const parts: THREE.BufferGeometry[] = []
      const span = 8.1
      for (const side of [-1, 1]) {
        const post = new THREE.CylinderGeometry(0.16, 0.2, 7.8, 10)
        post.translate(side * span, 3.9, 0)
        parts.push(post)
        const foot = new THREE.BoxGeometry(0.6, 0.24, 0.6)
        foot.translate(side * span, 0.12, 0)
        parts.push(foot)
      }
      const beam = new THREE.BoxGeometry(span * 2 + 0.4, 0.34, 0.3)
      beam.translate(0, 6.55, 0)
      parts.push(beam)
      const beam2 = new THREE.BoxGeometry(span * 2 + 0.4, 0.16, 0.22)
      beam2.translate(0, 7.55, 0)
      parts.push(beam2)
      const frame = new THREE.Mesh(mergeParts(parts) ?? new THREE.BufferGeometry(), steelMat)
      frame.castShadow = true
      g.add(frame)
      disposables.push(frame.geometry)
      // 牌面（朝向驶来的玩家：法线 +Z）
      const boardMat = new THREE.MeshStandardMaterial({ map: sg.tex, roughness: 0.55, metalness: 0.1, emissive: 0xffffff, emissiveMap: sg.tex, emissiveIntensity: 0.22 })
      const board = new THREE.Mesh(new THREE.PlaneGeometry(sg.w, sg.w * 0.4375), boardMat)
      board.position.set(0, 5.95, 0.22)
      g.add(board)
      disposables.push(sg.tex, boardMat, board.geometry)
      const backMat = new THREE.MeshStandardMaterial({ color: 0x2c323a, metalness: 0.6, roughness: 0.5 })
      const back = new THREE.Mesh(new THREE.PlaneGeometry(sg.w, sg.w * 0.4375), backMat)
      back.position.set(0, 5.95, 0.16)
      back.rotation.y = Math.PI
      g.add(back)
      disposables.push(backMat, back.geometry)
      g.position.set(0, 0, z)
      group.add(g)
    }
  }

  // ---------------- 广告牌（3 块，右侧山脚，朝向来车方向略斜） ----------------
  {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x444b54, metalness: 0.7, roughness: 0.45 })
    disposables.push(steelMat)
    const specs: Array<{ s: number; kind: 0 | 1 | 2; x: number; rot: number }> = [
      { s: 110, kind: 0, x: 15.5, rot: -0.42 },
      { s: 385, kind: 1, x: 16.5, rot: -0.38 },
      { s: 655, kind: 2, x: 16.0, rot: -0.44 }
    ]
    for (const sp of specs) {
      const z = zAt(sp.s)
      const g = new THREE.Group()
      const legParts: THREE.BufferGeometry[] = []
      for (const lx of [-3.1, 0, 3.1]) {
        const leg = new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8)
        leg.translate(lx, 3.1, 0)
        legParts.push(leg)
        const brace = new THREE.BoxGeometry(0.08, 0.08, 1.4)
        brace.rotateX(0.5)
        brace.translate(lx, 3.0, 0.55)
        legParts.push(brace)
      }
      const legs = new THREE.Mesh(mergeParts(legParts) ?? new THREE.BufferGeometry(), steelMat)
      g.add(legs)
      disposables.push(legs.geometry)
      const tex = createBillboardTexture(sp.kind)
      const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.05, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 })
      const board = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.0), mat)
      board.position.set(0, 7.4, 0.08)
      g.add(board)
      disposables.push(tex, mat, board.geometry)
      const backMat = new THREE.MeshStandardMaterial({ color: 0x252a31, metalness: 0.55, roughness: 0.55 })
      const back = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 4.0), backMat)
      back.position.set(0, 7.4, 0.02)
      back.rotation.y = Math.PI
      g.add(back)
      disposables.push(backMat, back.geometry)
      g.position.set(sp.x, 0.6, z)
      g.rotation.y = sp.rot
      group.add(g)
    }
  }

  const landscape = dressCoast(group, disposables, leftHeight, rightHeight, detail.albedo)

  // ---------------- 灯塔（第一处岬角上，带光晕与旋转光束感） ----------------
  {
    const lhX = -30
    const lhZ = -175
    const baseY = leftHeight(lhX, lhZ)
    const g = new THREE.Group()
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.7, metalness: 0.05 })
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc72a2a, roughness: 0.65, metalness: 0.05 })
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c3238, roughness: 0.5, metalness: 0.5 })
    disposables.push(bodyMat, redMat, darkMat)
    const bands: Array<[number, number, THREE.Material]> = [
      [0, 3.4, bodyMat],
      [3.4, 2.4, redMat],
      [5.8, 2.4, bodyMat],
      [8.2, 2.4, redMat]
    ]
    let yAcc = 0
    for (const [yb, h, mat] of bands) {
      const rTop = 1.6 - ((yb + h) / 10.6) * 0.6
      const rBot = 1.6 - (yb / 10.6) * 0.6
      const geo = new THREE.CylinderGeometry(rTop, rBot, h, 18)
      geo.translate(0, yb + h / 2, 0)
      const m = new THREE.Mesh(geo, mat)
      m.castShadow = true
      g.add(m)
      disposables.push(geo)
      yAcc = yb + h
    }
    const galleryGeo = new THREE.CylinderGeometry(2.05, 2.05, 0.3, 18)
    galleryGeo.translate(0, yAcc + 0.15, 0)
    g.add(new THREE.Mesh(galleryGeo, darkMat))
    disposables.push(galleryGeo)
    const lampGeo = new THREE.CylinderGeometry(1.0, 1.0, 1.5, 12)
    lampGeo.translate(0, yAcc + 1.05, 0)
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff2cc, emissive: 0xffd27a, emissiveIntensity: 1.4, roughness: 0.3, toneMapped: false })
    g.add(new THREE.Mesh(lampGeo, lampMat))
    disposables.push(lampGeo, lampMat)
    const roofGeo = new THREE.ConeGeometry(1.35, 1.3, 12)
    roofGeo.translate(0, yAcc + 2.45, 0)
    g.add(new THREE.Mesh(roofGeo, darkMat))
    disposables.push(roofGeo)
    const beaconMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffe2a8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    const beacon = new THREE.Sprite(beaconMat)
    beacon.position.set(0, yAcc + 1.05, 0)
    beacon.scale.set(4.1, 4.1, 1)
    g.add(beacon)
    disposables.push(beaconMat)
    const fittings: THREE.BufferGeometry[] = []
    for (const h of [.76, 1.02]) {
      fittings.push(new THREE.TorusGeometry(1.92, .036, 5, 28).rotateX(Math.PI * .5).translate(0,yAcc+h,0))
    }
    for (let n = 0; n < 20; n++) {
      const angle = n * Math.PI / 10
      const c = Math.cos(angle), s = Math.sin(angle)
      fittings.push(new THREE.CylinderGeometry(.038,.038,.75,5).translate(1.92*c,yAcc+.66,1.92*s))
      if (n%2 === 0) fittings.push(new THREE.CylinderGeometry(.047,.047,1.66,6).translate(c,yAcc+1.1,s))
    }
    for (let i=0; i<4; i++) {
      fittings.push(new THREE.BoxGeometry(.35,.65,.12).translate(0,1.65+i*2.28,1.48-i*.129))
    }
    fittings.push(new THREE.CylinderGeometry(.03,.07,2.24,6).translate(0,yAcc+3.45,0))
    const rails = mergeParts(fittings)!
    g.add(new THREE.Mesh(rails,darkMat))
    disposables.push(rails)
    g.position.set(lhX, baseY - 0.2, lhZ)
    g.scale.setScalar(1.96)
    group.add(g)
  }

  // ---------------- 帆船（海面上 3 艘） ----------------
  {
    const boatGeo = buildSailboatGeometry()
    const boatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide })
    disposables.push(boatGeo, boatMat)
    const spots: Array<[number, number, number, number]> = [
      [-98, -2.4, -263, 1.37],
      [-69, -2.4, -352, .83],
      [-61, -2.4, -486, -1.1],
      [-129, -2.4, -559, 1.26],
      [-88, -2.4, -708, 1.9],
      [-76, -2.4, -814, .72]
    ]
    for (const [x, y, z, r] of spots) {
      const boat = new THREE.Mesh(boatGeo, boatMat)
      boat.position.set(x, y, z)
      boat.rotation.y = r
      boat.scale.setScalar(1.6)
      group.add(boat)
    }
  }

  // Moving the directional lights is handled by RacingScene.
  return {
    update(time: number, camera?: THREE.Camera): void {
      // 海面时间 / 相机位置（用于高光与菲涅尔）
      seaUniforms.uTime.value = time
      if (camera) {
        seaUniforms.uCam.value.copy(camera.position)
        sky.position.copy(camera.position)
        landscape.update(camera)
      }
    },
    createEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
      const envScene = new THREE.Scene()
      const dome = new THREE.Mesh(skyGeo, skyMat)
      envScene.add(dome)
      // 地面半球：路面 / 海面的平均色，避免车漆下半部映出一片橙色天空
      const groundGeo = new THREE.CircleGeometry(900, 24)
      groundGeo.rotateX(-Math.PI / 2)
      const groundMat = new THREE.MeshBasicMaterial({ color: 0x2b2f38 })
      const ground = new THREE.Mesh(groundGeo, groundMat)
      ground.position.y = -6
      envScene.add(ground)
      // 太阳：HDR 小亮球（PMREM 用半浮点缓冲，>1 的亮度能保留下来），给清漆一个真实的太阳高光
      const sunGeo = new THREE.SphereGeometry(13, 12, 8)
      const sunEnvMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6.4, 3.8) })
      const sunBall = new THREE.Mesh(sunGeo, sunEnvMat)
      sunBall.position.copy(sunDir).multiplyScalar(880)
      envScene.add(sunBall)
      const pmrem = new THREE.PMREMGenerator(renderer)
      const rt = pmrem.fromScene(envScene, 0, 1, 2000)
      pmrem.dispose()
      groundGeo.dispose()
      groundMat.dispose()
      sunGeo.dispose()
      sunEnvMat.dispose()
      return rt
    },
    applyAtmosphere(scene: THREE.Scene): void {
      scene.background = null
      const fog = scene.fog as THREE.Fog | null
      if (fog && typeof fog.color !== 'undefined') {
        fog.color.copy(fogColor)
        fog.near = 52
        fog.far = 1370
      }
    },
    dispose(): void {
      for (const d of disposables) d.dispose()
      disposables.length = 0
    }
  }
}
