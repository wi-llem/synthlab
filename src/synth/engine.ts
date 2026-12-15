import * as Tone from 'tone'
import type { Envelope, FilterType, Lfo, Patch } from './patch'

/*
 * Signal flow
 *
 *   per voice:
 *     modulator ─► modEnv ─► indexGain ─► carrier.frequency (×unison)
 *     carriers ─► carrierMix ─┐
 *     noise ─► noiseGain ─────┴► filter(s) ─► vca ─► voiceBus
 *
 *   operator 3 (only built when switched on), depending on the algorithm:
 *     stack     op3 ─► op3Env ─► op3Amt ─► modulator.frequency
 *     parallel  op3 ─► op3Env ─► op3Amt ─► carrier.frequency (×unison)
 *     dual      op3 ─► op3Env ─► op3Amt ─► filter(s), indexGain ─► op3.frequency
 *
 *   global:
 *     voiceBus ─► ampMod (tremolo) ─► panner ─► drive ─► chorus ─► phaser
 *              ─► delay ─► reverb ─► master ─► limiter ─► speakers
 *
 * Voices are built from plain Web Audio nodes, because an AudioParam sums its
 * own value with everything connected to it: that is exactly "base value +
 * envelope + LFO". The two LFOs are shared by all voices: each feeds a bus
 * (pitch in cents, cutoff in cents, FM index), and every voice connects the
 * buses to its parameters. Tone.js provides the effects.
 */

const MAX_VOICES = 8
const VOICE_HEADROOM = 0.36

type LfoNodes = { osc: OscillatorNode; out: GainNode; dest: Lfo['dest'] | null }

function hold(p: AudioParam, t: number) {
  const anyP = p as AudioParam & { cancelAndHoldAtTime?: (t: number) => void }
  if (typeof anyP.cancelAndHoldAtTime === 'function') {
    anyP.cancelAndHoldAtTime(t)
  } else {
    const v = p.value
    p.cancelScheduledValues(t)
    p.setValueAtTime(v, t)
  }
}

/** Envelope attack/decay/sustain on a parameter, moving between lo (silent) and hi (peak). */
function envOn(p: AudioParam, t: number, env: Envelope, lo: number, hi: number, fresh: boolean) {
  if (fresh) {
    p.cancelScheduledValues(t)
    p.setValueAtTime(lo, t)
  } else {
    hold(p, t)
  }
  const a = Math.max(env.attack, 0.003)
  p.linearRampToValueAtTime(hi, t + a)
  p.setTargetAtTime(lo + (hi - lo) * env.sustain, t + a, Math.max(env.decay, 0.005) / 4)
}

function envOff(p: AudioParam, t: number, env: Envelope, lo: number) {
  hold(p, t)
  p.setTargetAtTime(lo, t, Math.max(env.release, 0.005) / 4)
}

function smooth(p: AudioParam, v: number, t: number, tc = 0.015) {
  p.cancelScheduledValues(t)
  p.setTargetAtTime(v, t, tc)
}

export const midiToFreq = (n: number) => 440 * Math.pow(2, (n - 69) / 12)

function filterQ(type: FilterType, resonance: number) {
  // lowpass/highpass Q is a resonance peak in dB (−3 dB ≈ no peak);
  // bandpass/notch Q is a plain quality factor.
  return type === 'lowpass' || type === 'highpass' ? -3 + resonance * 27 : 0.6 + resonance * resonance * 18
}

class Voice {
  readonly started: number
  note: number
  freq: number
  released = false
  finished = false
  velocity: number

  private carriers: OscillatorNode[] = []
  private modulator: OscillatorNode
  private modEnv: GainNode
  private indexGain: GainNode
  private idxLfo: GainNode
  private carrierMix: GainNode
  private op3: OscillatorNode | null = null
  private op3Env: GainNode | null = null
  private op3Amt: GainNode | null = null // FM deviation in Hz, or output level in dual
  private op3Lfo: GainNode | null = null
  private noiseSrc: AudioBufferSourceNode | null = null
  private noiseGain: GainNode | null = null
  private filters: BiquadFilterNode[] = []
  private vca: GainNode
  private readonly engine: SynthEngine
  private readonly p: Patch // the patch the voice was started with (structure)

