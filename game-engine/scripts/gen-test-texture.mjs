// 生成阶段 1 技术验证用的本地贴图（原创程序化生成，无任何第三方素材版权问题）
// 用法：node scripts/gen-test-texture.mjs
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const W = 256
const H = 256

function crc32(buf) {
  let c
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      t[n] = c >>> 0
    }
    return t
  })())
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crcBuf])
}

// 逐像素绘制：深蓝渐变底 + 32px 浅蓝网格 + 橙色描边（与赛车仪表/赛道风格呼应）
const raw = Buffer.alloc((W * 4 + 1) * H)
for (let y = 0; y < H; y++) {
  const rowStart = y * (W * 4 + 1)
  raw[rowStart] = 0 // filter: none
  for (let x = 0; x < W; x++) {
    const t = (x + y) / (W + H)
    let r = Math.round(22 + 24 * t)
    let g = Math.round(32 + 32 * t)
    let b = Math.round(52 + 44 * t)
    const grid = x % 32 === 0 || y % 32 === 0
    if (grid) { r = 120; g = 200; b = 255 }
    const border = x < 3 || y < 3 || x >= W - 3 || y >= H - 3
    if (border) { r = 255; g = 120; b = 40 }
    const o = rowStart + 1 + x * 4
    raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = 255
  }
}

const ihdr = Buffer.alloc(13)
ihdr.writeUInt32BE(W, 0)
ihdr.writeUInt32BE(H, 4)
ihdr[8] = 8   // bit depth
ihdr[9] = 6   // color type RGBA
ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0))
])

const targets = [
  resolve(root, 'public/textures/grid.png'),
  resolve(root, 'src/assets/test-texture.png')
]
for (const p of targets) {
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, png)
  console.log('written:', p, png.length, 'bytes')
}
