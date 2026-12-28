// ER-008 样板 A 入口：3D 主菜单 / 3D 车库（showroom.html 的控制器）
// - 解析宿主传入的 query：mode=menu|garage、p=进度 JSON、b=各关最佳 JSON
// - 用 Showroom 渲染 3D 展厅与当前车辆；DOM 面板负责菜单、车辆列表、性能改装
// - 所有改动通过 createPlatformBridge().post('progress', { progress }) 回传宿主保存；
//   页面跳转通过 post('navigate', { to }) 交给 uni-app 宿主（App: uni.postMessage / H5: parent.postMessage）。
// - 对外暴露 window.__SHOWROOM_DEBUG__.info() 供自动化验证读取真实渲染统计（drawCalls / triangles / fps / carId / yaw）。
import { Showroom } from './Showroom'
import { ensureCarTemplate } from '../vehicle/GTAdapter'
import { createPlatformBridge } from '../core/PlatformBridge'
import { formatTime } from '../core/Settings'
import {
  CARS,
  UPGRADE_COSTS,
  UPGRADE_KEYS,
  UPGRADE_MAX,
  buildVehicleSpec,
  type CarDef
} from '../vehicle/Vehicles'

interface ClearedRec {
  rank: string | null
  time: number | null
  clears: number
}

interface Progress {
  coins: number
  cars: string[]
  car: string
  upg: Record<string, number[]>
  cleared: Record<string, ClearedRec>
}

const LEVEL_IDS = ['coast-straight', 'stunt-skyway', 'obstacle-foundry', 'highway-riviera', 'physics-canyon']
const UPGRADE_INFO: Array<{ key: string; name: string; desc: string }> = [
  { key: 'engine', name: '引擎', desc: '加速 +7% / 级' },
  { key: 'speed', name: '极速', desc: '极速 +2.5% / 级' },
  { key: 'grip', name: '操控', desc: '抓地 +6% / 级，高速转向更灵' },
  { key: 'brake', name: '制动', desc: '刹车 +7% / 级' }
]

const bridge = createPlatformBridge()

function clampUpg(v: unknown): number {
  const n = Number(v)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(UPGRADE_MAX, Math.floor(n)))
}

function defaultProgress(): Progress {
  return { coins: 0, cars: ['starter'], car: 'starter', upg: { starter: [0, 0, 0, 0] }, cleared: {} }
}

function sanitize(raw: unknown): Progress {
  const p = defaultProgress()
  if (!raw || typeof raw !== 'object') return p
  const r = raw as Partial<Progress>
  p.coins = Math.max(0, Math.floor(Number(r.coins) || 0))
  if (Array.isArray(r.cars)) {
    p.cars = ['starter']
    for (const id of r.cars) {
      if (CARS.some((c) => c.id === id) && !p.cars.includes(id)) p.cars.push(id)
    }
  }
  p.car = CARS.some((c) => c.id === r.car) && p.cars.includes(r.car as string) ? (r.car as string) : 'starter'
  p.upg = {}
  for (const c of CARS) {
    if (!p.cars.includes(c.id)) continue
    const arr = r.upg && Array.isArray(r.upg[c.id]) ? (r.upg[c.id] as unknown[]) : []
    p.upg[c.id] = [0, 1, 2, 3].map((i) => clampUpg(arr[i]))
  }
  if (r.cleared && typeof r.cleared === 'object') {
    for (const id of LEVEL_IDS) {
      const rec = r.cleared[id]
      if (!rec || typeof rec !== 'object') continue
      p.cleared[id] = {
        rank: ['S', 'A', 'B', 'C'].includes(String(rec.rank)) ? rec.rank : null,
        time: Number(rec.time) > 0 ? Number(rec.time) : null,
        clears: Math.max(0, Math.floor(Number(rec.clears) || 0))
      }
    }
  }
  return p
}

function carById(id: string): CarDef {
  return CARS.find((c) => c.id === id) ?? CARS[0]
}

function cssColor(hex: number): string {
  return '#' + hex.toString(16).padStart(6, '0')
}

function fmtTime(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '--'
  return formatTime(seconds)
}