  constructor(engine: SynthEngine, note: number, velocity: number, t: number) {
    this.engine = engine
    this.p = engine.patch
    const p = this.p
    const ctx = engine.ctx
    this.started = t
    this.note = note
    this.velocity = velocity
    this.freq = midiToFreq(note)

    const cf = this.carrierFreq(this.freq)

    // Carriers (unison stack)
    this.carrierMix = ctx.createGain()
    this.carrierMix.gain.value = 1 / Math.sqrt(p.carrier.unison)
    for (let i = 0; i < p.carrier.unison; i++) {
      const osc = ctx.createOscillator()
      osc.type = p.carrier.wave
      osc.frequency.setValueAtTime(cf, t)
      osc.detune.value = this.unisonDetune(i)
      osc.connect(this.carrierMix)
      engine.pitchBus.connect(osc.detune)
      this.carriers.push(osc)
    }

    // Modulator → envelope → index (Hz of deviation) → carrier frequencies
    this.modulator = ctx.createOscillator()
    this.modulator.type = p.mod.wave
    this.modulator.frequency.setValueAtTime(cf * p.mod.ratio, t)
    this.modulator.detune.value = p.mod.fine
    engine.pitchBus.connect(this.modulator.detune)

    this.modEnv = ctx.createGain()
    this.indexGain = ctx.createGain()
    this.indexGain.gain.setValueAtTime(p.mod.index * cf * p.mod.ratio, t)
    this.idxLfo = ctx.createGain()
    this.idxLfo.gain.setValueAtTime(cf * p.mod.ratio, t)
    engine.indexBus.connect(this.idxLfo)
    this.idxLfo.connect(this.indexGain.gain)

    this.modulator.connect(this.modEnv)
    this.modEnv.connect(this.indexGain)
    for (const c of this.carriers) this.indexGain.connect(c.frequency)

    // Filter (one or two stages)
    const stages = p.filter.slope === 24 ? 2 : 1
    for (let i = 0; i < stages; i++) {
      const f = ctx.createBiquadFilter()
      f.type = p.filter.type
      f.frequency.setValueAtTime(this.cutoffFor(this.freq), t)
      f.Q.value = i === 0 ? filterQ(p.filter.type, p.filter.resonance) : filterQ(p.filter.type, 0)
      engine.cutoffBus.connect(f.detune)
      this.filters.push(f)
    }
    this.carrierMix.connect(this.filters[0])
    for (let i = 1; i < this.filters.length; i++) this.filters[i - 1].connect(this.filters[i])

    if (p.op3.on) {
      const o = p.op3
      this.op3 = ctx.createOscillator()
      this.op3.type = o.wave
      this.op3.frequency.setValueAtTime(cf * o.ratio, t)
      this.op3.detune.value = o.fine
      engine.pitchBus.connect(this.op3.detune)
      this.op3Env = ctx.createGain()
      this.op3Amt = ctx.createGain()
      this.op3Amt.gain.setValueAtTime(this.op3Depth(p, cf), t)
      this.op3.connect(this.op3Env).connect(this.op3Amt)
      if (o.algorithm === 'dual') {
        this.op3Amt.connect(this.filters[0])
        this.indexGain.connect(this.op3.frequency)
      } else {
        // The FM LFO moves both modulators' indexes, so it changes the timbre
        // the same way whichever algorithm is used.
        this.op3Lfo = ctx.createGain()
        this.op3Lfo.gain.setValueAtTime(cf * o.ratio, t)
        engine.indexBus.connect(this.op3Lfo)
        this.op3Lfo.connect(this.op3Amt.gain)
        if (o.algorithm === 'stack') this.op3Amt.connect(this.modulator.frequency)
        else for (const c of this.carriers) this.op3Amt.connect(c.frequency)
      }
    }

    if (p.noise > 0) {
      this.noiseSrc = ctx.createBufferSource()
      this.noiseSrc.buffer = engine.noiseBuffer
      this.noiseSrc.loop = true
      this.noiseGain = ctx.createGain()
      this.noiseGain.gain.value = p.noise * p.noise * 0.6
      this.noiseSrc.connect(this.noiseGain).connect(this.filters[0])
    }

    this.vca = ctx.createGain()
    this.vca.gain.value = 0
    this.filters[this.filters.length - 1].connect(this.vca)
    this.vca.connect(engine.voiceBus)

    this.trigger(t, velocity, true)

    for (const c of this.carriers) c.start(t)
    this.modulator.start(t)
    this.op3?.start(t)
    this.noiseSrc?.start(t, Math.random() * 1.5)
    this.carriers[0].onended = () => this.dispose()
  }

