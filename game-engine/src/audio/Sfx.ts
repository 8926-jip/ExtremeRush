// 程序化音效（Web Audio API）：不加载任何音频文件，全部由振荡器与噪声实时合成，
// 因此没有音频素材版权问题，也不增加 APK 体积。
//
// 浏览器与 Android WebView 要求音频必须由用户手势触发后才能真正发声：
// 引擎在首次 pointerdown / keydown 时调用 unlock() 创建 AudioContext；
// 在此之前所有音效调用安全地静默跳过，不会报错。
//
// 支持事件：倒计时提示音、检查点提示、冲线和弦、失败下滑音、撞墙噪声、UI 点击音，
// 以及随车速连续变调的引擎声（GameApp 每帧调用 setEngine）。

type AudioCtxCtor = new () => AudioContext

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

export interface SfxStatus {
  enabled: boolean
  /** 'disabled' | 'locked'（等待首次手势）| 'suspended' | 'running' | 'unsupported' */
  state: string
}

export class Sfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private engineGain: GainNode | null = null
  private engineFilter: BiquadFilterNode | null = null
  private engineOsc: OscillatorNode | null = null
  private engineSub: OscillatorNode | null = null
  private noiseBuffer: AudioBuffer | null = null

  private enabled: boolean
  private unsupported = false
  private disposed = false
  private lastFreq = -1
  private lastGain = -1

  constructor(enabled: boolean) {
    this.enabled = enabled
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
      const master = ctx.createGain()
      master.gain.value = 0.9
      master.connect(ctx.destination)

      // 引擎声：锯齿波（主）+ 方波（低八度）+ 低通滤波 + 增益包络
      const osc = ctx.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.value = 46
      const sub = ctx.createOscillator()
      sub.type = 'square'
      sub.frequency.value = 23
      const subGain = ctx.createGain()
      subGain.gain.value = 0.32
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 520
      filter.Q.value = 0.8
      const engineGain = ctx.createGain()
      engineGain.gain.value = 0
      osc.connect(filter)
      sub.connect(subGain)
      subGain.connect(filter)
      filter.connect(engineGain)
      engineGain.connect(master)
      osc.start()
      sub.start()

      // 白噪声缓冲（撞墙 / 刮擦用）
      const noiseLen = Math.floor(ctx.sampleRate * 0.35)
      const noise = ctx.createBuffer(1, noiseLen, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1

      this.ctx = ctx
      this.master = master
      this.engineOsc = osc
      this.engineSub = sub
      this.engineFilter = filter
      this.engineGain = engineGain
      this.noiseBuffer = noise

      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined)
      }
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
  }

  status(): SfxStatus {
    if (!this.enabled) return { enabled: false, state: 'disabled' }
    if (this.unsupported) return { enabled: true, state: 'unsupported' }
    if (!this.ctx) return { enabled: true, state: 'locked' }
    return { enabled: true, state: this.ctx.state }
  }

  /**
   * 引擎声随速度连续变调。
   * @param speedRatio 0..1 速度占极速比例
   * @param throttle   是否踩油门（提高音量与音高）
   * @param active     是否在赛道上（暂停 / 结算时传 false 静音）
   */
  setEngine(speedRatio: number, throttle: boolean, active: boolean): void {
    if (!this.ctx || !this.engineOsc || !this.engineSub || !this.engineFilter || !this.engineGain) return
    const r = clamp(speedRatio, 0, 1)
    const freq = 46 + r * 150 + (throttle ? 14 : 0)
    const gain = active ? (throttle ? 0.075 : 0.04) + r * 0.05 : 0

    // 仅在变化明显时写参数，避免每帧堆积 automation 事件
    if (Math.abs(freq - this.lastFreq) > 1.5) {
      this.lastFreq = freq
      const t = this.ctx.currentTime
      this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06)
      this.engineSub.frequency.setTargetAtTime(freq * 0.5, t, 0.06)
      this.engineFilter.frequency.setTargetAtTime(420 + r * 1500 + (throttle ? 260 : 0), t, 0.08)
    }
    if (Math.abs(gain - this.lastGain) > 0.004) {
      this.lastGain = gain
      this.engineGain.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.08)
    }
  }

  /** 倒计时提示音：n>0 为准备音，n=0 为「GO!」高音 */
  countdown(n: number): void {
    if (n > 0) {
      this.beep(660, 0.12, 'square', 0.1)
    } else {
      this.beep(990, 0.38, 'square', 0.14)
    }
  }

  /** 检查点通过：上行双音 */
  checkpoint(): void {
    this.beep(880, 0.11, 'triangle', 0.16)
    this.beep(1320, 0.16, 'triangle', 0.14, 0.09)
  }

  /** 冲线成功：大调琶音 */
  finish(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5]
    notes.forEach((f, i) => this.beep(f, 0.2, 'triangle', 0.15, i * 0.085))
  }

  /** 挑战失败：下行滑音 */
  fail(): void {
    this.beep(340, 0.48, 'sawtooth', 0.11, 0, 130)
  }

  /** 撞墙 / 刮擦：短促带通噪声 */
  hit(): void {
    if (!this.ready() || !this.noiseBuffer) return
    const ctx = this.ctx as AudioContext
    const t0 = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.value = 340 + Math.random() * 160
    bp.Q.value = 0.9
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.26, t0)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2)
    src.connect(bp)
    bp.connect(g)
    g.connect(this.master as GainNode)
    src.start(t0)
    src.stop(t0 + 0.22)
    src.onended = () => {
      try {
        src.disconnect()
        bp.disconnect()
        g.disconnect()
      } catch {
        // 忽略已断开节点的清理异常
      }
    }
  }

  /** 金币拾取（阶段 4）：清脆短音 */
  coin(): void {
    this.beep(1245, 0.07, 'triangle', 0.13)
    this.beep(1660, 0.12, 'triangle', 0.12, 0.055)
  }

  /** UI 轻点（视角切换等） */
  ui(): void {
    this.beep(520, 0.05, 'square', 0.05)
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    try {
      this.engineOsc?.stop()
      this.engineSub?.stop()
    } catch {
      // 已停止时忽略
    }
    this.engineOsc = null
    this.engineSub = null
    const ctx = this.ctx
    this.ctx = null
    this.master = null
    this.engineGain = null
    this.engineFilter = null
    this.noiseBuffer = null
    if (ctx) {
      void ctx.close().catch(() => undefined)
    }
  }

  // ---------------- 内部 ----------------

  private ready(): boolean {
    return !this.disposed && this.enabled && !this.unsupported && this.ctx !== null && this.master !== null
  }

  private beep(
    freq: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    delay = 0,
    slideTo?: number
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
    g.gain.setValueAtTime(0, t0)
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
    osc.connect(g)
    g.connect(master)
    osc.start(t0)
    osc.stop(t0 + duration + 0.03)
    osc.onended = () => {
      try {
        osc.disconnect()
        g.disconnect()
      } catch {
        // 忽略清理异常
      }
    }
  }
}
