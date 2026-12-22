import * as Tone from 'tone'
// Not re-exported from the package root; same module Tone's own effects extend.
import { Effect, type EffectOptions } from 'tone/build/esm/effect/Effect.js'

// The lo-fi effects. Both are Tone effects (so they get a wet/dry mix and fit
// the chain like the others), built from raw Web Audio nodes inside.

// Tone's rawContext is a wrapper around the real context: node constructors
// (new GainNode(ctx)) reject it, so nodes are made with its factory methods.
const raw = (ctx: Tone.BaseContext) => ctx.rawContext as unknown as BaseAudioContext

const gain = (ctx: BaseAudioContext, value: number) => {
  const g = ctx.createGain()
  g.gain.value = value
  return g
}
const lfo = (ctx: BaseAudioContext, frequency: number) => {
  const o = ctx.createOscillator()
  o.frequency.value = frequency
  return o
}
const filter = (ctx: BaseAudioContext, type: BiquadFilterType, frequency: number) => {
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = frequency
  f.Q.value = 0 // no resonant peak: tape rolls off gently
  return f
}

const CRUSHER = 'synthlab-crusher'

// Plain JS, loaded from a blob so it needs no build step. The sample-and-hold
// phase is fractional, so the Rate knob sweeps smoothly instead of jumping
// between whole-sample steps.
const CRUSHER_SOURCE = `
class CrusherProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'bits', defaultValue: 8, minValue: 1, maxValue: 16, automationRate: 'k-rate' },
      { name: 'rate', defaultValue: 11025, minValue: 100, maxValue: 192000, automationRate: 'k-rate' },
    ]
  }
  constructor() {
    super()
    this.phase = 1
    this.held = [0, 0]
    this.alive = true
    this.port.onmessage = () => { this.alive = false }
  }
  process(inputs, outputs, params) {
    const input = inputs[0]
    const output = outputs[0]
    const step = Math.min(1, params.rate[0] / sampleRate)
    const bits = params.bits[0]
    const levels = Math.pow(2, bits - 1)
    const crush = bits < 16
    let phase = this.phase
    for (let i = 0; i < output[0].length; i++) {
      phase += step
      const take = phase >= 1
      if (take) phase -= 1
      for (let c = 0; c < output.length; c++) {
        if (take) {
          const ch = input[c] || input[0]
          const x = ch ? ch[i] : 0
          this.held[c] = crush ? Math.round(x * levels) / levels : x
        }
        output[c][i] = this.held[c]
      }
    }
    this.phase = phase
    return this.alive
  }
}
registerProcessor('${CRUSHER}', CrusherProcessor)
`

// Tone's own addAudioWorkletModule only ever loads one module per context (it
// caches a single promise), so a second module would silently never load.
const loaded = new WeakMap<BaseAudioContext, Promise<void>>()
let crusherUrl: string | undefined

function loadCrusher(ctx: BaseAudioContext): Promise<void> {
  let p = loaded.get(ctx)
  if (!p) {
    if (!ctx.audioWorklet) return Promise.reject(new Error('AudioWorklet needs a secure context (https or localhost)'))
    crusherUrl ??= URL.createObjectURL(new Blob([CRUSHER_SOURCE], { type: 'application/javascript' }))
    p = ctx.audioWorklet.addModule(crusherUrl)
    loaded.set(ctx, p)
  }
  return p
}

/** Fewer bits and a lower sample rate: the grit and aliasing of old samplers and game consoles. */
export class Crusher extends Effect<EffectOptions> {
  override readonly name: string = 'Crusher'
  readonly ready: Promise<void>
  private node?: AudioWorkletNode
  private bits: number
  private rate: number