  private carrierFreq(f: number) {
    return f * Math.pow(2, this.p.carrier.octave)
  }

  /** op3's index in Hz of deviation, or its level when it is a carrier. */
  private op3Depth(p: Patch, cf: number) {
    // The algorithm is fixed when the voice starts; switching op3 off fades
    // out sounding notes, since their nodes can't be removed mid-note.
    if (!p.op3.on) return 0
    return this.p.op3.algorithm === 'dual' ? p.op3.level : p.op3.index * cf * p.op3.ratio
  }

  private unisonDetune(i: number) {
    const n = this.p.carrier.unison
    if (n === 1) return 0
    const spread = this.engine.patch.carrier.detune
    return -spread / 2 + (spread * i) / (n - 1)
  }

  private cutoffFor(f: number) {
    const fp = this.engine.patch.filter
    const c = fp.cutoff * Math.pow(f / 261.63, fp.keyTrack)
    return Math.min(20000, Math.max(20, c))
  }

  /** (Re)starts the envelopes. */
  trigger(t: number, velocity: number, fresh: boolean) {
    const p = this.engine.patch
    this.velocity = velocity
    this.released = false
    const peak = 1 - p.amp.velocity + p.amp.velocity * velocity
    envOn(this.vca.gain, t, p.amp.env, 0, peak, fresh)
    const a = p.mod.envAmount
    envOn(this.modEnv.gain, t, p.mod.env, 1 - a, 1, fresh)
    if (this.op3Env) envOn(this.op3Env.gain, t, p.op3.env, 1 - p.op3.envAmount, 1, fresh)
    const cents = p.filter.envAmount * 1200
    for (const f of this.filters) envOn(f.detune, t, p.filter.env, 0, cents, fresh)
  }

  release(t: number) {
    if (this.released) return
    this.released = true
    const p = this.engine.patch
    envOff(this.vca.gain, t, p.amp.env, 0)
    envOff(this.modEnv.gain, t, p.mod.env, 1 - p.mod.envAmount)
    if (this.op3Env) envOff(this.op3Env.gain, t, p.op3.env, 1 - p.op3.envAmount)
    for (const f of this.filters) envOff(f.detune, t, p.filter.env, 0)
    this.stopAt(t + Math.max(p.amp.env.release, 0.005) * 1.6 + 0.05)
  }

  /** Silences quickly (voice stealing). */
  kill(t: number) {
    this.released = true
    hold(this.vca.gain, t)
    this.vca.gain.linearRampToValueAtTime(0, t + 0.015)
    this.stopAt(t + 0.03)
  }

  private stopped = false
  private stopAt(t: number) {
    if (this.stopped) return
    this.stopped = true
    for (const c of this.carriers) c.stop(t)
    this.modulator.stop(t)
    this.op3?.stop(t)
    this.noiseSrc?.stop(t)
  }

  glideTo(note: number, t: number, glide: number) {
    const p = this.engine.patch
    this.note = note
    this.freq = midiToFreq(note)
    const cf = this.carrierFreq(this.freq)
    const set = (param: AudioParam, v: number) => {
      hold(param, t)
      if (glide > 0) param.setTargetAtTime(v, t, glide / 3)
      else param.setValueAtTime(v, t)
    }
    for (const c of this.carriers) set(c.frequency, cf)
    set(this.modulator.frequency, cf * p.mod.ratio)
    set(this.indexGain.gain, p.mod.index * cf * p.mod.ratio)
    set(this.idxLfo.gain, cf * p.mod.ratio)
    if (this.op3 && this.op3Amt) {
      set(this.op3.frequency, cf * p.op3.ratio)
      set(this.op3Amt.gain, this.op3Depth(p, cf))
      if (this.op3Lfo) set(this.op3Lfo.gain, cf * p.op3.ratio)
    }
    for (const f of this.filters) set(f.frequency, this.cutoffFor(this.freq))
  }

