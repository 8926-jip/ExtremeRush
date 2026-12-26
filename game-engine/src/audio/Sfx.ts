// 阶段 6 程序化音频（Web Audio API）：不加载任何音频文件，全部由振荡器、噪声与滤波器实时合成，
// 因此没有音频素材版权问题，也不增加 APK 体积。
//
// 浏览器与 Android WebView 要求音频必须由用户手势触发后才能真正发声：
// 引擎在首次 pointerdown / keydown 时调用 unlock() 创建 AudioContext；
// 在此之前所有音效调用安全地静默跳过，不会报错。
//
// 音景结构（全部汇入 master → 动态压缩器 → 输出，避免叠加削波）：
//   - 引擎声：三振荡器（锯齿 + 低八度方波 + 高八度三角）+ 低通滤波，带 5 挡模拟换挡（转速回落）；
//   - 风噪 / 路噪：循环白噪声经低通滤波，随速度平方增大；
//   - 漂移胎噪：循环白噪声经高 Q 带通，漂移时渐入；
//   - 背景音乐（可选，默认开，?music=0 关闭）：程序化合成器循环（底鼓 / 贝斯 / 琶音 / 铺底 / 镲），
//     全部为本项目原创旋律与音色，不采样任何第三方音乐；
//   - 事件音效：倒计时、检查点、冲线、失败、撞墙刮擦、重击、巨锤金属撞击、金币、UI。
//
// 注意：背景音乐只是低音量氛围层，不进入设置页（设置页仍只有音效总开关与画质），
// 关闭音效总开关时全部静音。

type AudioCtxCtor = new () => AudioContext

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

export interface SfxStatus {
  enabled: boolean
  /** 'disabled' | 'locked'（等待首次手势）| 'suspended' | 'running' | 'unsupported' */
  state: string
  music: boolean
}

const GEARS = 5

