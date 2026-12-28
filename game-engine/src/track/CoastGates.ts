import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { TrackSpec } from './TrackModel'

type Resource = { dispose(): void }

function header(label: string, section: string, accent: string, sector: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  const w = canvas.width = 1536
  const h = canvas.height = sector ? 192 : 160
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#0b1420'
  ctx.fillRect(0,0,w,h)
  ctx.save()
  ctx.transform(1,0,-.31,1,72,0)
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i < 3 ? accent : '#182b3a'
    ctx.fillRect(i * 47 - 60,0,33,h)
    ctx.fillRect(w - i * 47 - 67,0,33,h)
  }
  ctx.restore()
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.font = 'italic 900 '+(sector ? 101 : 100)+'px Arial, sans-serif'
  ctx.fillStyle = '#e8edf0'
  ctx.fillText(label,w*.5,h*.52,w*.49)
  ctx.font = 'italic 900 42px Arial, sans-serif'
  ctx.fillStyle = accent
  ctx.fillText(section,w*.165,h*.52)
  ctx.fillText(section,w*.835,h*.52)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

export function coastGates(
  group: THREE.Group, spec: TrackSpec, tracked: Resource[],
  indicators: THREE.MeshStandardMaterial[], idle: { color: number; emissive: number; intensity: number }
): void {
  const frame = new THREE.MeshStandardMaterial({color:0x29313b,metalness:.72,roughness:.37})
  const alloy = new THREE.MeshStandardMaterial({color:0xaebeca,metalness:.75,roughness:.33})
  const lines = new THREE.MeshStandardMaterial({color:0xff5524,roughness:.39,emissive:0xff3812,emissiveIntensity:.27})
  tracked.push(frame,alloy,lines)
  const metal: THREE.BufferGeometry[] = [], accents: THREE.BufferGeometry[] = [], markers: THREE.BufferGeometry[] = []
  const bar = (a: number[], b: number[], w: number) => {
    const start = new THREE.Vector3().fromArray(a)
    const end = new THREE.Vector3().fromArray(b)
    const mid = start.clone().lerp(end,.5)
    const axis = end.clone().sub(start)
    const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize())
    return new THREE.CylinderGeometry(w,w,start.distanceTo(end),6).applyQuaternion(rotation).translate(mid.x,mid.y,mid.z)
  }
  function addBatch(parts: THREE.BufferGeometry[], material: THREE.Material, casts = false) {
    const g = mergeGeometries(parts)!
    for (const part of parts) part.dispose()
    const mesh = new THREE.Mesh(g,material)
    mesh.castShadow = casts
    mesh.receiveShadow = true
    group.add(mesh)
    tracked.push(g)
  }
  const events = [spec.startLineS,...spec.checkpointsS,spec.finishS]
  events.forEach((s,i) => {
    const z = -s, sector = i > 0 && i < events.length-1
    const top = sector ? 5.73 : 5.48
    const status: THREE.BufferGeometry[] = []
    for (const side of [-1,1]) {
      const x = side * 7.99
      const base = side * 8.19
      const knee = side * 7.98
      const shoulder = side * 6.85
      // Splayed portal, triangular cross-bracing and anchored feet, outside the driving band.
      metal.push(new THREE.BoxGeometry(.77, .48, .96).translate(x, .24, z))
      metal.push(new THREE.BoxGeometry(.44, top-1.58, .7).translate(x, (top-1.58)*.5, z))
      const width = sector ? .095 : .135
      for (const dz of [-.29,.29]) {
        metal.push(bar([base,.3,z+dz],[knee,top-1.18,z+dz],width))
        metal.push(bar([knee,top-1.18,z+dz],[shoulder,top,z+dz],width))
      }
      accents.push(bar([x,top-1.6,z-.29],[x,top-1.6,z+.29],.13))
      status.push(new THREE.BoxGeometry(.225,top-2.11,.035).translate(x, (top-2.11)*.5+.45,z+.362))
      status.push(bar([x,top-1.2,z+.4],[shoulder,top,z+.4],.064))
      if (!sector) {
        for (let n=0;n<4;n++) {
          const dz = z - 3 - n * 4.8
          const px = side * 8.3
          accents.push(bar([px,0,dz],[px,4.62,dz],.032))
          // Raised pennants on the run-out. The curved edge is sewn to the mast.
          const g = new THREE.PlaneGeometry(.84,3.42,4,5)
          const p = g.attributes.position
          for (let v=0;v<p.count;v++) {
            const t = p.getX(v)+.42
            p.setXYZ(v,px+side*t*.89,2.82+p.getY(v)-t*.42,dz-t*.68 + .13*Math.sin(t*9+p.getY(v)) * t)
          }
          g.computeVertexNormals()
          markers.push(g)
        }
      }
    }
    for (const y of [top-.26,top+.29]) {
      for (const dz of [-.26,.26]) metal.push(bar([-7.08,y,z+dz],[7.08,y,z+dz],.084))
    }
    for (let j=-10; j<10; j++) {
      const start = .7*j
      const dy = j%2 ? .27 : -.27
      accents.push(bar([start,top+dy,z+.22],[start+.7,top-dy,z+.22],.038))
    }
    const width = sector ? 7.46 : 13.8
    const height = width * (sector ? 192 : 160) / 1536
    metal.push(new THREE.BoxGeometry(width+.14,height+.14,.61).translate(0,top,z))
    const label = sector ? 'SECTOR  0'+i : i === 0 ? 'EXTREME RUSH' : 'FINISH'
    const code = sector ? '0'+i : i === 0 ? 'START' : 'END'
    const tex = header(label, code, sector ? '#53deed' : '#ff6335', sector)
    const board = new THREE.MeshBasicMaterial({ map: tex, color: 0xf3f4fa })
    const face = new THREE.PlaneGeometry(width,height)
    const sign = new THREE.Mesh(face,board)
    sign.position.set(0,top,z+.395)
    group.add(sign)
    tracked.push(tex,board,face)
    status.push(new THREE.BoxGeometry(width,.068,.051).translate(0,top-height*.5-.04,z+.395))
    if (sector) {
      const light = new THREE.MeshStandardMaterial({color:idle.color,emissive:idle.emissive,
        emissiveIntensity:idle.intensity, roughness:.31})
      indicators.push(light)
      tracked.push(light)
      addBatch(status,light)
    } else markers.push(...status)
  })
  lines.side = THREE.DoubleSide
  addBatch(metal,frame,true)
  addBatch(accents,alloy)
  addBatch(markers,lines)
  tunnelPortal(group,tracked)
}