  /** Applies continuous parameters of a changed patch to a sounding voice. */
  update(p: Patch, t: number) {
    const cf = this.carrierFreq(this.freq)
    this.carriers.forEach((c, i) => {
      c.type = p.carrier.wave
      smooth(c.detune, this.unisonDetune(i), t)
    })
    this.modulator.type = p.mod.wave
    smooth(this.modulator.frequency, cf * p.mod.ratio, t)
    smooth(this.modulator.detune, p.mod.fine, t)
    smooth(this.indexGain.gain, p.mod.index * cf * p.mod.ratio, t)
    smooth(this.idxLfo.gain, cf * p.mod.ratio, t)
    if (this.op3 && this.op3Amt) {
      this.op3.type = p.op3.wave
      smooth(this.op3.frequency, cf * p.op3.ratio, t)
      smooth(this.op3.detune, p.op3.fine, t)
      smooth(this.op3Amt.gain, this.op3Depth(p, cf), t)
      if (this.op3Lfo) smooth(this.op3Lfo.gain, cf * p.op3.ratio, t)
    }
    this.filters.forEach((f, i) => {
      if (f.type !== p.filter.type) f.type = p.filter.type
      smooth(f.frequency, this.cutoffFor(this.freq), t)
      smooth(f.Q, filterQ(p.filter.type, i === 0 ? p.filter.resonance : 0), t)
    })
    if (this.noiseGain) smooth(this.noiseGain.gain, p.noise * p.noise * 0.6, t)
  }

  private dispose() {
    if (this.finished) return
    this.finished = true
    const e = this.engine
    for (const c of this.carriers) {
      e.pitchBus.disconnect(c.detune)
      c.disconnect()
    }
    e.pitchBus.disconnect(this.modulator.detune)
    e.indexBus.disconnect(this.idxLfo)
    if (this.op3) {
      e.pitchBus.disconnect(this.op3.detune)
      if (this.op3Lfo) e.indexBus.disconnect(this.op3Lfo)
      this.op3.disconnect()
      this.op3Env?.disconnect()
      this.op3Amt?.disconnect()
      this.op3Lfo?.disconnect()
    }
    for (const f of this.filters) {
      e.cutoffBus.disconnect(f.detune)
      f.disconnect()
    }
    this.modulator.disconnect()
    this.modEnv.disconnect()
    this.indexGain.disconnect()
    this.idxLfo.disconnect()
    this.carrierMix.disconnect()
    this.noiseSrc?.disconnect()
    this.noiseGain?.disconnect()
    this.vca.disconnect()
    e.voiceEnded(this)
  }
}

export class SynthEngine {
  readonly ctx: AudioContext
  patch: Patch
  readonly noiseBuffer: AudioBuffer
  readonly pitchBus: GainNode
  readonly cutoffBus: GainNode
  readonly indexBus: GainNode
  readonly voiceBus: GainNode
  readonly waveform: Tone.Waveform

  private voices: Voice[] = []
  private held: { note: number; velocity: number }[] = []
  private monoVoice: Voice | null = null
  private sustain = false
  /** Notes let go while the sustain pedal was down. */
  private sustained = new Set<number>()
  private bend: ConstantSourceNode
  private vibrato: OscillatorNode
  private vibratoDepth: GainNode

  private ampMod: GainNode
  private panner: StereoPannerNode
  private lfos: LfoNodes[]
  private drive: Tone.Distortion
  private driveTrim: Tone.Gain
  private chorus: Tone.Chorus
  private phaser: Tone.Phaser
  private delay: Tone.FeedbackDelay
  private pingPong: Tone.PingPongDelay
  private reverb: Tone.Reverb
  private master: Tone.Gain
  private limiter: Tone.Limiter
  private reverbTimer: ReturnType<typeof setTimeout> | undefined
  private reverbDecay: number
  private chainKey: string | null = null

