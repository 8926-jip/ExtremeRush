// ER-008 入口：解析设置与关卡 → 检测 WebGL 2 → 初始化渲染器、赛车场景与流程系统 → 写入诊断数据
// 任何失败路径都会通过页面兜底脚本显示可读的中文错误面板。
import * as THREE from 'three'
import { Sfx } from './audio/Sfx'
import { detectWebGLSupport } from './core/Diagnostics'
import { GameApp } from './core/GameApp'
import { createPlatformBridge } from './core/PlatformBridge'
import { parseSettingsFromQuery } from './core/Settings'
import { findCourse } from './maps/Catalog'
import { findLevel } from './gameplay/Levels'
import { prepareCoast, releaseCoastImages } from './track/CoastMaps'
import { Hud } from './ui/Hud'
import { parseVehicleQuery } from './vehicle/Vehicles'
import { ensureCarTemplate, carTemplateStats } from './vehicle/GTAdapter'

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

  // ---------- 0. 设置与关卡（由 uni-app 游戏页通过 query 传入） ----------
  const params = new URLSearchParams(location.search)
  const settings = parseSettingsFromQuery(location.search)
  const level = findLevel(params.get('level'))
  const course=findCourse(level.id)
  if(course){
    const status=document.getElementById('boot-status')
    if(status)status.textContent='正在载入 '+level.name+' · '+course.zones[0].title
  }
  const vehicle = parseVehicleQuery(location.search)
  const bridge = createPlatformBridge()
  // 背景音乐默认开启；可用 ?music=0 单独关闭（设置页仍只有音效总开关）
  const sfx = new Sfx(settings.sound, params.get('music') !== '0')

  // ---------- 1. WebGL 能力检测 ----------
  const support = detectWebGLSupport()
  hud.setStatic(
    'webgl',
    support.webgl2 ? 'WebGL 2 可用' : support.webgl1 ? '仅 WebGL 1（不满足要求）' : '不可用',
    support.webgl2 ? 'ok' : 'fail'
  )
  hud.setStatic('three', 'r' + THREE.REVISION)
  hud.setStatic('env', `${envLabel()} · dpr ${(window.devicePixelRatio || 1).toFixed(2)}`)
  hud.setStatic('renderer', support.renderer, 'ok')
  hud.setStatic(
    'settings',
    `音效${settings.sound ? '开' : '关'} · 画质${settings.quality === 'high' ? '高' : settings.quality === 'medium' ? '中' : '低'} · 关卡 ${level.name}`
  )
  hud.setStatic(
    'car',
    `${vehicle.def.name} · 升级 引擎${vehicle.upgrades[0]} 极速${vehicle.upgrades[1]} 操控${vehicle.upgrades[2]} 制动${vehicle.upgrades[3]} · 极速 ${Math.round(vehicle.spec.maxSpeed * 3.6)} km/h`
  )
  // 宿主通道状态（真机验证 uni.postMessage 是否可用；独立打开 index.html 时正常显示无宿主）
  // App 端 window.plus 可能晚于脚本加载才注入（plusready），因此每次状态变化都重新读取
  const refreshHost = (): void => {
    const text = bridge.hasUni
      ? 'uni 通道 ✓'
      : bridge.hosted
        ? 'H5 iframe 通道 ✓（window.postMessage）'
        : bridge.hasAppWebview
          ? 'App web-view（uni SDK 未生效，走关闭兜底）'
          : '未见 uni 注入（独立页面）'
    hud.setStatic('host', text, bridge.hasUni ? 'ok' : 'warn')
  }
  refreshHost()
  window.addEventListener('plusready', refreshHost)
  document.addEventListener('UniAppJSBridgeReady', refreshHost)

  // 诊断基础数据：随运行快照一起写入 #diag-json
  const diagBase: Record<string, unknown> = {
    stage: 'bootstrap',
    appVersion: '0.8.0',
    three: THREE.REVISION,
    protocol: location.protocol,
    href: location.href,
    userAgent: navigator.userAgent,
    webgl: support,
    glRenderer: support.renderer,
    settings,
    level: { id: level.id, index: level.index, name: level.name },
    vehicle: {
      carId: vehicle.carId,
      name: vehicle.def.name,
      upgrades: vehicle.upgrades,
      maxSpeedKmh: Math.round(vehicle.spec.maxSpeed * 36) / 10
    },
    host: {
      get hasUni() {
        return bridge.hasUni
      },
      get hosted() {
        return bridge.hosted
      },
      get appWebview() {
        return bridge.hasAppWebview
      }
    }
  }

  if (!support.webgl2) {
    const message =
      '未检测到 WebGL 2。Three.js r' + THREE.REVISION + ' 需要 WebGL 2，请升级 Android System WebView 或更换设备。'
    hud.showBootError(message)
    hud.writeDiag({ ...diagBase, ok: false, stage: 'webgl-detect', error: message })
    return
  }

  // ER-008 GT must be ready before constructing a race.
  try {
    await ensureCarTemplate()
    const carStats = carTemplateStats()
    if (carStats) diagBase.carModel = carStats
  } catch (err) {
    const message=err instanceof Error ? err.message : String(err)
    hud.showBootError('赛车资源加载失败 · '+message)
    hud.writeDiag({ ...diagBase, ok:false, stage:'vehicle-load', carModelError:message })
    return
  }
  const carStatsNow = carTemplateStats()
  if (carStatsNow) hud.setStatic('carModel', `ER-008 GT · ${carStatsNow.triangles} 三角面 · ${carStatsNow.parseMs} ms · ${carStatsNow.batches} 网格 · CC BY 4.0`, 'ok')

  // ---------- 3. 初始化渲染器与赛车场景 ----------
  let app: GameApp
  try {
    if (level.kind === 'coast'||course) diagBase.coastMaps = await prepareCoast(settings.quality)
    const container = document.getElementById('game-root')
    if (!container) throw new Error('缺少 #game-root 容器节点')
    app = new GameApp(container, hud, diagBase, { settings, level, bridge, sfx, vehicle })
    app.start()
    releaseCoastImages()
  } catch (err) {
    releaseCoastImages()
    const message = err instanceof Error ? err.message : String(err)
    hud.showBootError('引擎初始化失败：' + message)
    hud.writeDiag({ ...diagBase, ok: false, stage: 'engine-init', error: message })
    return
  }

  hud.markReady()
  diagBase.ok = true
  diagBase.stage = 'running'
  hud.writeDiag(diagBase)
  // 自动化验证调试钩子：仅在链接带 ?debug=1 时暴露（正常游玩不受影响）
  if (params.get('debug') === '1') {
    const debugApi = {
      teleport: (s: number, d = 0, speedKmh = 0) => app.debugTeleport(s, d, speedKmh),
      forceFinish: () => app.debugForceFinish(),
      probe: (s: number, d = 0) => app.debugProbe(s, d),
      snapshot: () => app.getDebugSnapshot()
    }
    ;(window as unknown as { __ER_DEBUG__?: typeof debugApi }).__ER_DEBUG__ = debugApi
  }
  console.log('[engine] ExtremeRush ER-008 GT ready')
}

bootstrap().catch((err) => {
  // 兜底：任何未预料的异常也要让用户看到原因
  const message = err instanceof Error ? err.message : String(err)
  const win = window as Window & { __erBootFail?: (m: string) => void }
  if (win.__erBootFail) win.__erBootFail('运行错误：' + message)
  console.error('[engine] 启动异常', err)
})
