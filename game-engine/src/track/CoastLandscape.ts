// Coastal planting and terraced architecture. Metres in the same -Z frame as TrackModel.
// Geometry is built once. 120 m cells allow vegetation and façade detail to leave both
// the colour and shadow passes together without enumerating individual leaves each frame.
import * as THREE from 'three'
import { coastMap } from './CoastMaps'

type Height = (x: number, z: number) => number
type Resource = { dispose(): void }
type Pos = [number, number, number]
const TAU = Math.PI * 2

function generator(initial: number) {
  let state = initial
  return (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

class Surface {
  points: number[] = []
  colors: number[] = []
  uv: number[] = []
  triangles: number[] = []

  vertex(x: number, y: number, z: number, c: THREE.Color, u: number, v: number): number {
    this.colors.push(c.r, c.g, c.b)
    this.uv.push(u, v)
    return this.points.push(x, y, z) / 3 - 1
  }

  face(a: number, b: number, c: number, d: number): void {
    this.triangles.push(a, b, c, a, c, d)
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.triangles)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

function coconut(seed: number): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const rng = generator(seed)
  const bark = new Surface()
  const crown = new Surface()
  const h = 6.2 + rng() * 2.5
  const bend = .45 + rng() * .96
  // Tapered, bowed trunk with alternating leaf scars.
  const levels = 28
  for (let i = 0; i <= levels; i++) {
    const t = i / levels
    const r = .112 + .14 * (1 - t) ** 4 + .1 * t ** 13 + (i % 2 ? 0 : .022)
    for (let j = 0; j < 8; j++) {
      const a = j * TAU / 8
      const light = (.77 + rng() * .32) * (i % 2 ? .57 : 1) * (i < 2 ? .53 : 1)
      const k = bark.vertex(bend * t * (2 - t) + Math.cos(a) * r, t * h + .04 * Math.cos(a), Math.sin(a) * r,
        new THREE.Color(0xa17b53).multiplyScalar(light), j / 8, t)
      if (i) {
        const after = j === 7 ? k - 7 : k + 1
        bark.face(k - 8, k, after, after - 8)
      }
    }
  }
  // Each frond is a folded, drooping surface, with separate leaflets in the alpha atlas.
  for (let i = 0; i < 19; i++) {
    const a = i * 2.39996 + rng() * .21
    const layer = i / 18
    const length = (2.75 + rng() * 1.65) * (1 - .47 * layer ** 4)
    const sag = 3.1 - layer * 2.47 + rng() * .38
    const lean = rng() * .47 - .24
    const color = new THREE.Color(i < 3 ? 0xb6a461 : i < 11 ? 0xaab885 : 0xf6efb6)
    for (let j = 0; j <= 6; j++) {
      const t = j / 6
      const dir = a + t * lean
      const x = bend + length * Math.cos(dir) * t
      const y = h + (.28 + layer * 3.5) * t - sag * t * t + layer * .21
      const z = length * Math.sin(dir) * t
      const c = color.clone().multiplyScalar(.55 + t * .78 + layer * .22)
      for (let side = -1; side <= 1; side++) {
        const w = side * (.85 + .18 * layer)
        const k = crown.vertex(x - Math.sin(dir) * w, y - Math.abs(w) * (.32 + Math.sin(a) * .19),
          z + Math.cos(dir) * w, c, .25 + side * .247, .004 + t * .992)
        if (j && side > -1) crown.face(k - 4, k - 1, k, k - 3)
      }
    }
  }
  return [bark.geometry(), crown.geometry()]
}

function shrub(tall: boolean): THREE.BufferGeometry {
  const mesh = new Surface()
  // Three interleaving, slightly domed sprays. Vertical gradient approximates canopy occlusion.
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3
    for (let j = 0; j <= 2; j++) {
      const v = j * .5
      for (let i = 0; i < 3; i++) {
        const w = (i - 1) * (tall ? .21 : .65)
        const sag = Math.abs(w) * v
        const depth = (1 - Math.abs(i - 1)) * (.08 + v * .2)
        const x = Math.cos(a) * w - Math.sin(a) * depth
        const z = Math.sin(a) * w + Math.cos(a) * depth
        const c = new THREE.Color(0xf6eed1).multiplyScalar(.35 + v * 1.05)
        const p = mesh.vertex(x, v - .075 * (1 - v) - sag * (tall ? 0 : .33), z, c,
          .502 + i * .248, (tall ? .002 : .502) + v * .496)
        if (i && j) mesh.face(p - 4, p - 3, p, p - 1)
      }
    }
  }
  return mesh.geometry()
}

function stoneOutcrop(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 2)
  const pos = geo.attributes.position
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3)
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
    const w = Math.sin(x * 5 + y * 3) * Math.cos(y * 7 - z * 3)
    const r = 1.13 + w * .14 + Math.sin(z * 6 + x) * .084
    const h = y * .78 + w * .18 - .18 * z
    pos.setXYZ(i, x * r, h - .04, z * r)
    const l = .49 + .4 * y
    colors.setXYZ(i, l, l * .93, l * .87)
  }
  geo.setAttribute('color', colors)
  geo.computeVertexNormals()
  return geo
}