  constructor(patch: Patch, destination: Tone.InputNode = Tone.getDestination()) {
    this.patch = patch
    const ctx = (this.ctx = Tone.getContext().rawContext as unknown as AudioContext)

    const len = ctx.sampleRate * 2
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate)
    const data = this.noiseBuffer.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1

    this.pitchBus = ctx.createGain()
    this.cutoffBus = ctx.createGain()
    this.indexBus = ctx.createGain()
    this.voiceBus = ctx.createGain()
    this.ampMod = ctx.createGain()
    this.panner = ctx.createStereoPanner()
    this.voiceBus.connect(this.ampMod).connect(this.panner)

    // Performance controls, outside the patch: pitch bend and mod-wheel vibrato (cents).
    this.bend = ctx.createConstantSource()
    this.bend.offset.value = 0
    this.bend.connect(this.pitchBus)
    this.bend.start()
    this.vibrato = ctx.createOscillator()
    this.vibrato.frequency.value = 5.5
    this.vibratoDepth = ctx.createGain()
    this.vibratoDepth.gain.value = 0
    this.vibrato.connect(this.vibratoDepth).connect(this.pitchBus)
    this.vibrato.start()

    this.lfos = [0, 1].map(() => {
      const osc = ctx.createOscillator()
      const out = ctx.createGain()
      out.gain.value = 0
      osc.connect(out)
      osc.start()
      return { osc, out, dest: null }
    })

    const fx = patch.fx
    this.drive = new Tone.Distortion({ distortion: fx.drive.amount, oversample: '2x' })
    this.driveTrim = new Tone.Gain(1)
    this.chorus = new Tone.Chorus({ frequency: fx.chorus.rate, delayTime: 3.5, depth: fx.chorus.depth, spread: 180 }).start()
    this.phaser = new Tone.Phaser({ frequency: fx.phaser.rate, octaves: fx.phaser.octaves, baseFrequency: 350, Q: 6 })
    this.delay = new Tone.FeedbackDelay({ delayTime: fx.delay.time, feedback: fx.delay.feedback, maxDelay: 2 })
    this.pingPong = new Tone.PingPongDelay({ delayTime: fx.delay.time, feedback: fx.delay.feedback, maxDelay: 2 })
    this.reverbDecay = fx.reverb.decay
    this.reverb = new Tone.Reverb({ decay: fx.reverb.decay, preDelay: 0.02 })
    this.master = new Tone.Gain(1)
    this.limiter = new Tone.Limiter(-1)
    this.waveform = new Tone.Waveform(1024)

    Tone.connect(this.master, this.limiter)
    this.limiter.connect(destination)
    this.master.connect(this.waveform)

