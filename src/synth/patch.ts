// A patch is the complete, serializable description of a synthesizer.
// Everything the engine plays and the UI edits lives here.

export const WAVES = ['sine', 'triangle', 'square', 'sawtooth'] as const
export type Wave = (typeof WAVES)[number]

export const FILTER_TYPES = ['lowpass', 'highpass', 'bandpass', 'notch'] as const
export type FilterType = (typeof FILTER_TYPES)[number]

export const LFO_DESTS = ['off', 'pitch', 'cutoff', 'index', 'amp', 'pan'] as const
export type LfoDest = (typeof LFO_DESTS)[number]

export const VOICE_MODES = ['poly', 'mono', 'legato'] as const
export type VoiceMode = (typeof VOICE_MODES)[number]

export interface Envelope {
  attack: number // seconds
  decay: number // seconds
  sustain: number // 0..1
  release: number // seconds
}

export interface Lfo {
  wave: Wave
  rate: number // Hz
  depth: number // 0..1
  dest: LfoDest
}

export interface Patch {
  name: string
  carrier: {
    wave: Wave
    octave: number // -2..2
    unison: number // 1..4 stacked carriers
    detune: number // unison spread in cents
  }
  mod: {
    wave: Wave
    ratio: number // modulator frequency = note frequency × ratio
    fine: number // cents
    index: number // FM modulation index (depth)
    envAmount: number // 0 = static index, 1 = index fully follows the envelope
    env: Envelope
  }
  noise: number // 0..1 white noise mixed into the filter
  filter: {
    type: FilterType
    slope: 12 | 24
    cutoff: number // Hz
    resonance: number // 0..1
    envAmount: number // octaves, -5..5
    keyTrack: number // 0..1
    env: Envelope
  }
  amp: {
    level: number // 0..1
    velocity: number // velocity sensitivity 0..1
    env: Envelope
  }
  voice: {
    mode: VoiceMode
    glide: number // seconds (mono/legato)
  }
  lfo1: Lfo
  lfo2: Lfo
  fx: {
    drive: { on: boolean; amount: number; mix: number }
    chorus: { on: boolean; rate: number; depth: number; mix: number }
    phaser: { on: boolean; rate: number; octaves: number; mix: number }
    delay: { on: boolean; time: number; feedback: number; pingPong: boolean; mix: number }
    reverb: { on: boolean; decay: number; mix: number }
  }
  master: number // 0..1
}

export const DEFAULT_PATCH: Patch = {
  name: 'Init',
  carrier: { wave: 'sine', octave: 0, unison: 1, detune: 12 },
  mod: {
    wave: 'sine',
    ratio: 1,
    fine: 0,
    index: 2,
    envAmount: 0.5,
    env: { attack: 0.005, decay: 0.6, sustain: 0.3, release: 0.5 },
  },
  noise: 0,
  filter: {
    type: 'lowpass',
    slope: 12,
    cutoff: 8000,
    resonance: 0.1,
    envAmount: 0,
    keyTrack: 0.3,
    env: { attack: 0.01, decay: 0.4, sustain: 0.5, release: 0.5 },
  },
  amp: {
    level: 0.8,
    velocity: 0.5,
    env: { attack: 0.005, decay: 0.3, sustain: 0.7, release: 0.4 },
  },
  voice: { mode: 'poly', glide: 0.08 },
  lfo1: { wave: 'sine', rate: 5, depth: 0, dest: 'pitch' },
  lfo2: { wave: 'triangle', rate: 0.5, depth: 0, dest: 'cutoff' },
  fx: {
    drive: { on: false, amount: 0.3, mix: 1 },
    chorus: { on: false, rate: 1.5, depth: 0.5, mix: 0.5 },
    phaser: { on: false, rate: 0.5, octaves: 3, mix: 0.5 },
    delay: { on: false, time: 0.3, feedback: 0.35, pingPong: true, mix: 0.25 },
    reverb: { on: true, decay: 2.5, mix: 0.2 },
  },
  master: 0.8,
}

export const RATIOS = [
  0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16,
]

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback

const oneOf = <T extends string | number>(v: unknown, options: readonly T[], fallback: T): T =>
  options.includes(v as T) ? (v as T) : fallback

const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)

type Loose = Record<string, unknown> | undefined
const obj = (v: unknown): Loose =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined

function envelope(v: unknown, d: Envelope): Envelope {
  const e = obj(v)
  return {
    attack: clamp(e?.attack, 0, 10, d.attack),
    decay: clamp(e?.decay, 0, 10, d.decay),
    sustain: clamp(e?.sustain, 0, 1, d.sustain),
    release: clamp(e?.release, 0, 15, d.release),
  }
}

function lfo(v: unknown, d: Lfo): Lfo {
  const l = obj(v)
  return {
    wave: oneOf(l?.wave, WAVES, d.wave),
    rate: clamp(l?.rate, 0.05, 30, d.rate),
    depth: clamp(l?.depth, 0, 1, d.depth),
    dest: oneOf(l?.dest, LFO_DESTS, d.dest),
  }
}

