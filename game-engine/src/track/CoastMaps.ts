// Inline WebP retains file:// support. Only the coast scene decodes/uploads these maps.
import * as THREE from 'three'
import sky from '../../assets/coast/sky.webp?inline'
import road from '../../assets/coast/road.webp?inline'
import roughness from '../../assets/coast/road-r.webp?inline'
import roadNormal from '../../assets/coast/road-n.webp?inline'
import stone from '../../assets/coast/stone.webp?inline'
import stoneNormal from '../../assets/coast/stone-n.webp?inline'
import leaves from '../../assets/coast/botanical.webp?inline'
import type { QualityLevel } from '../core/Settings'

const maps = { sky, road, roughness, roadNormal, stone, stoneNormal, leaves }
type MapKey = keyof typeof maps
const images = new Map<MapKey, HTMLImageElement | HTMLCanvasElement>()

export async function prepareCoast(quality: QualityLevel): Promise<Record<string, unknown>> {
  const start = performance.now()
  const dims: Record<string, [number, number]> = {}
  let bytes = 0
  await Promise.all((Object.keys(maps) as MapKey[]).map(async key => {
    const img = new Image()
    const loaded = new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('海岸贴图解码失败 · ' + key))
    })
    img.src = maps[key]
    await loaded
    const cap = key === 'sky' ? (quality === 'high' ? 4096 : 2048) :
      quality === 'low' ? (key === 'road' ? 1024 : 512) : 2048
    let source: HTMLImageElement | HTMLCanvasElement = img
    if (img.width > cap) {
      const c = document.createElement('canvas')
      c.width = cap
      c.height = Math.round(cap * img.height / img.width)
      const ctx = c.getContext('2d')
      if (!ctx) throw new Error('无法创建海岸贴图缓冲')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, c.width, c.height)
      source = c
    }
    images.set(key, source)
    dims[key] = [source.width, source.height]
    bytes += source.width * source.height * 4 * (key === 'sky' ? 1 : 4 / 3)
  }))
  return { decodeMs: Math.round(performance.now() - start), dimensions: dims, rgbaMiB: +(bytes / 1048576).toFixed(2) }
}

export function coastMap(key: MapKey, aniso = 1): THREE.Texture {
  const img = images.get(key)
  if (!img) throw new Error('缺少海景资源 · ' + key)
  const tex = new THREE.Texture(img)
  tex.name = 'Coast/' + key
  tex.colorSpace = ['leaves', 'sky', 'road', 'stone'].includes(key) ? THREE.SRGBColorSpace : THREE.NoColorSpace
  tex.anisotropy = aniso
  if (key !== 'leaves') tex.wrapS = THREE.RepeatWrapping
  if (key !== 'leaves' && key !== 'sky') tex.wrapT = THREE.RepeatWrapping
  if (key === 'sky') {
    tex.generateMipmaps = false
    tex.minFilter = THREE.LinearFilter
  }
  tex.needsUpdate = true
  return tex
}

export function releaseCoastImages(): void {
  images.clear()
}

// Source HDR's solar disc is at u=.595. Azimuth and height also drive ocean and PMREM.
export const COAST_LIGHT = new THREE.Vector3(-64, 50, -31)
