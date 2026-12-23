import * as Tone from 'tone'
import { coef, HARMONICS, type Harmonics } from './waveshape'
import { loadWorklet } from './worklet'

/*
 * The additive carrier: one worklet per voice that sums a sine per harmonic
 * bar. Unlike an oscillator playing the same harmonics, each sine (partial)
 * can fade at its own speed and sit off the exact multiple of the note.
 *
 * With every control at 0 it plays exactly what a custom waveform does.
 */

const NAME = 'synthlab-additive'

/** Struck bars (glockenspiel) have partials at 1, 2.76, 5.40…; this puts full Stretch there, and 10% at a piano's. */
const MAX_STRETCH = 0.4
/** Brightness at its ends, as an exponent on the partial's number: ±1.5 is ±9 dB per octave. */
const MAX_TILT = 1.5
/** Full Damping: how much faster each partial fades than the one below it, per second. */
const MAX_DAMPING = 12

const SOURCE = `
const N = ${HARMONICS}
const SIZE = 2048
const MASK = SIZE - 1
const SINE = new Float32Array(SIZE + 1)
for (let i = 0; i <= SIZE; i++) SINE[i] = Math.sin((2 * Math.PI * i) / SIZE)
// Whole turns added to a phase, so that FM running it backwards keeps it positive: truncating is then rounding down.
const BIAS = 65536
const SILENT = 1e-5

class AdditiveProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = (name) => ({ name, defaultValue: 0, automationRate: 'k-rate' })
    return [
      { name: 'frequency', defaultValue: 440, automationRate: 'a-rate' },
      // 0 before the note; each new value (re)starts it. A parameter, not a message, so sequenced notes start on time.
      { name: 'trigger', defaultValue: 0, automationRate: 'a-rate' },
      // Audio rate too: lagging a block behind the modulator, vibrato would make the FM timbre waver.
      { name: 'detune', defaultValue: 0, automationRate: 'a-rate' },
      k('brightness'), k('oddEven'), k('damping'), k('stretch'),
    ]
  }
  constructor({ processorOptions }) {
    super()
    this.alive = true
    this.trigger = 0
    this.faded = 0
    this.phase = new Float64Array(N)
    this.amp = new Float64Array(N)
    this.gain = new Float64Array(N)
    this.ratio = new Float64Array(N)
    this.inc = new Float64Array(128)
    this.brightness = this.oddEven = this.stretch = NaN
    this.setShape(processorOptions)
    this.offset = Float64Array.from(this.toOffset)
    this.port.onmessage = ({ data }) => {
      if (data === 'stop') this.alive = false
      else this.setShape(data)
    }
  }
  setShape({ level, offset }) {
    this.level = level
    this.toOffset = offset
    this.brightness = NaN
  }
  // What the controls make of the bars. Only redone when something moved.
  balance(brightness, oddEven, stretch) {
    if (brightness === this.brightness && oddEven === this.oddEven && stretch === this.stretch) return
    this.brightness = brightness
    this.oddEven = oddEven
    this.stretch = stretch
    const tilt = brightness * ${MAX_TILT}
    const b = stretch * stretch * stretch * ${MAX_STRETCH}
    const odd = 1 - Math.max(0, oddEven)
    const even = 1 + Math.min(0, oddEven)
    let before = 0
    let after = 0
    for (let i = 0; i < N; i++) {
      const n = i + 1
      const a = this.level[i]
      // The first partial is the note itself: it always stays.
      const g = a * Math.pow(n, tilt) * (i === 0 ? 1 : n % 2 ? odd : even)
      before += a * a
      after += g * g
      this.gain[i] = g
      this.ratio[i] = n * Math.sqrt((1 + b * n * n) / (1 + b))
    }
    // Keep the loudness, so these controls change the tone and not the volume.
    const scale = after > 0 ? Math.min(4, Math.sqrt(before / after)) : 0
    for (let i = 0; i < N; i++) this.gain[i] *= scale
  }
  process(inputs, outputs, params) {
    if (!this.alive) return false
    const out = outputs[0][0]
    const len = out.length
    const trig = params.trigger
    const last = trig[trig.length - 1]
    let from = 0
    let fresh = false
    if (last !== this.trigger) {
      fresh = this.trigger === 0
      if (fresh) while (from < trig.length - 1 && trig[from] === 0) from++
      this.trigger = last
      this.faded = 0
    }
    if (this.trigger === 0) return true

    if (this.inc.length < len) this.inc = new Float64Array(len)
    const inc = this.inc
    const freq = params.frequency
    // Exact at the block's ends and a line between: a power per sample would be costly, and pitch moves slowly.
    const cents = params.detune
    let bend = Math.pow(2, cents[0] / 1200) / sampleRate
    const bendStep = cents.length > 1 ? (Math.pow(2, cents[len - 1] / 1200) / sampleRate - bend) / (len - 1) : 0
    bend += from * bendStep
    let sum = 0
    let abs = 0
    for (let i = from; i < len; i++) {
      const v = (freq.length > 1 ? freq[i] : freq[0]) * bend
      bend += bendStep
      inc[i] = v
      sum += v
      abs += Math.abs(v)
    }
    const count = len - from
    const speed = abs / count

    const clamp = (v, lo) => Math.min(1, Math.max(lo, v))
    this.balance(clamp(params.brightness[0], -1), clamp(params.oddEven[0], -1), clamp(params.stretch[0], 0))
    const d = clamp(params.damping[0], 0)
    this.faded += d * d * ${MAX_DAMPING} * (count / sampleRate)
    const fade = Math.exp(-this.faded)

    let damp = 1
    for (let n = 0; n < N; n++) {
      const r = this.ratio[n]
      const f = speed * r
      // Partials near half the sample rate fade out: beyond it they'd fold back as wrong notes.
      const target = f >= 0.5 ? 0 : this.gain[n] * damp * (f > 0.45 ? (0.5 - f) * 20 : 1)
      damp *= fade
      let a = fresh ? target : this.amp[n]
      this.amp[n] = target
      // A new drawing can change where a partial starts its cycle: slide there, as jumping would click.
      let turn = this.toOffset[n] - this.offset[n]
      turn -= Math.round(turn)
      if (turn > 0.02) turn = 0.02
      else if (turn < -0.02) turn = -0.02
      const phase = this.phase[n]
      const next = phase + sum * r
      this.phase[n] = next - Math.floor(next)
      if (a < SILENT && target < SILENT) {
        this.offset[n] = this.toOffset[n]
        continue
      }
      const da = (target - a) / count
      const slide = turn / count
      let p = phase + this.offset[n] + BIAS
      this.offset[n] += turn
      for (let i = from; i < len; i++) {
        const x = p * SIZE
        const k = x | 0
        const j = k & MASK
        const v = SINE[j]
        out[i] += (v + (SINE[j + 1] - v) * (x - k)) * a
        a += da
        p += inc[i] * r + slide
      }
    }
    return true
  }
}
registerProcessor('${NAME}', AdditiveProcessor)
`

