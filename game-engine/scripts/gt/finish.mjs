// Offline only. The WebView receives ordinary glTF 2.0 and never needs the WASM simplifier.
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { MeshoptSimplifier } from 'meshoptimizer'
import validator from 'gltf-validator'

const master = readFileSync(new URL('../../dist/workshop/ER008-GT.glb', import.meta.url))
const jSize = master.readUInt32LE(12)
const g = JSON.parse(master.subarray(20, 20+jSize))
const body = master.subarray(28+jSize)
const chunks = []
const touched = new Set()
let size = 0
function writeView(i, data) {
  assert(!touched.has(i))
  touched.add(i)
  g.bufferViews[i].byteOffset = size
  g.bufferViews[i].byteLength = data.byteLength
  const align = (4 - (data.byteLength % 4)) % 4
  chunks.push(Buffer.from(data.buffer, data.byteOffset, data.byteLength), Buffer.alloc(align))
  size += data.byteLength + align
}
function raw(i) {
  const v = g.bufferViews[i]
  assert(!v.byteStride && !touched.has(i))
  return body.subarray(v.byteOffset, v.byteOffset+v.byteLength)
}
function access(i) {
  const acc = g.accessors[i]
  const ar = raw(acc.bufferView)
  const C = {5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[acc.componentType]
  return new C(ar.buffer,ar.byteOffset,ar.byteLength/C.BYTES_PER_ELEMENT)
}
function patch(i, values, count, bounds) {
  const acc = g.accessors[i]
  acc.count = count
  if (bounds) {
    acc.min = [Infinity,Infinity,Infinity]
    acc.max = [-Infinity,-Infinity,-Infinity]
    for(let k=0;k<values.length;k++){
      acc.min[k%3] = Math.min(values[k], acc.min[k%3])
      acc.max[k%3] = Math.max(values[k], acc.max[k%3])
    }
  }
  writeView(acc.bufferView, values)
}
function policy(name) {
  // Do not decimate brake signatures, tyre cross sections, grille cells or badges.
  if (name.startsWith('Cabin_') && !name.endsWith('_Dash')) return [.44, .004, .18]
  if (name.startsWith('Fixed')) return [.26, .012, .095]
  if (name.startsWith('Roll') && /_(Forged|Alloy)$/.test(name)) return [.59, .004, .18]
  if (/^(Wing|Upright|Diffuser|Splitter|Sill|Extractor|Intake)_/.test(name)) return [.48,.0035,.1]
  // The hood liner is less than 1 mm below the paint in places. Even a locked boundary
  // does not prevent the two surfaces crossing if simplified independently.
  return null
}

await MeshoptSimplifier.ready
let triangles = 0
for (const {name, primitives:[{indices, attributes}]} of g.meshes) {
  const index = access(indices)
  const pos = access(attributes.POSITION)
  const normal = access(attributes.NORMAL)
  const rule = policy(name)
  let faces = new Uint32Array(index)
  if (rule) {
    const [ratio, error, weight] = rule
    ;[faces] = MeshoptSimplifier.simplifyWithAttributes(faces, pos, 3, normal, 3,
      [weight,weight,weight], null, Math.floor(index.length*ratio/3)*3, error, ['LockBorder'])
  }
  triangles += faces.length / 3
  const [remap, n] = MeshoptSimplifier.compactMesh(faces)
  patch(indices, new index.constructor(faces), faces.length)
  for (const id of Object.values(attributes)) {
    const a = access(id)
    const dim = a.length/g.accessors[id].count
    const output = new Float32Array(n*dim)
    for (let k=0;k<remap.length;k++) if (remap[k]<n) {
      for (let c=0;c<dim;c++) output[remap[k]*dim+c]=a[k*dim+c]
    }
    patch(id,output,n,id===attributes.POSITION)
  }
}
for(const {bufferView} of g.images) writeView(bufferView,raw(bufferView))
assert.equal(touched.size, g.bufferViews.length)
g.buffers[0].byteLength = size
const json = Buffer.from(JSON.stringify(g))
const padded = Buffer.concat([json, Buffer.alloc((4-json.length%4)%4,32)])
const header = Buffer.alloc(20)
header.write('glTF')
header.writeUInt32LE(2,4)
header.writeUInt32LE(28+padded.length+size,8)
header.writeUInt32LE(padded.length,12)
header.write('JSON',16)
const bin = Buffer.alloc(8)
bin.writeUInt32LE(size)
bin.write('BIN',4)
const optimized = Buffer.concat([header,padded,bin,...chunks])
const {issues} = await validator.validateBytes(new Uint8Array(optimized))
if(issues.numErrors || issues.numWarnings) throw Error(JSON.stringify(issues.messages.slice(0,10)))
console.log('Validated', triangles, 'triangles,', optimized.length, 'bytes')
const target = process.argv.includes('--candidate') ? '../../dist/workshop/GT-candidate.glb' : '../../assets/car/ER008-GT.glb'
writeFileSync(new URL(target,import.meta.url),optimized)
