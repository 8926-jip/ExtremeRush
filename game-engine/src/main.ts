// 阶段 1 入口：检测 WebGL 2 → 初始化 Three.js 渲染器 → 启动验证场景 → 检测本地资源
// 任何失败路径都会通过页面兜底脚本显示可读的中文错误面板。
import * as THREE from 'three'
import { detectWebGLSupport } from './core/Diagnostics'
import { GameApp } from './core/GameApp'
import { checkLocalResources } from './core/ResourceChecker'
import { Hud } from './ui/Hud'

function envLabel(): string {
  const ua = navigator.userAgent || ''
  const isAndroid = /Android/i.test(ua)
  const isWebView = /; wv\)/i.test(ua) || /Html5Plus/i.test(ua)
  const protocol = location.protocol === 'file:' ? 'file://' : location.protocol
  if (isWebView) return `${protocol} · Android WebView`
  if (isAndroid) return `${protocol} · Android 浏览器`
  return `${protocol} · 桌面浏览器`
}

async function bootstrap(): Promise<void> {
  const hud = new Hud()

  // ---------- 1. WebGL 能力检测 ----------
  const support = detectWebGLSupport()
  hud.set(
    'webgl',
    support.webgl2 ? 'WebGL 2 可用' : support.webgl1 ? '仅 WebGL 1（不满足要求）' : '不可用',
    support.webgl2 ? 'ok' : 'fail'
  )
  hud.set('three', 'r' + THREE.REVISION)
  hud.set(
    'env',
    `${envLabel()} · dpr ${(window.devicePixelRatio || 1).toFixed(2)}`
  )
  hud.set('renderer', support.renderer, 'ok')

  // 诊断基础数据：随运行快照一起写入 #diag-json
  const diagBase: Record<string, unknown> = {
    stage: 'bootstrap',
    appVersion: '0.1.0',
    three: THREE.REVISION,
    protocol: location.protocol,
    href: location.href,
    userAgent: navigator.userAgent,
    webgl: support,
    glRenderer: support.renderer
  }

  if (!support.webgl2) {
    const message =
      '未检测到 WebGL 2。Three.js r' + THREE.REVISION + ' 需要 WebGL 2，请升级 Android System WebView 或更换设备。'
    hud.showBootError(message)
    hud.writeDiag({ ...diagBase, ok: false, stage: 'webgl-detect', error: message })
    return
  }

  // ---------- 2. 初始化渲染器与验证场景 ----------
  let app: GameApp
  try {
    const container = document.getElementById('game-root')
    if (!container) throw new Error('缺少 #game-root 容器节点')
    app = new GameApp(container, hud, diagBase)
    app.start()
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    hud.showBootError('引擎初始化失败：' + message)
    hud.writeDiag({ ...diagBase, ok: false, stage: 'engine-init', error: message })
    return
  }

  hud.markReady()
  diagBase.ok = true
  diagBase.stage = 'running'
  hud.writeDiag(diagBase)

  // ---------- 3. 本地资源读取检测（异步，不阻塞渲染） ----------
  try {
    const resources = await checkLocalResources(app.getRenderer())
    diagBase.resources = resources
    hud.set(
      'assets',
      resources.map((r) => `${r.label} ${r.ok ? '✓' : '✗'}`).join('  '),
      resources.every((r) => r.ok) ? 'ok' : 'warn'
    )
    // 资源明细输出到控制台，并把包含明细的诊断写入隐藏节点供自动化读取
    console.log('[diag] 本地资源检测结果', resources)
    diagBase.ok = true
    diagBase.stage = 'resources-checked'
    hud.writeDiag(diagBase)
  } catch (err) {
    console.warn('[diag] 资源检测流程异常', err)
  }
}

void bootstrap()