// Beyond the timed finish the existing 40 m run-out ends under a bored opening.
// It is scenic only. No extra drivable road, collision volume or shortcut is added.
function tunnelPortal(group: THREE.Group, tracked: Resource[]): void {
  function loop(radius: number, rise: number, z: number): THREE.Vector3[] {
    const path = [new THREE.Vector3(-radius, -.4, z)]
    for (let j=0; j<=30; j++) {
      const a = j * Math.PI / 30
      path.push(new THREE.Vector3(-Math.cos(a) * radius, 3.35 + Math.sin(a) * rise, z))
    }
    path.push(new THREE.Vector3(radius, -.4, z))
    return path
  }
  const outer = loop(10.8, 6.6, -930)
  const inner = loop(8.64, 5.0, -929)
  const end = loop(8.64, 5.0, -976)
  const vertices: number[] = [], colors: number[] = []
  function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, hex: number): void {
    const rgb = new THREE.Color(hex)
    for (const v of [a,b,c,a,c,d]) {
      vertices.push(v.x,v.y,v.z)
      colors.push(rgb.r,rgb.g,rgb.b)
    }
  }
  const wall = loop(11, 6.8, -994)
  const dark = new THREE.Vector3(0,2,-976)
  for (let j=1;j<inner.length;j++) {
    quad(inner[j-1],inner[j],outer[j],outer[j-1], j%2 ? 0xb6ada1 : 0xc2bcb1)
    quad(outer[j-1],outer[j],wall[j],wall[j-1],0x877966)
    quad(inner[j-1],inner[j],end[j],end[j-1],0x31353c)
    quad(end[j-1],end[j],dark,dark,0x070911)
  }
  quad(end[0],end[end.length-1],dark,dark,0x050608)
  // Receding reinforcement rings and verge lights, so the dark end never reads as a flat hole.
  for (let i=0; i<8; i++) {
    const z = -931-i*5.9
    const rib = loop(8.28,4.69,z)
    const lip = loop(8.45,4.91,z+.34)
    for (let j=1; j<rib.length; j++) {
      quad(rib[j-1],rib[j],lip[j],lip[j-1],i < 5 ? 0x746959 : 0x4f4b48)
    }
  }
  const point = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z)
  quad(point(-8.7,-.01,-939),point(8.7,-.01,-939),point(8.7,-.01,-976),point(-8.7,-.01,-976),0x25232a)
  for (const sign of [-1,1]) {
    const left = new THREE.Vector3(sign * 10.75, -.5, -930)
    const cliff = new THREE.Vector3(sign*32,-.5,-940)
    quad(left,cliff,new THREE.Vector3(sign*32,1.5,-940),new THREE.Vector3(sign*10.75,4,-930),0xa49680)
    const v = sign*6.4
    for (let i=0;i<8;i++) {
      const z = -931 - i*5.9
      const a = v-.47, b = v+.47
      const col = i < 5 ? 0xffe4b1 : 0xcb986a
      quad(point(a,5.42,z),point(b,5.42,z),point(b,5.81,z),point(a,5.81,z),col)
      quad(point(a,5.42,z),point(b,5.42,z),point(b,5.42,z-3),point(a,5.42,z-3),col)
      const x = sign*8.2
      quad(point(x,.9,z),point(x,1.22,z),point(x,1.22,z-4),point(x,.9,z-4),0xee9834)
      if (i>1) {
        const lane=sign*3.45
        quad(point(lane-.1,0,z),point(lane+.1,0,z),point(lane+.1,0,z-3),point(lane-.1,0,z-3),0x978976)
      }
    }
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  const portalMat = new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide})
  const portal = new THREE.Mesh(geo,portalMat)
  portal.name = 'Headland / tunnel mouth'
  group.add(portal)
  tracked.push(geo,portalMat)
}
