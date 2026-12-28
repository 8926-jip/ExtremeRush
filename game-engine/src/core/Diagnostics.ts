// 诊断模块：WebGL 能力检测 + FPS 统计（纯逻辑，不依赖渲染器和 DOM 结构）

export interface WebGLSupportInfo {
  webgl2: boolean
  webgl1: boolean
  /** GL 版本字符串，如 "WebGL 2.0 (OpenGL ES 3.0 Chromium)" */
  version: string
  /** 着色器语言版本 */
  glslVersion: string
  vendor: string
  renderer: string
  maxTextureSize: number
  devicePixelRatio: number
}

function readGLInfo(
  gl: WebGLRenderingContext | WebGL2RenderingContext,
  info: WebGLSupportInfo
): void {
  try {
    info.version = String(gl.getParameter(gl.VERSION) || '-')
    info.glslVersion = String(gl.getParameter(gl.SHADING_LANGUAGE_VERSION) || '-')
    info.maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0)
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    if (dbg) {
      info.vendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '-')
      info.renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '-')
    } else {
      info.vendor = String(gl.getParameter(gl.VENDOR) || '-')
      info.renderer = String(gl.getParameter(gl.RENDERER) || '-')
    }
  } catch (err) {
    // 某些 WebView 在读取调试信息时可能抛错，忽略即可，保留默认值
    console.warn('[diag] 读取 WebGL 信息失败', err)
  }
}

/**
 * 检测设备 WebGL 能力。
 * 使用临时 canvas 探测，探测完立即释放上下文，避免占用移动端有限的 WebGL 上下文名额。
 */
export function detectWebGLSupport(): WebGLSupportInfo {
  const info: WebGLSupportInfo = {
    webgl2: false,
    webgl1: false,
    version: '-',
    glslVersion: '-',
    vendor: '-',
    renderer: '-',
    maxTextureSize: 0,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  }

  // 先探测 WebGL 2（Three.js r188 强制要求 WebGL 2）
  try {
    const canvas2 = document.createElement('canvas')
    const gl2 = canvas2.getContext('webgl2') as WebGL2RenderingContext | null
    if (gl2) {
      info.webgl2 = true
      readGLInfo(gl2, info)
      const lose = gl2.getExtension('WEBGL_lose_context')
      lose?.loseContext()
    }
  } catch (err) {
    console.warn('[diag] WebGL2 探测异常', err)
  }

  // 再探测 WebGL 1（仅用于诊断提示，不参与渲染）
  try {
    const canvas1 = document.createElement('canvas')
    const gl1 = canvas1.getContext('webgl') as WebGLRenderingContext | null
    if (gl1) {
      info.webgl1 = true
      if (!info.webgl2) readGLInfo(gl1, info)
      const lose = gl1.getExtension('WEBGL_lose_context')
      lose?.loseContext()
    }
  } catch (err) {
    console.warn('[diag] WebGL1 探测异常', err)
  }

  return info
}

/** Evaluate complete time windows. Alternating 16 / 50 ms frames are a 30 FPS workload. */
export class FrameBudget {
  private frames = 0
  private elapsed = 0

  observe(dt: number): boolean {
    this.frames++
    this.elapsed += Math.min(.1, Math.max(0, dt))
    if (this.elapsed < 2.5) return false
    const slow = this.elapsed / this.frames > .024
    this.frames = this.elapsed = 0
    return slow
  }
}

/** FPS 统计器：以 1 秒为窗口统计平均 FPS 与最慢帧耗时 */
export class FpsMeter {
  private frames = 0
  private windowElapsed = 0
  private fpsValue = 0
  private worstFrameMsValue = 0

  update(deltaSeconds: number): void {
    this.frames++
    this.windowElapsed += deltaSeconds
    if (deltaSeconds * 1000 > this.worstFrameMsValue) {
      this.worstFrameMsValue = deltaSeconds * 1000
    }
    if (this.windowElapsed >= 1) {
      this.fpsValue = Math.round(this.frames / this.windowElapsed)
      this.frames = 0
      this.windowElapsed = 0
      // 每个统计窗口结束后重置最慢帧，反映最近 1 秒的瞬时表现
      this.worstFrameMsValue = 0
    }
  }

  get fps(): number {
    return this.fpsValue
  }

  get worstFrameMs(): number {
    return this.worstFrameMsValue
  }

  reset(): void {
    this.frames = 0
    this.windowElapsed = 0
    this.fpsValue = 0
    this.worstFrameMsValue = 0
  }
}
