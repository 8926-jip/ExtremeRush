// 本地资源读取检测：验证贴图（内联 / 相对路径）与 JSON（相对路径）能否在本地页面被读取
import * as THREE from 'three'
import inlineTextureUrl from '../assets/test-texture.png?inline'

export interface ResourceCheckResult {
  id: 'texture-inline' | 'texture-url' | 'json-fetch'
  label: string
  ok: boolean
  detail: string
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return String(err)
}

async function verifyTexture(
  renderer: THREE.WebGLRenderer,
  url: string
): Promise<{ ok: boolean; detail: string }> {
  // 注意：不设置 crossOrigin='anonymous'。本地 file:// 页面加载相对路径图片时，
  // 匿名 CORS 模式会被拦截；不设置时 <img> 本身可以加载，是否被 canvas 污染由上传测试暴露。
  const loader = new THREE.TextureLoader()
  loader.setCrossOrigin('')
  try {
    const tex = await loader.loadAsync(url)
    const image = tex.image as { width?: number; height?: number }
    const width = image?.width || 0
    const height = image?.height || 0
    tex.colorSpace = THREE.SRGBColorSpace
    // 主动上传到 GPU：图片不可用/画布被污染时会在这里抛错，而不是等到渲染才暴露
    renderer.initTexture(tex)
    tex.dispose()
    if (width <= 0 || height <= 0) {
      return { ok: false, detail: '图片尺寸异常' }
    }
    return { ok: true, detail: `${width}×${height}` }
  } catch (err) {
    return { ok: false, detail: errorMessage(err) }
  }
}

/**
 * 执行本地资源读取检测。
 * 三项检测互相独立，任何一项失败都不应阻塞渲染。
 */
export async function checkLocalResources(
  renderer: THREE.WebGLRenderer
): Promise<ResourceCheckResult[]> {
  const results: ResourceCheckResult[] = []

  // 1) 内联贴图（data URI）：不经过网络/文件请求，最可靠
  {
    const r = await verifyTexture(renderer, inlineTextureUrl)
    results.push({
      id: 'texture-inline',
      label: '贴图(内联)',
      ok: r.ok,
      detail: r.detail
    })
  }

  // 2) 相对路径贴图：验证 ./textures/grid.png 是否可被读取并上传 GPU
  {
    const r = await verifyTexture(renderer, './textures/grid.png')
    results.push({
      id: 'texture-url',
      label: '贴图(相对路径)',
      ok: r.ok,
      detail: r.detail
    })
  }

  // 3) 相对路径 JSON（fetch）：在 file:// 下通常会被安全策略拦截
  {
    try {
      const res = await fetch('./data/local-asset-test.json', { cache: 'no-store' })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const data = await res.json()
      const ok = !!data && data.name === 'local-resource-check'
      results.push({
        id: 'json-fetch',
        label: 'JSON(fetch)',
        ok,
        detail: ok ? `name=${data.name}` : '内容与预期不符'
      })
    } catch (err) {
      results.push({
        id: 'json-fetch',
        label: 'JSON(fetch)',
        ok: false,
        detail: errorMessage(err)
      })
    }
  }

  return results
}