/** Turns anything (an old saved patch, a shared link) into a valid, complete patch. */
export function normalizePatch(input: unknown): Patch {
  const d = DEFAULT_PATCH
  const p = obj(input)
  const c = obj(p?.carrier)
  const m = obj(p?.mod)
  const f = obj(p?.filter)
  const a = obj(p?.amp)
  const vo = obj(p?.voice)
  const fx = obj(p?.fx)
  const dr = obj(fx?.drive)
  const ch = obj(fx?.chorus)
  const ph = obj(fx?.phaser)
  const de = obj(fx?.delay)
  const rv = obj(fx?.reverb)
  return {
    name: typeof p?.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 40) : d.name,
    carrier: {
      wave: oneOf(c?.wave, WAVES, d.carrier.wave),
      octave: Math.round(clamp(c?.octave, -2, 2, d.carrier.octave)),
      unison: Math.round(clamp(c?.unison, 1, 4, d.carrier.unison)),
      detune: clamp(c?.detune, 0, 50, d.carrier.detune),
    },
    mod: {
      wave: oneOf(m?.wave, WAVES, d.mod.wave),
      ratio: clamp(m?.ratio, 0.25, 16, d.mod.ratio),
      fine: clamp(m?.fine, -100, 100, d.mod.fine),
      index: clamp(m?.index, 0, 20, d.mod.index),
      envAmount: clamp(m?.envAmount, 0, 1, d.mod.envAmount),
      env: envelope(m?.env, d.mod.env),
    },
    noise: clamp(p?.noise, 0, 1, d.noise),
    filter: {
      type: oneOf(f?.type, FILTER_TYPES, d.filter.type),
      slope: oneOf(f?.slope, [12, 24] as const, d.filter.slope),
      cutoff: clamp(f?.cutoff, 20, 18000, d.filter.cutoff),
      resonance: clamp(f?.resonance, 0, 1, d.filter.resonance),
      envAmount: clamp(f?.envAmount, -5, 5, d.filter.envAmount),
      keyTrack: clamp(f?.keyTrack, 0, 1, d.filter.keyTrack),
      env: envelope(f?.env, d.filter.env),
    },
    amp: {
      level: clamp(a?.level, 0, 1, d.amp.level),
      velocity: clamp(a?.velocity, 0, 1, d.amp.velocity),
      env: envelope(a?.env, d.amp.env),
    },
    voice: {
      mode: oneOf(vo?.mode, VOICE_MODES, d.voice.mode),
      glide: clamp(vo?.glide, 0, 2, d.voice.glide),
    },
    lfo1: lfo(p?.lfo1, d.lfo1),
    lfo2: lfo(p?.lfo2, d.lfo2),
    fx: {
      drive: {
        on: bool(dr?.on, d.fx.drive.on),
        amount: clamp(dr?.amount, 0, 1, d.fx.drive.amount),
        mix: clamp(dr?.mix, 0, 1, d.fx.drive.mix),
      },
      chorus: {
        on: bool(ch?.on, d.fx.chorus.on),
        rate: clamp(ch?.rate, 0.05, 10, d.fx.chorus.rate),
        depth: clamp(ch?.depth, 0, 1, d.fx.chorus.depth),
        mix: clamp(ch?.mix, 0, 1, d.fx.chorus.mix),
      },
      phaser: {
        on: bool(ph?.on, d.fx.phaser.on),
        rate: clamp(ph?.rate, 0.05, 10, d.fx.phaser.rate),
        octaves: clamp(ph?.octaves, 0.5, 6, d.fx.phaser.octaves),
        mix: clamp(ph?.mix, 0, 1, d.fx.phaser.mix),
      },
      delay: {
        on: bool(de?.on, d.fx.delay.on),
        time: clamp(de?.time, 0.02, 1.5, d.fx.delay.time),
        feedback: clamp(de?.feedback, 0, 0.9, d.fx.delay.feedback),
        pingPong: bool(de?.pingPong, d.fx.delay.pingPong),
        mix: clamp(de?.mix, 0, 1, d.fx.delay.mix),
      },
      reverb: {
        on: bool(rv?.on, d.fx.reverb.on),
        decay: clamp(rv?.decay, 0.2, 12, d.fx.reverb.decay),
        mix: clamp(rv?.mix, 0, 1, d.fx.reverb.mix),
      },
    },
    master: clamp(p?.master, 0, 1, d.master),
  }
}

/** A patch from a partial description, the rest taken from the defaults. */
export function makePatch(partial: DeepPartial<Patch>): Patch {
  return normalizePatch(deepMerge(DEFAULT_PATCH, partial))
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

function deepMerge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== 'object') return (over === undefined ? base : over) as T
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [k, v] of Object.entries(over)) {
    const b = (base as Record<string, unknown>)[k]
    out[k] = b && typeof b === 'object' && v && typeof v === 'object' ? deepMerge(b, v) : v
  }
  return out as T
}

export function patchesEqual(a: Patch, b: Patch): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
