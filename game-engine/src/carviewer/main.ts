// ER-008-CAR：独立车辆审核展示页（studio 模式）
// 仅展示车辆本身：固定机位多角度（正面 / 前左 45 / 前右 45 / 左右侧 / 后面 / 后左 45 / 后右 45 / 车顶 / 轮毂特写 / 尾翼细节）
// + 多车漆色板（金属橙 / 深空灰 / 冰川银 / 赤焰红 / 苍蓝）+ 拖拽自由旋转 + 实时渲染统计。
// 不接入游戏流程；供车辆外观审核使用（实际 Three.js 渲染，非效果图）。
import { Showroom } from '../showroom/Showroom'
import { ensureCarTemplate, carTemplateStats } from '../vehicle/CarGltf'
import { accentForPaint } from '../vehicle/CarModel'
import type { CarDef } from '../vehicle/Vehicles'

const UPGRADE_BASE = { maxSpeed: 56, accel: 15.5, brakeDecel: 32, maxLatAccel: 18, steerFalloff: 0.042 }

const PAINTS: Array<{ id: string; name: string; color: number }> = [
  { id: 'orange', name: '金属橙', color: 0xff5a1f },
  { id: 'graphite', name: '深空灰', color: 0x2c3138 },
  { id: 'silver', name: '冰川银', color: 0xcfd6de },
  { id: 'red', name: '赤焰红', color: 0xe0243c },
  { id: 'blue', name: '苍蓝', color: 0x2f8cff }
]

const VIEWS: Array<{ id: string; name: string; en: string; args: [number, number, number, number, number, number] }> = [
  { id: 'front', name: '正面', en: 'FRONT', args: [0, 7, 1.0, 0, 0.5, 0] },
  { id: 'frontleft', name: '前左 45°', en: 'FRONT L', args: [38, 10, 1.0, 0, 0.5, 0] },
  { id: 'frontright', name: '前右 45°', en: 'FRONT R', args: [-38, 10, 1.0, 0, 0.5, 0] },
  { id: 'left', name: '左侧面', en: 'LEFT', args: [90, 5, 1.02, 0, 0.52, 0] },
  { id: 'right', name: '右侧面', en: 'RIGHT', args: [-90, 5, 1.02, 0, 0.52, 0] },
  { id: 'rear', name: '后面', en: 'REAR', args: [180, 8, 1.0, 0, 0.52, 0] },
  { id: 'rearleft', name: '后左 45°', en: 'REAR L', args: [142, 11, 1.0, 0, 0.52, 0] },
  { id: 'rearright', name: '后右 45°', en: 'REAR R', args: [-142, 11, 1.0, 0, 0.52, 0] },
  { id: 'roof', name: '车顶', en: 'TOP', args: [18, 56, 1.05, 0, 0.45, 0] },
  { id: 'wheel', name: '轮毂特写', en: 'WHEEL', args: [58, 5, 0.66, 0.86, 0.42, 1.36] },
  { id: 'wing', name: '尾翼细节', en: 'WING', args: [158, 16, 0.56, 0.05, 0.95, -1.85] }
]

function $(id: string): HTMLElement {
  const el = document.getElementById(id)
  if (!el) throw new Error('missing #' + id)
  return el
}

function carDef(paint: { id: string; color: number }): CarDef {
  return { id: 'review-' + paint.id, name: paint.id, tag: '', desc: '', price: 0, color: paint.color, base: UPGRADE_BASE }
}