type Placement = [number, number, number, number, number, number, number]
type Bucket = { mesh: THREE.Mesh; s: number; far: number; casts: boolean }

export function dressCoast(parent: THREE.Group, resources: Resource[], west: Height, east: Height, stone: THREE.Texture) {
  const rng = generator(12803)
  const canopy = coastMap('leaves', 2)
  const bark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84 })
  const foliage = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, map: canopy, alphaTest: .36, roughness: .87,
    emissive: 0x182209, envMapIntensity: .64
  })
  const rock = new THREE.MeshStandardMaterial({ vertexColors: true, map: stone, roughness: .96, envMapIntensity: .59 })
  const palm = coconut(182)
  const shrubs = shrub(false)
  const trees = shrub(true)
  const stoneGeo = stoneOutcrop()
  const buckets: Bucket[] = []
  resources.push(bark, foliage, canopy, ...palm, shrubs, trees, rock, stoneGeo)
  for (let start = 0; start < 940; start += 120) {
    const sMid = start + 60
    const batch = (geo: THREE.BufferGeometry, mat: THREE.Material, list: Placement[], name: string, far: number, casts = false): void => {
      if (!list.length) return
      const inst = new THREE.InstancedMesh(geo, mat, list.length)
      const dummy = new THREE.Object3D()
      list.forEach(([x,y,z,yaw,w,h,d],i) => {
        dummy.position.set(x,y,z)
        dummy.rotation.y = yaw
        dummy.scale.set(w,h,d)
        dummy.updateMatrix()
        inst.setMatrixAt(i, dummy.matrix)
      })
      inst.name = name + ' / ' + start
      inst.receiveShadow = true
      inst.computeBoundingSphere()
      parent.add(inst)
      resources.push(inst)
      buckets.push({ mesh: inst, s: sMid, far, casts })
    }
    const palms: Placement[] = [], bushes: Placement[] = [], cypresses: Placement[] = [], rocks: Placement[] = []
    for (let s = start + 6; s < start + 120; s += 12) {
      for (const side of [-1, 1]) {
        const z = -s + (rng() - .5) * 5
        const x = side * (10.8 + rng() * (side < 0 ? 1.9 : 4.6))
        if (side > 0 && [110,385,655].some(board => Math.abs(z + board) < 11)) continue
        const y = (side < 0 ? west : east)(x,z)
        if (side < 0 && ((s > 225 && s < 315) || (s > 395 && s < 540) || (s > 690 && s < 782))) continue
        if (side > 0 && rng() < .26) continue
        if (y < -.95) continue
        const h = .76 + rng() * .6
        const w = .88 + rng() * .29
        palms.push([x,y - .28,z,TAU * rng(),w,h,w])
      }
    }
    for (let i = 0; i < 80; i++) {
      const z = -start - rng() * 120
      const x = 9.3 + rng() * (i % 3 === 0 ? 3.7 : 10)
      const r = .65 + rng() * 1.65
      bushes.push([x, east(x,z) - .29, z, TAU * rng(), r, r * .8, r])
      if (i % 3 === 1) {
        const bx = -10 - rng() * 2.3
        bushes.push([bx, west(bx,z) - .23, z, TAU * rng(), r, r * .61, r])
      }
    }
    for (let i = 0; i < 110; i++) {
      const z = -start - rng() * 120
      const x = 29 + rng() ** 2 * 82
      if (x < 56 && resortZone(-z)) continue
      const h = 3 + rng() * 9
      const w = h * (.48 + rng() * 1.39)
      cypresses.push([x, east(x,z) - 1.1,z, rng() * TAU, w, h, w])
    }
    for (let i = 0; i < 56; i++) {
      const z = -start - rng() * 120
      const right = i % 2 === 1
      if (right && (resortZone(-z) || Math.abs(z + 385) < 15 || Math.abs(z + 655) < 14)) continue
      const x = right ? 18 + rng() * 44 : -16 - rng() * 45
      const r = right ? 2.6 + rng() * 6 : .58 + rng() * 2.85
      const h = (right ? east : west)(x,z)
      if (!right && ((-z > 230 && -z < 312) || (-z > 398 && -z < 497) || (-z > 699 && -z < 780))) continue
      rocks.push([x, h - r * .25, z, rng() * TAU, r, r * (.8 + rng() * .91), r * 1.46])
    }
    batch(palm[0], bark, palms, 'Ringed palm trunks', 495, true)
    batch(palm[1], foliage, palms, 'Feathered fronds', 495, true)
    batch(shrubs, foliage, bushes, 'Oleanders', 220)
    batch(trees, foliage, cypresses, 'Cypresses', 502)
    batch(stoneGeo, rock, rocks, 'Tidal outcrops', 430)
  }

  terraces(parent, resources, buckets, east)
  return {
    update(camera: THREE.Camera): void {
      for (const b of buckets) {
        const delta = b.s + camera.position.z
        b.mesh.visible = delta > -110 && delta < b.far
        b.mesh.castShadow = b.casts && Math.abs(delta) < 112
      }
    }
  }
}