export interface PartialBank {
  node: AudioWorkletNode
  param: (name: 'frequency' | 'detune' | 'trigger' | 'brightness' | 'oddEven' | 'damping' | 'stretch') => AudioParam
  setShape: (s: Harmonics) => void
  dispose: () => void
}

export const loadAdditive = (ctx: Tone.BaseContext) => loadWorklet(ctx.rawContext as unknown as BaseAudioContext, NAME, SOURCE)

/** Each partial's level, scaled to a peak of 1 as PeriodicWave does, and where in its cycle it starts (in turns). */
function partials(s: Harmonics) {
  const cycle = 512
  let peak = 0
  for (let k = 0; k < cycle; k++) {
    let v = 0
    for (let h = 0; h < HARMONICS; h++) {
      const a = (2 * Math.PI * (h + 1) * k) / cycle
      v += coef(s.sin, h) * Math.sin(a) + coef(s.cos, h) * Math.cos(a)
    }
    peak = Math.max(peak, Math.abs(v))
  }
  const level: number[] = []
  const offset: number[] = []
  for (let h = 0; h < HARMONICS; h++) {
    const sin = coef(s.sin, h)
    const cos = coef(s.cos, h)
    level.push(peak > 0 ? Math.hypot(sin, cos) / peak : 0)
    offset.push(Math.atan2(cos, sin) / (2 * Math.PI))
  }
  return { level, offset }
}

/** One voice's partials. Only after `loadAdditive` has resolved. */
export function createPartialBank(ctx: Tone.BaseContext, shape: Harmonics): PartialBank {
  let current = JSON.stringify(shape)
  const node = ctx.createAudioWorkletNode(NAME, {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    processorOptions: partials(shape),
  })
  return {
    node,
    param: (name) => node.parameters.get(name)!,
    setShape: (s) => {
      const next = JSON.stringify(s)
      if (next === current) return
      current = next
      node.port.postMessage(partials(s))
    },
    dispose: () => {
      // Without this the processor would keep running, unheard, for ever.
      node.port.postMessage('stop')
      node.disconnect()
    },
  }
}