  constructor(bits: number, rate: number) {
    super(Effect.getDefaults())
    this.bits = bits
    this.rate = rate
    // Until the worklet has loaded, pass the sound through untouched rather than dropping it.
    this.effectSend.connect(this.effectReturn)
    const ctx = raw(this.context)
    this.ready = loadCrusher(ctx).then(
      () => {
        if (this.disposed) return
        const node = this.context.createAudioWorkletNode(CRUSHER, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] })
        this.node = node
        this.setParams(this.bits, this.rate)
        this.effectSend.disconnect(this.effectReturn)
        this.connectEffect(node)
      },
      (err) => console.warn('Crusher unavailable, passing the sound through:', err),
    )
  }

  setParams(bits: number, rate: number) {
    this.bits = bits
    this.rate = rate
    if (!this.node) return
    const t = raw(this.context).currentTime
    this.node.parameters.get('bits')?.setTargetAtTime(bits, t, 0.01)
    this.node.parameters.get('rate')?.setTargetAtTime(rate, t, 0.01)
  }

  override dispose() {
    if (this.node) {
      this.node.port.postMessage('stop')
      this.node.disconnect()
    }
    super.dispose()
    return this
  }
}

// Delay-time swing, in seconds, at full Wow and full Flutter. Pitch deviation
// is about 2π·f·A, so these give roughly ±1.2% (20 cents) of wow and ±0.4% of
// flutter: a worn cassette, not a broken one.
const WOW_SWING = 0.0027
const FLUTTER_SWING = 0.000087
const BASE_DELAY = 0.006
const HISS_MAX = 0.06

/** A worn tape: wavering pitch, rolled-off highs and lows, and hiss. */
export class Tape extends Effect<EffectOptions> {
  override readonly name: string = 'Tape'
  private sources: AudioScheduledSourceNode[]
  private nodes: AudioNode[]
  private wowDepth: GainNode
  private flutterDepth: GainNode
  private toneFilter: BiquadFilterNode
  private hissGain: GainNode

  constructor() {
    super({ ...Effect.getDefaults(), wet: 1 })
    const ctx = raw(this.context)

    const delay = ctx.createDelay(0.05)
    delay.delayTime.value = BASE_DELAY
    const lowCut = filter(ctx, 'highpass', 60)
    this.toneFilter = filter(ctx, 'lowpass', 6000)
    Tone.connect(this.effectSend, delay)
    delay.connect(lowCut).connect(this.toneFilter)
    Tone.connect(this.toneFilter, this.effectReturn)

    // Two slow sines at unrelated rates, so the wow drifts instead of repeating every cycle.
    const wow1 = lfo(ctx, 0.55)
    const wow2 = lfo(ctx, 0.31)
    const wow2Level = gain(ctx, 0.5)
    this.wowDepth = gain(ctx, 0)
    wow1.connect(this.wowDepth)
    wow2.connect(wow2Level).connect(this.wowDepth)
    this.wowDepth.connect(delay.delayTime)

    const flutter = lfo(ctx, 7.3)
    this.flutterDepth = gain(ctx, 0)
    flutter.connect(this.flutterDepth).connect(delay.delayTime)

    const len = ctx.sampleRate * 2
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
    const noise = ctx.createBufferSource()
    noise.buffer = buffer
    noise.loop = true
    const hissColour = filter(ctx, 'highpass', 1200)
    this.hissGain = gain(ctx, 0)
    // Into the tone filter, so darkening the tape darkens its hiss too.
    noise.connect(hissColour).connect(this.hissGain).connect(this.toneFilter)

    this.sources = [wow1, wow2, flutter, noise]
    this.nodes = [delay, lowCut, this.toneFilter, wow2Level, this.wowDepth, this.flutterDepth, hissColour, this.hissGain]
    for (const s of this.sources) s.start()
  }

  setParams(wow: number, flutter: number, tone: number, hiss: number) {
    const t = raw(this.context).currentTime
    // Squared, so the low half of each knob gives the subtle settings.
    this.wowDepth.gain.setTargetAtTime(wow * wow * WOW_SWING, t, 0.05)
    this.flutterDepth.gain.setTargetAtTime(flutter * flutter * FLUTTER_SWING, t, 0.05)
    this.toneFilter.frequency.setTargetAtTime(tone, t, 0.02)
    this.hissGain.gain.setTargetAtTime(hiss ** 1.5 * HISS_MAX, t, 0.02)
  }

  override dispose() {
    for (const s of this.sources) {
      s.stop()
      s.disconnect()
    }
    for (const n of this.nodes) n.disconnect()
    super.dispose()
    return this
  }
}