function resortZone(s: number): boolean {
  return [95,267,472,745,892].some(center => Math.abs(s - center) < 52)
}

type Plan = [number, number][]

// Wrap-around balconies follow the same bevelled plan as the glazing. Construction is
// indexed by strips rather than repeated box meshes. The road is to the west (-X).
function terraces(parent: THREE.Group, resources: Resource[], buckets: Bucket[], east: Height): void {
  const wall = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .78 })
  const pane = new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .16, metalness: .49, envMapIntensity: 1.21
  })
  resources.push(wall, pane)
  const rng = generator(511)
  const clusters = [
    // s, number of buildings, storeys, upper terrace setback, timber colour
    [97, 3, 3, 1.7, 0xbe7342], [269, 4, 5, .8, 0xa16a4e], [477, 4, 3, 2.2, 0x8d532f],
    [740, 3, 6, .42, 0xce9d66], [895, 3, 3, 1.6, 0x995d3a]
  ]
  for (const [s, count, levels, setback, wood] of clusters) {
    const stucco = new Surface(), glass = new Surface()
    const add = (surface: Surface, points: Pos[], color: number, tint = 1): void => {
      const c = new THREE.Color(color).multiplyScalar(tint)
      const p = points.map(([x,y,z]) => surface.vertex(x,y,z,c,0,0))
      surface.face(p[0], p[1], p[2], p[3])
    }
    const strip = (surface: Surface, a: Plan, ay: number, b: Plan, by: number, color: number, tint = 1): void => {
      for (let i = 1; i < a.length; i++) {
        add(surface, [
          [a[i-1][0],ay,a[i-1][1]], [b[i-1][0],by,b[i-1][1]],
          [b[i][0],by,b[i][1]], [a[i][0],ay,a[i][1]]
        ], color, tint)
      }
    }
    for (let i = 0; i < count; i++) {
      const z = -s + ((count-1)*.5-i) * 22
      const x = 27.2 + rng() * 6 + (i % 2) * 3.2
      const height = Math.max(2, levels - i%3)
      const foundation = east(x,z) + 1.35
      const plan = (expand: number, floor: number): Plan => {
        const dx = x + floor * setback
        const path: Plan = [[x+13, z+7+expand]]
        for (let j = 0; j <= 8; j++) {
          const a = j * Math.PI / 16
          path.push([dx - 4 - (3+expand)*Math.sin(a), z + 4 + (3+expand)*Math.cos(a)])
        }
        path.push([dx - 7 - expand, z - 7 - expand], [x+13,z-7-expand])
        return path
      }
      const curb = plan(1.5,0)
      strip(stucco,curb,-.4,curb,foundation,0x837967)
      const deck = plan(1.6,0)
      for (let y=.6; y<foundation; y+=.57) {
        strip(stucco,deck,y-.15,deck,y,0x62554a)
      }
      strip(stucco,deck,foundation-.54,deck,foundation,0x252a29)
      for (let f = 0; f < height; f++) {
        const y = foundation + f * 3.46
        const outer = plan(1.83,f)
        const inner = plan(0,f)
        const lip = plan(1.80,f)
        strip(stucco,outer,y,outer,y+.32,0xfff6da)
        strip(stucco,outer,y+.32,inner,y+.32,0xd2bf9a)
        strip(stucco,lip,y+.32,lip,y+.56,0xe3d9c7)
        const railing = plan(1.73,f)
        for (let n=0; n<4; n++) {
          strip(stucco,railing,y+.56+n*.155,railing,y+.617+n*.155,0xbeb5a1)
        }
        strip(stucco,lip,y+1.16,lip,y+1.25,0x74614a)
        strip(stucco,inner,y+3.16,outer,y+3.16,wood,.73)
        strip(stucco,outer,y+3.16,outer,y+3.46,0xfaf3de)
        strip(glass,inner,y+.32,inner,y+3.16,0x3d727c,.65+rng()*.45)
        // Recessed sliding doors with deep jambs, and slatted brise-soleil on the end wall.
        for (let j = 1; j < inner.length; j++) {
          const a = inner[j-1], b = inner[j]
          const n = Math.max(1,Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/1.92))
          for (let k = 0; k < n; k++) {
            const t = k / n
            const lerp = (p: Plan, t: number): [number,number] => [
              p[j-1][0] + (p[j][0]-p[j-1][0])*t,
              p[j-1][1] + (p[j][1]-p[j-1][1])*t
            ]
            const broad = n > 1 && k%4 === 0
            const a0 = lerp(inner,t), a1 = lerp(outer,t)
            const width = broad ? .24 : .095
            const edge: Plan = [a0,[a0[0]+(a1[0]-a0[0])*width,a0[1]+(a1[1]-a0[1])*width]]
            strip(stucco,edge,y+.32,edge,y+3.16,broad ? wood : 0x334646)
            if (n>1 || j%2===0) {
              const post = [lerp(lip,t),lerp(lip,t+.038/n)]
              strip(stucco,post,y+.52,post,y+1.17,0x695c4b)
            }
            if (broad) {
              const panel = [lerp(lip,t),lerp(lip,Math.min(1,t+.11/n))]
              strip(stucco,panel,y+1.25,panel,y+3.16,0xfbf4da)
              strip(stucco,[a0,a1],y+1.25,[a0,a1],y+3.16,0xc9ab84)
            }
          }
        }
        // Solid terrace roofs also bridge the gaps created by floor setbacks.
        const top = y + 3.46
        for (let j = 1; j < outer.length; j++) {
          const a=outer[j-1], b=outer[j]
          add(stucco,[[a[0],top,a[1]],[b[0],top,b[1]],[x+13,top,b[1]],[x+13,top,a[1]]],0xf1e8da)
        }
      }
    }
    for (const [surface,material] of [[stucco,wall],[glass,pane]] as const) {
      const geo = surface.geometry()
      const mesh = new THREE.Mesh(geo,material)
      mesh.name = 'Bay terraces / ' + s
      mesh.receiveShadow = true
      parent.add(mesh)
      buckets.push({ mesh,s,far:720,casts:false })
      resources.push(geo)
    }
  }
}