async function bootstrap(): Promise<void> {
  const stage = $('stage')
  let showroom: Showroom
  try {
    $('boot').innerHTML = '<b>加载 CarConcept 超跑模型…</b><span>Khronos glTF-Sample-Assets · CC-BY 4.0</span>'
    await ensureCarTemplate()
    showroom = new Showroom(stage, 'studio')
  } catch (err) {
    const boot = $('boot')
    boot.classList.add('error')
    boot.innerHTML = '<b>3D 展厅初始化失败</b>' + (err instanceof Error ? err.message : String(err))
    return
  }
  $('boot').classList.add('hidden')

  let paint = PAINTS[0]
  let view = VIEWS[1]
  showroom.setCar(carDef(paint), false)
  showroom.setViewPreset(...view.args)

  const toast = (text: string): void => {
    const el = $('toast')
    el.textContent = text
    el.classList.add('show')
    window.setTimeout(() => el.classList.remove('show'), 1300)
  }

  const renderViews = (): void => {
    const box = $('view-list')
    box.innerHTML = ''
    for (const v of VIEWS) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'view-btn' + (v.id === view.id ? ' active' : '')
      b.dataset.view = v.id
      b.innerHTML = `<b>${v.name}</b><span>${v.en}</span>`
      b.addEventListener('click', () => setView(v.id))
      box.appendChild(b)
    }
  }
  const renderPaints = (): void => {
    const box = $('paint-list')
    box.innerHTML = ''
    for (const p of PAINTS) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'paint-btn' + (p.id === paint.id ? ' active' : '')
      b.dataset.paint = p.id
      b.innerHTML = `<i style="background:#${p.color.toString(16).padStart(6, '0')}"></i><span>${p.name}</span>`
      b.addEventListener('click', () => setPaint(p.id))
      box.appendChild(b)
    }
  }
  const setView = (id: string): void => {
    const v = VIEWS.find((x) => x.id === id)
    if (!v) return
    view = v
    showroom.setViewPreset(...v.args)
    renderViews()
    writeDiag()
  }
  const setPaint = (id: string): void => {
    const p = PAINTS.find((x) => x.id === id)
    if (!p) return
    paint = p
    showroom.setCar(carDef(p), false)
    renderPaints()
    writeDiag()
    toast(`车漆：${p.name}`)
  }
  const collectInfo = (): {
    paint: string
    view: string
    stats: ReturnType<Showroom['getStats']>
    detail: Record<string, number>
    model: Record<string, number | string> | null
    accent: number
    color: number
  } => ({
    paint: paint.id,
    view: view.id,
    stats: showroom.getStats(),
    detail: showroom.getCarDetail(),
    model: carTemplateStats(),
    accent: accentForPaint(paint.color),
    color: paint.color
  })
  const writeDiag = (): void => {
    const el = document.getElementById('diag-json')
    if (!el) return
    try {
      const info = collectInfo()
      el.textContent = JSON.stringify(info)
      $('stat-tri').textContent = String(info.detail.carTriangles)
      $('stat-mat').textContent = String(info.detail.carMaterials)
      $('stat-fps').textContent = String(info.stats.fps)
      $('stat-call').textContent = String(info.stats.drawCalls)
      $('car-info').textContent = `车漆 ${paint.name} · 视角 ${view.name} · 拖拽画面可自由旋转观察`
    } catch {
      // ignore
    }
  }

  let dragging = false
  let lastX = 0
  stage.addEventListener('pointerdown', (e) => {
    dragging = true
    lastX = e.clientX
    showroom.setAutoRotate(false)
    try {
      stage.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
  })
  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return
    showroom.addYaw((e.clientX - lastX) * 0.0085)
    lastX = e.clientX
  })
  const end = (): void => {
    dragging = false
  }
  stage.addEventListener('pointerup', end)
  stage.addEventListener('pointercancel', end)

  renderViews()
  renderPaints()
  window.setInterval(writeDiag, 500)
  writeDiag()
  ;(window as unknown as { __CARVIEW_DEBUG__?: unknown }).__CARVIEW_DEBUG__ = {
    setView,
    setPaint,
    info: collectInfo,
    stats: () => showroom.getStats(),
    detail: () => showroom.getCarDetail()
  }
  window.addEventListener('pagehide', () => showroom.dispose())
}

bootstrap().catch((err) => {
  const boot = document.getElementById('boot')
  if (boot) {
    boot.classList.remove('hidden')
    boot.classList.add('error')
    boot.innerHTML = '<b>车辆展示启动失败</b>' + (err instanceof Error ? err.message : String(err))
  }
})