function specNumbers(carId: string, upg: number[]): { kmh: number; s100: number; grip: number; brake: number } {
  const spec = buildVehicleSpec(carId, upg)
  const v100 = 100 / 3.6
  const ratio = Math.min(0.98, v100 / spec.maxSpeed)
  const s100 = (-spec.maxSpeed / spec.accel) * Math.log(1 - ratio)
  return {
    kmh: Math.round(spec.maxSpeed * 3.6),
    s100: Math.round(s100 * 100) / 100,
    grip: Math.round(spec.maxLatAccel * 10) / 10,
    brake: Math.round(spec.brakeDecel * 10) / 10
  }
}

/** 升级下一级花费（满级返回 null） */
function nextCost(level: number): number | null {
  const lvl = clampUpg(level)
  return lvl >= UPGRADE_MAX ? null : UPGRADE_COSTS[lvl]
}

function $(id: string): HTMLElement {
  const el = document.getElementById(id)
  if (!el) throw new Error('缺少界面元素 #' + id)
  return el
}

async function bootstrap(): Promise<void> {
  const params = new URLSearchParams(location.search)
  const mode: 'menu' | 'garage' = params.get('mode') === 'garage' ? 'garage' : 'menu'
  let progress: Progress = defaultProgress()
  let best: Record<string, number> = {}
  try {
    if (params.get('p')) progress = sanitize(JSON.parse(params.get('p') || ''))
  } catch (err) {
    console.warn('[showroom] 进度参数解析失败，使用默认进度', err)
  }
  try {
    if (params.get('b')) {
      const raw = JSON.parse(params.get('b') || '{}') as Record<string, unknown>
      for (const k of Object.keys(raw)) {
        const v = Number(raw[k])
        if (Number.isFinite(v) && v > 0) best[k] = v
      }
    }
  } catch (err) {
    console.warn('[showroom] 最佳成绩参数解析失败', err)
  }

  const container = $('stage')
  let showroom: Showroom
  try {
    // Load the same GT as the race before enabling vehicle selection.
    await ensureCarTemplate()
    showroom = new Showroom(container, mode)
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    const boot = $('boot')
    boot.classList.add('error')
    boot.textContent = '3D 展厅初始化失败 · ' + msg
    return
  }
  ;($('boot') as HTMLElement).classList.add('hidden')
  document.body.dataset.mode = mode
  $('menu-ui').classList.toggle('hidden', mode !== 'menu')
  $('garage-ui').classList.toggle('hidden', mode !== 'garage')

  /** 车库中正在预览的车辆（可以不是当前出战车）；主菜单 = 当前出战车 */
  let previewId = progress.car
  const spin = $('spin')
  const setRotation = (on:boolean) => {
    showroom.setAutoRotate(on)
    spin.setAttribute('aria-pressed', String(on))
  }
  spin.addEventListener('click', () => setRotation(spin.getAttribute('aria-pressed') !== 'true'))

  const toast = (text: string): void => {
    const el = $('toast')
    el.textContent = text
    el.classList.add('show')
    window.clearTimeout((toast as unknown as { _t?: number })._t)
    ;(toast as unknown as { _t?: number })._t = window.setTimeout(() => el.classList.remove('show'), 1500)
  }

  const persist = (): void => {
    bridge.post('progress', { progress })
    writeDiag()
  }

  const sync3D = (animate = true): void => {
    showroom.setCar(carById(previewId), animate)
  }

  // ---------------- 渲染：顶部 / 主菜单 ----------------
  const renderTop = (): void => {
    $('coins').textContent = String(progress.coins)
    $('carChip').textContent = carById(progress.car).name
    $('plate-name').textContent = carById(progress.car).name
    const sp = specNumbers(progress.car, progress.upg[progress.car] ?? [0, 0, 0, 0])
    $('plate-tag').textContent = `${carById(progress.car).tag} · 极速 ${sp.kmh} km/h · 0-100 ${sp.s100}s`
    $('best-time').textContent = fmtTime(best['coast-straight'])
    // 关卡进度点
    const dots = $('level-dots')
    dots.innerHTML = ''
    for (let i = 0; i < LEVEL_IDS.length; i++) {
      const el = document.createElement('i')
      if (progress.cleared[LEVEL_IDS[i]]) el.classList.add('done')
      dots.appendChild(el)
    }
    $('clear-count').textContent = LEVEL_IDS.filter(id => progress.cleared[id]).length + ' / ' + LEVEL_IDS.length
    // 主菜单车辆切换（只在已拥有车辆间循环）
    const owned = CARS.filter((c) => progress.cars.includes(c.id))
    const idx = Math.max(0, owned.findIndex((c) => c.id === progress.car))
    $('plate-nav').hidden = owned.length <= 1
    document.body.classList.toggle('multi-car', owned.length > 1)
    $('plate-index').textContent = `${idx + 1} / ${owned.length}`
  }

  // ---------------- 渲染：车库 ----------------
  const renderGarage = (): void => {
    const list = $('car-list')
    list.innerHTML = ''
    for (const c of CARS) {
      const owned = progress.cars.includes(c.id)
      const equipped = c.id === progress.car
      const card = document.createElement('div')
      card.className = 'car-card' + (c.id === previewId ? ' preview' : '') + (equipped ? ' current' : '') + (owned ? '' : ' locked')
      card.dataset.car = c.id
      card.tabIndex = 0
      card.setAttribute('aria-label','预览' + c.name)
      card.addEventListener('keydown', ev => {
        if (ev.target===card && (ev.key==='Enter'||ev.key===' ')) { ev.preventDefault(); card.click() }
      })
      const head = document.createElement('div')
      head.className = 'cc-head'
      const sw = document.createElement('span')
      sw.className = 'cc-swatch'
      sw.style.background = `linear-gradient(160deg, ${cssColor(c.color)}, rgba(0,0,0,0.55))`
      const nm = document.createElement('span')
      nm.className = 'cc-name'
      nm.textContent = c.name
      const tg = document.createElement('span')
      tg.className = 'cc-tag'
      tg.textContent = c.tag
      head.append(sw, nm, tg)
      card.appendChild(head)

      const sub = document.createElement('div')
      sub.className = 'cc-sub'
      const st = document.createElement('span')
      st.className = 'cc-state' + (owned ? ' owned' : '')
      st.textContent = equipped ? '出战中' : owned ? '已拥有' : `未解锁`
      sub.appendChild(st)
      const act = document.createElement('button')
      act.type = 'button'
      act.className = 'cc-act'
      act.dataset.action = equipped ? 'equipped' : owned ? 'select' : 'buy'
      act.dataset.car = c.id
      if (equipped) {
        act.classList.add('current')
        act.textContent = '出战中'
      } else if (owned) {
        act.classList.add('ghost')
        act.textContent = '设为出战'
      } else {
        act.textContent = `购买 ${c.price}`
      }
      sub.appendChild(act)
      card.appendChild(sub)
      card.addEventListener('click', (e) => {
        const target = e.target as HTMLElement
        if (target.closest('button')) return
        previewId = c.id
        sync3D(true)
        renderGarage()
        writeDiag()
      })
      list.appendChild(card)
    }

    // 性能面板（基于预览车）
    const def = carById(previewId)
    $('preview-name').textContent = def.name
    $('preview-class').textContent = def.tag
    const owned = progress.cars.includes(previewId)
    const levels = progress.upg[previewId] ?? [0, 0, 0, 0]
    const sp = specNumbers(previewId, levels)
    const baseSp = specNumbers(previewId, [0, 0, 0, 0])
    const strip = $('spec-strip')
    strip.innerHTML = ''
    const cells: Array<[string, string, string, number]> = [
      ['极速', `${sp.kmh}`, 'km/h', sp.kmh / 280],
      ['0-100', `${sp.s100}`, 's', Math.max(0.05, (4.5 - sp.s100) / 3.2)],
      ['操控', `${sp.grip}`, 'm/s²', sp.grip / 26],
      ['制动', `${sp.brake}`, 'm/s²', sp.brake / 42]
    ]
    for (const [label, value, unit, bar] of cells) {
      const cell = document.createElement('div')
      cell.className = 'spec-cell'
      const s = document.createElement('span')
      s.textContent = label
      const b = document.createElement('b')
      b.textContent = label === '0-100' ? `${value}s` : value
      if (value !== String(Object.values(baseSp)[cells.findIndex((c) => c[0] === label)])) b.classList.add('up')
      const barEl = document.createElement('i')
      barEl.style.setProperty('--w', `${Math.max(6, Math.min(100, Math.round(bar * 100)))}%`)
      cell.append(s, b, barEl)
      cell.title = unit
      strip.appendChild(cell)
    }

    const upgList = $('upg-list')
    upgList.innerHTML = ''
    UPGRADE_INFO.forEach((info, idx) => {
      const lvl = clampUpg(levels[idx])
      const cost = nextCost(lvl)
      const row = document.createElement('div')
      row.className = 'upg-row'
      row.dataset.upg = info.key
      const infoBox = document.createElement('div')
      infoBox.className = 'upg-info'
      const name = document.createElement('div')
      name.className = 'upg-name'
      name.textContent = `${info.name} · Lv.${lvl}`
      const desc = document.createElement('div')
      desc.className = 'upg-desc'
      desc.textContent = info.desc
      const pips = document.createElement('div')
      pips.className = 'pips'
      for (let i = 0; i < UPGRADE_MAX; i++) {
        const pip = document.createElement('i')
        if (i < lvl) pip.classList.add('on')
        pips.appendChild(pip)
      }
      infoBox.append(name, desc, pips)
      row.appendChild(infoBox)

      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'upg-btn'
      btn.dataset.action = 'upgrade'
      btn.dataset.upg = info.key
      if (!owned) {
        btn.classList.add('disabled')
        btn.textContent = '未拥有'
      } else if (cost === null) {
        btn.classList.add('maxed')
        btn.textContent = '已满级'
      } else if (progress.coins < cost) {
        btn.classList.add('disabled')
        btn.innerHTML = `${cost} 金币<small>金币不足</small>`
      } else {
        btn.innerHTML = `升级<small>${cost} 金币</small>`
      }
      btn.title = info.desc
      btn.setAttribute('aria-label', info.name + '升级 · ' + (cost === null ? '已满级' : cost + '金币'))
      row.appendChild(btn)
      upgList.appendChild(row)
    })

    // 底部操作按钮
    const equipped = previewId === progress.car
    const btnBuy = $('btn-buy') as HTMLButtonElement
    const btnSelect = $('btn-select') as HTMLButtonElement
    btnBuy.hidden = owned
    btnSelect.hidden = !owned || equipped
    if (!owned) {
      btnBuy.textContent = `购买 ${def.name} · ${def.price} 金币`
      btnBuy.disabled = progress.coins < def.price
      if (btnBuy.disabled) btnBuy.textContent = `购买 ${def.price} · 还差 ${def.price - progress.coins} 金币`
    }
    btnSelect.textContent = `设为出战 · ${def.name}`
    $('g-tip').textContent = owned
      ? equipped
        ? '出战中 · 改装将在下一场赛事生效'
        : '已拥有 · 可设为出战车辆'
      : progress.coins < def.price ? `还差 ${def.price - progress.coins} 金币` : '购买后自动设为出战车辆'
  }

  const renderAll = (): void => {
    renderTop()
    if (mode === 'garage') renderGarage()
    writeDiag()
  }

  // ---------------- 行为 ----------------
  const save = (): void => {
    persist()
  }

  const selectCar = (id: string): void => {
    if (!progress.cars.includes(id)) return
    progress.car = id
    previewId = id
    sync3D(true)
    save()
    renderAll()
    toast(`已切换出战车辆：${carById(id).name}`)
  }

  const buyCar = (id: string): void => {
    const def = carById(id)
    if (progress.cars.includes(id)) return
    if (progress.coins < def.price) {
      toast(`金币不足（还差 ${def.price - progress.coins} 金币）`)
      return
    }
    progress.coins -= def.price
    progress.cars.push(id)
    progress.upg[id] = [0, 0, 0, 0]
    progress.car = id
    previewId = id
    sync3D(true)
    save()
    renderAll()
    toast(`购买成功：${def.name} 已加入车库并设为出战`)
  }

  const upgradeCar = (id: string, key: string): void => {
    if (!progress.cars.includes(id)) {
      toast('尚未拥有该车辆，无法改装')
      return
    }
    const idx = UPGRADE_KEYS.indexOf(key as (typeof UPGRADE_KEYS)[number])
    if (idx < 0) return
    const levels = progress.upg[id] ?? (progress.upg[id] = [0, 0, 0, 0])
    const lvl = clampUpg(levels[idx])
    const cost = nextCost(lvl)
    if (cost === null) return
    if (progress.coins < cost) {
      toast(`金币不足（还差 ${cost - progress.coins} 金币）`)
      return
    }
    progress.coins -= cost
    levels[idx] = lvl + 1
    save()
    renderAll()
    const sp = specNumbers(id, levels)
    toast(`${UPGRADE_INFO[idx].name} 升级到 Lv.${lvl + 1} · 极速 ${sp.kmh} km/h`)
  }

  const navigate = (to: string): void => {
    // A uni-app page retained underneath a route may stay visible to the document API.
    setRotation(false)
    bridge.post('navigate', { to })
  }

  // ---------------- 事件绑定 ----------------
  if (mode === 'menu') {
    $('btn-start').addEventListener('click', () => navigate('levels'))
    $('btn-garage').addEventListener('click', () => navigate('garage'))
    $('btn-settings').addEventListener('click', () => navigate('settings'))
    const stepCar = (dir: number): void => {
      const owned = CARS.filter((c) => progress.cars.includes(c.id))
      const cur = Math.max(0, owned.findIndex((c) => c.id === progress.car))
      const next = owned[(cur + dir + owned.length) % owned.length]
      if (next.id !== progress.car) selectCar(next.id)
    }
    $('btn-prev-car').addEventListener('click', () => stepCar(-1))
    $('btn-next-car').addEventListener('click', () => stepCar(1))
  } else {
    $('btn-back').addEventListener('click', () => navigate('back'))
    $('car-list').addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null
      if (!btn) return
      const id = btn.dataset.car || ''
      const action = btn.dataset.action
      e.stopPropagation()
      if (action === 'buy') buyCar(id)
      else if (action === 'select') selectCar(id)
    })
    $('upg-list').addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null
      if (!btn || btn.dataset.action !== 'upgrade') return
      upgradeCar(previewId, btn.dataset.upg || '')
    })
    $('btn-buy').addEventListener('click', () => buyCar(previewId))
    $('btn-select').addEventListener('click', () => selectCar(previewId))
  }

  // ---------------- 拖拽旋转 ----------------
  const stage = container
  let dragging = false
  let lastX = 0
  stage.addEventListener('pointerdown', (e) => {
    dragging = true
    lastX = e.clientX
    showroom.setDragging(true)
    setRotation(false)
    try {
      stage.setPointerCapture(e.pointerId)
    } catch {
      // 部分 WebView 不支持 pointer capture，忽略
    }
  })
  stage.addEventListener('pointermove', (e) => {
    if (!dragging) return
    const dx = e.clientX - lastX
    lastX = e.clientX
    showroom.addYaw(dx * 0.0085)
  })
  const endDrag = (): void => {
    if (!dragging) return
    dragging = false
    showroom.setDragging(false)
    // A manual inspection stays put until the player requests a new rotation.
  }
  stage.addEventListener('pointerup', endDrag)
  stage.addEventListener('pointercancel', endDrag)
  stage.addEventListener('pointerleave', endDrag)

  // ---------------- 诊断 / 调试接口 ----------------
  const writeDiag = (): void => {
    const el = document.getElementById('diag-json')
    if (!el) return
    try {
      el.textContent = JSON.stringify({
        ok: true,
        stage: 'showroom',
        mode,
        previewId,
        progress,
        stats: showroom.getStats(),
        host: { hosted: bridge.hosted, hasUni: bridge.hasUni }
      })
    } catch {
      // 忽略序列化异常
    }
  }
  ;(window as unknown as { __SHOWROOM_DEBUG__?: unknown }).__SHOWROOM_DEBUG__ = {
    info: () => ({
      mode,
      previewId,
      equipped: progress.car,
      coins: progress.coins,
      cars: progress.cars.slice(),
      upg: JSON.parse(JSON.stringify(progress.upg)),
      stats: showroom.getStats(),
      model: showroom.carModel?.inspect()
    }),
    setYaw: (y: number) => {
      setRotation(false)
      showroom.addYaw(y - showroom.getStats().yaw)
    }
  }
  window.setInterval(writeDiag, 1000)

  // 初始化 3D 车辆与界面
  sync3D(false)
  renderAll()
  window.addEventListener('pagehide', () => showroom.dispose())
}

bootstrap().catch((err) => {
  const msg = err instanceof Error ? err.message : String(err)
  const boot = document.getElementById('boot')
  if (boot) {
    boot.classList.remove('hidden')
    boot.classList.add('error')
    boot.textContent = '展厅启动失败 · ' + msg
  }
  console.error('[showroom] 启动异常', err)
})