    this.applyGlobals(patch)
  }

  /** Waits for the reverb's impulse response (needed for offline rendering). */
  ready(): Promise<void> {
    return this.reverb.ready
  }

  get activeVoices() {
    return this.voices.length
  }

  setPatch(p: Patch) {
    const prev = this.patch
    this.patch = p
    this.applyGlobals(p)
    const t = this.ctx.currentTime
    for (const v of this.voices) if (!v.finished) v.update(p, t)
    if (prev.voice.mode !== p.voice.mode) this.allNotesOff()
  }

  private applyGlobals(p: Patch) {
    const t = this.ctx.currentTime
    smooth(this.voiceBus.gain, p.amp.level * VOICE_HEADROOM, t)
    this.master.gain.rampTo(p.master * p.master, 0.03)

    // LFOs
    const ampDepth = [p.lfo1, p.lfo2].reduce((sum, l) => sum + (l.dest === 'amp' ? l.depth : 0), 0)
    smooth(this.ampMod.gain, 1 - Math.min(1, ampDepth) / 2, t)
    ;[p.lfo1, p.lfo2].forEach((cfg, i) => this.applyLfo(this.lfos[i], cfg, t))

    // Effects
    const fx = p.fx
    // These setters rebuild curves or filters: only when the value changes.
    if (this.drive.distortion !== fx.drive.amount) this.drive.distortion = fx.drive.amount
    this.wireEffects(p)
    this.drive.wet.rampTo(fx.drive.mix, 0.03)
    this.driveTrim.gain.rampTo(1 - 0.55 * fx.drive.amount * fx.drive.mix, 0.03)
    this.chorus.frequency.rampTo(fx.chorus.rate, 0.05)
    if (this.chorus.depth !== fx.chorus.depth) this.chorus.depth = fx.chorus.depth
    this.chorus.wet.rampTo(fx.chorus.mix, 0.03)
    this.phaser.frequency.rampTo(fx.phaser.rate, 0.05)
    if (this.phaser.octaves !== fx.phaser.octaves) this.phaser.octaves = fx.phaser.octaves
    this.phaser.wet.rampTo(fx.phaser.mix, 0.03)
    for (const d of [this.delay, this.pingPong]) {
      d.delayTime.rampTo(fx.delay.time, 0.08)
      d.feedback.rampTo(fx.delay.feedback, 0.03)
    }
    this.delay.wet.rampTo(fx.delay.mix, 0.03)
    this.pingPong.wet.rampTo(fx.delay.mix, 0.03)
    this.reverb.wet.rampTo(fx.reverb.mix, 0.03)
    if (fx.reverb.decay !== this.reverbDecay) {
      // Regenerating the impulse response is expensive: wait until the knob rests.
      this.reverbDecay = fx.reverb.decay
      clearTimeout(this.reverbTimer)
      this.reverbTimer = setTimeout(() => {
        this.reverb.decay = this.reverbDecay
      }, 250)
    }
  }

  /**
   * Only effects that are on are in the signal path. An effect left in it
   * with its mix at 0 still costs its full processing, which on phones is
   * enough to make the audio thread miss its deadlines (crackles); one that is
   * disconnected is not rendered at all.
   */
  private wireEffects(p: Patch) {
    const fx = p.fx
    const chain: { key: string; nodes: Tone.ToneAudioNode[] }[] = [
      { key: 'drive', nodes: fx.drive.on ? [this.drive, this.driveTrim] : [] },
      { key: 'chorus', nodes: fx.chorus.on ? [this.chorus] : [] },
      { key: 'phaser', nodes: fx.phaser.on ? [this.phaser] : [] },
      { key: fx.delay.pingPong ? 'pingpong' : 'delay', nodes: fx.delay.on ? [fx.delay.pingPong ? this.pingPong : this.delay] : [] },
      { key: 'reverb', nodes: fx.reverb.on ? [this.reverb] : [] },
    ]
    const key = chain.filter((c) => c.nodes.length).map((c) => c.key).join('>')
    if (key === this.chainKey) return
    this.chainKey = key
    this.panner.disconnect()
    for (const n of [this.drive, this.driveTrim, this.chorus, this.phaser, this.delay, this.pingPong, this.reverb]) n.disconnect()
    const nodes = chain.flatMap((c) => c.nodes)
    Tone.connect(this.panner, nodes[0] ?? this.master)
    if (nodes.length) Tone.connectSeries(...nodes, this.master)
  }

  private applyLfo(l: LfoNodes, cfg: Lfo, t: number) {
    if (l.osc.type !== cfg.wave) l.osc.type = cfg.wave
    smooth(l.osc.frequency, cfg.rate, t, 0.03)
    const dest = cfg.depth > 0 && cfg.dest !== 'off' ? cfg.dest : null
    if (dest !== l.dest) {
      l.out.disconnect()
      if (dest) l.out.connect(this.lfoTarget(dest) as AudioNode)
      l.dest = dest
    }
    const d = cfg.depth
    const scale: Record<Lfo['dest'], number> = {
      off: 0,
      pitch: d * d * 1200, // cents
      cutoff: d * 4800, // cents
      index: d * 10, // FM index
      amp: d / 2,
      pan: d,
    }
    smooth(l.out.gain, dest ? scale[dest] : 0, t, 0.02)
  }

  private lfoTarget(dest: Exclude<Lfo['dest'], 'off'>): AudioNode | AudioParam {
    switch (dest) {
      case 'pitch':
        return this.pitchBus
      case 'cutoff':
        return this.cutoffBus
      case 'index':
        return this.indexBus
      case 'amp':
        return this.ampMod.gain
      case 'pan':
        return this.panner.pan
    }
  }

  /** Starts a note; `at` (context time) defaults to now. */
  noteOn(note: number, velocity = 0.8, at?: number) {
    const t = at ?? this.ctx.currentTime
    const p = this.patch
    this.held = this.held.filter((h) => h.note !== note)
    this.held.push({ note, velocity })
    this.sustained.delete(note)

    if (p.voice.mode === 'poly') {
      for (const v of this.voices) if (v.note === note && !v.released) v.release(t)
      this.makeRoom(t)
      this.voices.push(new Voice(this, note, velocity, t))
    } else {
      const v = this.monoVoice
      if (v && !v.released && !v.finished) {
        v.glideTo(note, t, p.voice.glide)
        if (p.voice.mode === 'mono') v.trigger(t, velocity, false)
      } else {
        // Glide only between overlapping notes: a note after a gap starts on
        // pitch, so a slide is something you play rather than an accident.
        if (v && !v.finished) v.kill(t)
        this.makeRoom(t)
        this.monoVoice = new Voice(this, note, velocity, t)
        this.voices.push(this.monoVoice)
      }
    }
  }

  noteOff(note: number, at?: number) {
    const t = at ?? this.ctx.currentTime
    const p = this.patch
    this.held = this.held.filter((h) => h.note !== note)
    if (p.voice.mode === 'poly') {
      if (this.sustain) {
        this.sustained.add(note)
        return
      }
      for (const v of this.voices) if (v.note === note && !v.released) v.release(t)
      return
    }
    const v = this.monoVoice
    if (!v || v.released || v.note !== note) return
    const back = this.held[this.held.length - 1]
    if (back) {
      v.glideTo(back.note, t, p.voice.glide)
      if (p.voice.mode === 'mono') v.trigger(t, back.velocity, false)
    } else if (this.sustain) {
      this.sustained.add(note)
    } else {
      v.release(t)
    }
  }

  /** Sustain pedal: while down, notes let go keep sounding until it comes up. */
  setSustain(down: boolean, at?: number) {
    this.sustain = down
    if (down) return
    const t = at ?? this.ctx.currentTime
    const notes = this.sustained
    this.sustained = new Set()
    const isHeld = (n: number) => this.held.some((h) => h.note === n)
    if (this.patch.voice.mode === 'poly') {
      for (const v of this.voices) if (notes.has(v.note) && !v.released && !isHeld(v.note)) v.release(t)
    } else {
      const v = this.monoVoice
      if (v && !v.released && this.held.length === 0) v.release(t)
    }
  }

  /** Pitch bend of every voice, in cents. */
  setPitchBend(cents: number) {
    smooth(this.bend.offset, cents, this.ctx.currentTime, 0.005)
  }

  /** Mod wheel, 0–1: adds vibrato of up to ±50 cents. */
  setModWheel(amount: number) {
    smooth(this.vibratoDepth.gain, amount * 50, this.ctx.currentTime, 0.02)
  }

  allNotesOff() {
    const t = this.ctx.currentTime
    this.held = []
    this.sustained.clear()
    for (const v of this.voices) v.release(t)
  }

  private makeRoom(t: number) {
    const live = this.voices.filter((v) => !v.finished)
    if (live.length < MAX_VOICES) return
    const victim = live.find((v) => v.released) ?? live[0]
    victim.kill(t)
    this.voices = this.voices.filter((v) => v !== victim)
  }

  voiceEnded(v: Voice) {
    this.voices = this.voices.filter((x) => x !== v)
    if (this.monoVoice === v) this.monoVoice = null
  }

  dispose() {
    this.allNotesOff()
    clearTimeout(this.reverbTimer)
    for (const n of [this.bend, this.vibrato]) {
      n.stop()
      n.disconnect()
    }
    this.vibratoDepth.disconnect()
    for (const l of this.lfos) {
      l.osc.stop()
      l.osc.disconnect()
      l.out.disconnect()
    }
    this.voiceBus.disconnect()
    this.ampMod.disconnect()
    this.panner.disconnect()
    for (const n of [this.drive, this.driveTrim, this.chorus, this.phaser, this.delay, this.pingPong, this.reverb, this.master, this.limiter, this.waveform]) n.dispose()
  }
}