export class Sfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private compressor: DynamicsCompressorNode | null = null

  // 引擎
  private engineOsc: OscillatorNode | null = null
  private engineSub: OscillatorNode | null = null
  private engineTop: OscillatorNode | null = null
  private engineFilter: BiquadFilterNode | null = null
  private engineGain: GainNode | null = null

  // 风噪 / 漂移
  private windSrc: AudioBufferSourceNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private windGain: GainNode | null = null
  private driftSrc: AudioBufferSourceNode | null = null
  private driftFilter: BiquadFilterNode | null = null
  private driftGain: GainNode | null = null

  // 背景音乐
  private musicGain: GainNode | null = null
  private musicTimer: number | null = null
  private musicNextTime = 0
  private musicStep = 0
  private musicWanted = false
  private readonly musicEnabled: boolean

  private noiseBuffer: AudioBuffer | null = null

  private enabled: boolean
  private unsupported = false
  private disposed = false
  private paused = false
  private lastFreq = -1
  private lastGain = -1
  private lastThrottle = false
  private lastActive = false
  private lastWind = -1
  private lastDrift = -1

  constructor(enabled: boolean, musicEnabled = true) {
    this.enabled = enabled
    this.musicEnabled = musicEnabled
  }

  /** 用户手势时调用：首次调用创建音频图，此后仅在挂起时尝试恢复 */
  unlock(): void {
    if (this.disposed || !this.enabled) return
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined)
      }
      return
    }
    const win = window as Window & { webkitAudioContext?: AudioCtxCtor }
    const Ctor: AudioCtxCtor | undefined = window.AudioContext || win.webkitAudioContext
    if (!Ctor) {
      this.unsupported = true
      return
    }
    try {
      const ctx = new Ctor()

      // 主通道：master → compressor → 输出
      const master = ctx.createGain()
      master.gain.value = 0.9
      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -14
      compressor.knee.value = 18
      compressor.ratio.value = 5
      compressor.attack.value = 0.004
      compressor.release.value = 0.18
      master.connect(compressor)
      compressor.connect(ctx.destination)

      // 循环噪声缓冲（风噪 / 胎噪 / 撞击 / 音乐镲片共用；2 秒白噪声）
      const noiseLen = Math.floor(ctx.sampleRate * 2)
      const noise = ctx.createBuffer(1, noiseLen, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1

      // ---------- 引擎声 ----------
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = 46
      const sub = ctx.createOscillator()
      sub.type = 'square'
      sub.frequency.value = 23
      const top = ctx.createOscillator()
      top.type = 'triangle'
      top.frequency.value = 92
      const topGain = ctx.createGain()
      topGain.gain.value = 0.18
      const subGain = ctx.createGain()
      subGain.gain.value = 0.32
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 520
      filter.Q.value = 0.9
      const engineGain = ctx.createGain()
      engineGain.gain.value = 0
      osc.connect(filter)
      sub.connect(subGain)
      subGain.connect(filter)
      top.connect(topGain)
      topGain.connect(filter)
      filter.connect(engineGain)
      engineGain.connect(master)
      osc.start()
      sub.start()
      top.start()

      // ---------- 风噪（随速度增强） ----------
      const windSrc = ctx.createBufferSource()
      windSrc.buffer = noise
      windSrc.loop = true
      const windFilter = ctx.createBiquadFilter()
      windFilter.type = 'lowpass'
      windFilter.frequency.value = 620
      windFilter.Q.value = 0.5
      const windGain = ctx.createGain()
      windGain.gain.value = 0
      windSrc.connect(windFilter)
      windFilter.connect(windGain)
      windGain.connect(master)
      windSrc.start()

      // ---------- 漂移胎噪（高 Q 带通噪声） ----------
      const driftSrc = ctx.createBufferSource()
      driftSrc.buffer = noise
      driftSrc.loop = true
      const driftFilter = ctx.createBiquadFilter()
      driftFilter.type = 'bandpass'
      driftFilter.frequency.value = 1750
      driftFilter.Q.value = 3.2
      const driftGain = ctx.createGain()
      driftGain.gain.value = 0
      driftSrc.connect(driftFilter)
      driftFilter.connect(driftGain)
      driftGain.connect(master)
      driftSrc.start()

      // ---------- 背景音乐总线 ----------
      const musicGain = ctx.createGain()
      musicGain.gain.value = 0
      musicGain.connect(master)

      this.ctx = ctx
      this.master = master
      this.compressor = compressor
      this.engineOsc = osc
      this.engineSub = sub
      this.engineTop = top
      this.engineFilter = filter
      this.engineGain = engineGain
      this.windSrc = windSrc
      this.windFilter = windFilter
      this.windGain = windGain
      this.driftSrc = driftSrc
      this.driftFilter = driftFilter
      this.driftGain = driftGain
      this.musicGain = musicGain
      this.noiseBuffer = noise

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined)
      }
      // 解锁前已经请求过音乐（极少数顺序问题）则此时补启动
      if (this.musicWanted) this.startMusic()
    } catch (err) {
      console.warn('[sfx] 音频初始化失败，本局静音运行', err)
      this.unsupported = true
      this.ctx = null
    }
  }

  /** 运行期切换音效开关（供设置 / 诊断使用） */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled
    if (!this.ctx || !this.master) return
    this.master.gain.setTargetAtTime(enabled ? 0.9 : 0, this.ctx.currentTime, 0.02)
    if (!enabled) this.stopMusic()
  }

  status(): SfxStatus {
    if (!this.enabled) return { enabled: false, state: 'disabled', music: false }
    if (this.unsupported) return { enabled: true, state: 'unsupported', music: false }
    if (!this.ctx) return { enabled: true, state: 'locked', music: false }
    return { enabled: true, state: this.ctx.state, music: this.musicTimer !== null && !this.paused }
  }

  /**
   * 引擎声随速度连续变调，并模拟 5 挡换挡（每挡内转速爬升、升挡时转速回落）。
   * @param speedRatio 0..1 速度占极速比例
   * @param throttle   是否踩油门（提高音量与音高）
   * @param active     是否在赛道上（暂停 / 结算时传 false 静音）
   */
  setEngine(speedRatio: number, throttle: boolean, active: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineSub || !this.engineTop || !this.engineFilter || !this.engineGain) return
    const r = clamp(speedRatio, 0, 1)
    const gearPos = r * GEARS
    const gear = Math.min(GEARS - 1, Math.floor(gearPos))
    const within = clamp(gearPos - gear, 0, 1)
    // 换挡后转速回落到较低区间再爬升（1 挡起步也有明显爬升感）
    const rpm = gear === 0 ? 0.12 + within * 0.88 : 0.36 + within * 0.64
    const freq = 44 + rpm * 108 + (throttle ? 9 : 0)
    const gain = active ? (throttle ? 0.085 : 0.045) + r * 0.045 : 0
    const filterHz = 420 + rpm * 1500 + (throttle ? 420 : 0)

    if (Math.abs(freq - this.lastFreq) > 1.2 || throttle !== this.lastThrottle || active !== this.lastActive) {
      this.lastFreq = freq
      this.lastThrottle = throttle
      this.lastActive = active
      const t = this.ctx.currentTime
      this.engineOsc.frequency.setTargetAtTime(freq, t, 0.045)
      this.engineSub.frequency.setTargetAtTime(freq * 0.5, t, 0.045)
      this.engineTop.frequency.setTargetAtTime(freq * 2, t, 0.05)
      this.engineFilter.frequency.setTargetAtTime(filterHz, t, 0.07)
    }
    if (Math.abs(gain - this.lastGain) > 0.004) {
      this.lastGain = gain
      this.engineGain.gain.setTargetAtTime(this.paused ? 0 : gain, this.ctx.currentTime, 0.07)
    }
    // 风噪：速度平方增强（只依赖速度，不随暂停变化 —— 暂停由 setPaused 统一压到 0）
    const wind = active && !this.paused ? r * r * 0.07 : 0
    if (Math.abs(wind - this.lastWind) > 0.004) {
      this.lastWind = wind
      this.windGain?.gain.setTargetAtTime(wind, this.ctx.currentTime, 0.09)
      this.windFilter?.frequency.setTargetAtTime(480 + r * 900, this.ctx.currentTime, 0.12)
    }
  }

  /** 漂移胎噪：active 时渐入，intensity 0..1 */
  setDrift(active: boolean, intensity = 1): void {
    if (!this.ctx || !this.driftGain || !this.driftFilter) return
    const target = active && !this.paused ? 0.07 + clamp(intensity, 0, 1) * 0.06 : 0
    if (Math.abs(target - this.lastDrift) > 0.005) {
      this.lastDrift = target
      const t = this.ctx.currentTime
      this.driftGain.gain.setTargetAtTime(target, t, 0.05)
      this.driftFilter.frequency.setTargetAtTime(1500 + Math.random() * 500, t, 0.08)
    }
  }

  /** 暂停时压低音乐 / 风噪 / 胎噪（恢复时由 setEngine / setMusic 重新驱动） */
  setPaused(paused: boolean): void {
    this.paused = paused
    if (!this.ctx) return
    const t = this.ctx.currentTime
    if (paused) {
      this.musicGain?.gain.setTargetAtTime(0, t, 0.08)
      this.windGain?.gain.setTargetAtTime(0, t, 0.08)
      this.driftGain?.gain.setTargetAtTime(0, t, 0.08)
      this.engineGain?.gain.setTargetAtTime(0, t, 0.08)
      this.lastWind = -1
      this.lastDrift = -1
      this.lastGain = -1
    } else {
      this.musicNextTime = t + 0.1
      this.musicGain?.gain.setTargetAtTime(this.musicWanted && this.enabled ? MUSIC_LEVEL : 0, t, 0.2)
    }
  }

  /** 背景音乐开关（比赛阶段开启，结算 / 暂停 / 回主菜单关闭） */
  setMusic(active: boolean): void {
    this.musicWanted = active
    if (!this.ctx || !this.musicGain) return
    if (active) this.startMusic()
    else {
      this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25)
    }
  }

  /** 倒计时提示音：n>0 为准备音，n=0 为「GO!」高音 */
  countdown(n: number): void {
    if (n > 0) {
      this.beep(660, 0.12, 'square', 0.1)
    } else {
      this.beep(990, 0.38, 'square', 0.14)
      this.beep(1980, 0.3, 'triangle', 0.06, 0.02)
    }
  }

  /** 检查点通过：上行双音 + 轻微泛音 */
  checkpoint(): void {
    this.beep(880, 0.11, 'triangle', 0.16)
    this.beep(1320, 0.16, 'triangle', 0.14, 0.09)
    this.beep(1760, 0.2, 'triangle', 0.06, 0.15)
  }

  /** 冲线成功：大调琶音 + 低音托底 */
  finish(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
    notes.forEach((f, i) => this.beep(f, 0.22, 'triangle', 0.15, i * 0.085))
    this.beep(261.63, 0.9, 'triangle', 0.12, 0)
    this.beep(392, 0.9, 'triangle', 0.08, 0.02)
  }

  /** 挑战失败：下行滑音 */
  fail(): void {
    this.beep(340, 0.48, 'sawtooth', 0.11, 0, 130)
    this.beep(170, 0.6, 'triangle', 0.1, 0.1, 70)
  }

  /** 撞墙 / 刮擦：带通噪声 + 低沉重击（旧调用点保持兼容） */
  hit(): void {
    if (!this.ready()) return
    this.noiseHit(0.24, 520, 0.9, 0.2)
    this.tone(120, 0.12, 'sine', 0.16, 0, 46)
  }

  /** 重击（巨锤 / 挡板 / 路障 / 追尾）：更厚的低频与金属余音 */
  impact(strength = 1): void {
    if (!this.ready()) return
    const s = clamp(strength, 0.5, 1.6)
    this.noiseHit(0.3 * s, 260, 0.7, 0.28 * s)
    this.tone(150, 0.24, 'sine', 0.24 * s, 0, 38)
    this.tone(420, 0.18, 'triangle', 0.07 * s, 0, 190)
  }

  /** 旋转巨锤命中：金属铿锵（非谐泛音 + 低频冲击） */
  hammer(): void {
    if (!this.ready()) return
    const partials = [520, 870, 1330, 1960, 2680]
    partials.forEach((f, i) => this.tone(f, 0.32 - i * 0.04, i % 2 === 0 ? 'square' : 'sawtooth', 0.085 / (1 + i * 0.35), i * 0.004, f * 0.92))
    this.tone(74, 0.4, 'sine', 0.3, 0, 36)
    this.noiseHit(0.26, 2400, 1.6, 0.16)
  }

  /** 金币拾取：清脆双音 */
  coin(): void {
    this.beep(1245, 0.07, 'triangle', 0.13)
    this.beep(1660, 0.12, 'triangle', 0.12, 0.055)
    this.beep(2489, 0.1, 'sine', 0.05, 0.09)
  }

  /** UI 轻点（视角切换等） */
  ui(): void {
    this.beep(520, 0.05, 'square', 0.05)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stopMusic()
    try {
      this.engineOsc?.stop()
      this.engineSub?.stop()
      this.engineTop?.stop()
      this.windSrc?.stop()
      this.driftSrc?.stop()
    } catch {
      // 已停止时忽略
    }
    this.engineOsc = null
    this.engineSub = null
    this.engineTop = null
    this.windSrc = null
    this.driftSrc = null
    this.windGain = null
    this.driftGain = null
    const ctx = this.ctx
    this.ctx = null
    this.master = null
    this.compressor = null
    this.engineGain = null
    this.engineFilter = null
    this.musicGain = null
    this.noiseBuffer = null
    if (ctx) {
      void ctx.close().catch(() => undefined)
    }
  }

  // ---------------- 内部：基础发声 ----------------

  private ready(): boolean {
    return !this.disposed && this.enabled && !this.unsupported && this.ctx !== null && this.master !== null
  }

  /** 单音（带可选滑音与包络） */
  private beep(
    freq: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    delay = 0,
    slideTo?: number
  ): void {
    this.tone(freq, duration, type, gain, delay, slideTo)
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    delay = 0,
    slideTo?: number,
    filterHz?: number
  ): void {
    if (!this.ready()) return
    const ctx = this.ctx as AudioContext
    const master = this.master as GainNode
    const t0 = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + duration)
    }
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
    if (filterHz !== undefined) {
      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = filterHz
      lp.Q.value = 0.8
      osc.connect(lp)
      lp.connect(g)
      osc.onended = () => {
        try {
          osc.disconnect()
          lp.disconnect()
          g.disconnect()
        } catch {
          // 忽略清理异常
        }
      }
    } else {
      osc.connect(g)
      g.connect(master)
      osc.onended = () => {
        try {
          osc.disconnect()
          g.disconnect()
        } catch {
          // 忽略清理异常
        }
      }
    }
    if (filterHz !== undefined) g.connect(master)
    osc.start(t0)
    osc.stop(t0 + duration + 0.04)
  }

  /** 噪声脉冲（撞击 / 镲片等） */
  private noiseHit(duration: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', delay = 0): void {
    if (!this.ready() || !this.noiseBuffer) return
    const ctx = this.ctx as AudioContext
    const master = this.master as GainNode
    const t0 = ctx.currentTime + delay
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.setValueAtTime(freq, t0)
    f.Q.value = q
    const g = ctx.createGain()
    g.gain.setValueAtTime(gain, t0)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
    src.connect(f)
    f.connect(g)
    g.connect(master)
    src.start(t0)
    src.stop(t0 + duration + 0.02)
    src.onended = () => {
      try {
        src.disconnect()
        f.disconnect()
        g.disconnect()
      } catch {
        // 忽略清理异常
      }
    }
  }

  // ---------------- 内部：程序化背景音乐 ----------------

  private startMusic(): void {
    if (!this.musicEnabled || !this.ctx || !this.musicGain || this.musicTimer !== null || this.paused || !this.enabled) return
    this.musicNextTime = this.ctx.currentTime + 0.08
    this.musicStep = 0
    this.musicGain.gain.setTargetAtTime(MUSIC_LEVEL, this.ctx.currentTime, 0.35)
    // 每 90ms 调度一次，提前 0.24s 排好 16 分音符，避免 setInterval 抖动影响节奏
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 90)
    this.scheduleMusic()
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer)
      this.musicTimer = null
    }
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12)
    }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx
    if (!ctx || !this.musicGain || this.paused || this.disposed) return
    if (ctx.state !== 'running') return
    // 暂停 / 切后台恢复后时间基准可能已过期，重置到当前时刻，避免一次性补排大量音符
    if (this.musicNextTime < ctx.currentTime - 0.05) this.musicNextTime = ctx.currentTime + 0.05
    while (this.musicNextTime < ctx.currentTime + 0.24) {
      this.musicNote(this.musicStep, this.musicNextTime)
      this.musicStep = (this.musicStep + 1) % 64
      this.musicNextTime += MUSIC_STEP
    }
  }

  private musicNote(step: number, t: number): void {
    const ctx = this.ctx
    const bus = this.musicGain
    if (!ctx || !bus) return
    const chord = CHORDS[Math.floor(step / 16) % CHORDS.length]
    const inBar = step % 16
    // 底鼓：每小节 1 / 9 拍
    if (inBar === 0 || inBar === 8) {
      this.musicPerc(ctx, bus, t, 'kick')
    }
    // 镲片：八分音符反拍
    if (inBar % 2 === 1) {
      this.musicPerc(ctx, bus, t, 'hat')
    }
    // 贝斯：切分节奏（根音低八度）
    if (inBar === 0 || inBar === 3 || inBar === 6 || inBar === 8 || inBar === 11 || inBar === 14) {
      this.musicTone(ctx, bus, chord.root, 0.2, 'sawtooth', 0.16, t, 300)
    }
    // 琶音：每个 16 分音符
    const arp = chord.notes
    const note = arp[inBar % arp.length] * 2
    this.musicTone(ctx, bus, note, 0.11, 'triangle', 0.035, t, 2600)
    // 铺底：小节开头长音（两个略微失谐的锯齿波）
    if (inBar === 0) {
      const len = MUSIC_STEP * 16
      this.musicTone(ctx, bus, chord.notes[0], len * 0.92, 'sawtooth', 0.03, t, 620)
      this.musicTone(ctx, bus, chord.notes[2], len * 0.92, 'sawtooth', 0.022, t, 760)
    }
  }

  private musicTone(
    ctx: AudioContext,
    bus: GainNode,
    freq: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    t: number,
    filterHz: number
  ): void {
    const osc = ctx.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(filterHz, t)
    lp.Q.value = 1.1
    const g = ctx.createGain()
    const attack = Math.min(0.03, duration * 0.25)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(gain, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    osc.connect(lp)
    lp.connect(g)
    g.connect(bus)
    osc.start(t)
    osc.stop(t + duration + 0.03)
    osc.onended = () => {
      try {
        osc.disconnect()
        lp.disconnect()
        g.disconnect()
      } catch {
        // 忽略清理异常
      }
    }
  }

  private musicPerc(ctx: AudioContext, bus: GainNode, t: number, kind: 'kick' | 'hat'): void {
    if (kind === 'kick') {
      const osc = ctx.createOscillator()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(130, t)
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.14)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.24, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
      osc.connect(g)
      g.connect(bus)
      osc.start(t)
      osc.stop(t + 0.22)
      osc.onended = () => {
        try {
          osc.disconnect()
          g.disconnect()
        } catch {
          // 忽略清理异常
        }
      }
      return
    }
    if (!this.noiseBuffer) return
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 7200
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.035, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045)
    src.connect(hp)
    hp.connect(g)
    g.connect(bus)
    src.start(t)
    src.stop(t + 0.06)
    src.onended = () => {
      try {
        src.disconnect()
        hp.disconnect()
        g.disconnect()
      } catch {
        // 忽略清理异常
      }
    }
  }
}

// ---------------- 音乐参数（全部原创：Am – F – C – G 四小节循环，112 BPM，16 分音符步进） ----------------
const MUSIC_LEVEL = 0.2
const MUSIC_BPM = 112
const MUSIC_STEP = 60 / MUSIC_BPM / 4
/** 每小节：root 为贝斯根音；notes 为和弦音（琶音 / 铺底取用） */
const CHORDS: Array<{ root: number; notes: number[] }> = [
  { root: 55.0, notes: [220.0, 261.63, 329.63] }, // Am
  { root: 43.65, notes: [174.61, 220.0, 261.63] }, // F
  { root: 65.41, notes: [261.63, 329.63, 392.0] }, // C
  { root: 49.0, notes: [196.0, 246.94, 293.66] } // G
]
