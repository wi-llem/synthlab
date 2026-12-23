// A patch is the complete, serializable description of a synthesizer.
// Everything the engine plays and the UI edits lives here.

import { isModTarget, type ModTarget } from './modTargets'
import { normalizeShape, SINE_SHAPE, type Harmonics } from './waveshape'

// 'custom' plays the oscillator's own drawn or edited `shape`.
export const WAVES = ['sine', 'triangle', 'square', 'sawtooth', 'custom'] as const
export type Wave = (typeof WAVES)[number]
export type StandardWave = Exclude<Wave, 'custom'>

export const FILTER_TYPES = ['lowpass', 'highpass', 'bandpass', 'notch'] as const
export type FilterType = (typeof FILTER_TYPES)[number]

export const LFO_DESTS = ['pitch', 'cutoff', 'index', 'amp', 'pan', 'knob'] as const
export type LfoDest = (typeof LFO_DESTS)[number]

/** The LFOs in a patch. To add one, add it here and to DEFAULT_PATCH. */
export const LFO_KEYS = ['lfo1', 'lfo2', 'lfo3', 'lfo4', 'lfo5'] as const
export type LfoKey = (typeof LFO_KEYS)[number]

// What the carrier is made of:
//   osc       an oscillator (or a unison stack) playing `wave`
//   additive  a sine per harmonic of `shape`, each with its own fade and pitch
export const CARRIER_SOURCES = ['osc', 'additive'] as const
export type CarrierSource = (typeof CARRIER_SOURCES)[number]

// How operator 3 is wired in:
//   stack     op3 → modulator → carrier (op3 makes the modulator's waveform richer)
//   parallel  op3 + modulator → carrier (two independent sets of sidebands)
//   dual      modulator → carrier + op3 (op3 is a second, audible carrier)
export const ALGORITHMS = ['stack', 'parallel', 'dual'] as const
export type Algorithm = (typeof ALGORITHMS)[number]

export const FX_TYPES = ['drive', 'crusher', 'tape', 'chorus', 'phaser', 'delay', 'reverb'] as const
export type FxType = (typeof FX_TYPES)[number]

/** More than this and a phone's audio thread can't keep up. */
export const MAX_FX = 8

/** One effect in the chain. `id` identifies it while it is edited, reordered or removed. */
export type Fx =
  | { id: string; type: 'drive'; on: boolean; amount: number; mix: number }
  | { id: string; type: 'crusher'; on: boolean; bits: number; rate: number; mix: number }
  | { id: string; type: 'tape'; on: boolean; wow: number; flutter: number; tone: number; hiss: number }
  | { id: string; type: 'chorus'; on: boolean; rate: number; depth: number; mix: number }
  | { id: string; type: 'phaser'; on: boolean; rate: number; octaves: number; mix: number }
  | { id: string; type: 'delay'; on: boolean; time: number; feedback: number; pingPong: boolean; mix: number }
  | { id: string; type: 'reverb'; on: boolean; decay: number; mix: number }

export type FxOf<T extends FxType> = Extract<Fx, { type: T }>
type FxParams<T extends FxType> = Omit<FxOf<T>, 'id' | 'type' | 'on'>

export const FX_DEFAULTS: { [T in FxType]: FxParams<T> } = {
  drive: { amount: 0.3, mix: 1 },
  crusher: { bits: 8, rate: 11025, mix: 1 },
  tape: { wow: 0.3, flutter: 0.25, tone: 6000, hiss: 0.15 },
  chorus: { rate: 1.5, depth: 0.5, mix: 0.5 },
  phaser: { rate: 0.5, octaves: 3, mix: 0.5 },
  delay: { time: 0.3, feedback: 0.35, pingPong: true, mix: 0.25 },
  reverb: { decay: 2.5, mix: 0.2 },
}

export const VOICE_MODES = ['poly', 'mono', 'legato'] as const
export type VoiceMode = (typeof VOICE_MODES)[number]

export interface Envelope {
  attack: number // seconds
  decay: number // seconds
  sustain: number // 0..1
  release: number // seconds
}

export interface Lfo {
  on: boolean
  wave: Wave
  shape: Harmonics
  rate: number // Hz
  depth: number // 0..1
  dest: LfoDest
  target: ModTarget | null // the knob it moves when dest is 'knob'
}

export interface Patch extends Record<LfoKey, Lfo> {
  name: string
  carrier: {
    source: CarrierSource
    wave: Wave
    shape: Harmonics
    octave: number // -2..2
    unison: number // 1..4 stacked carriers
    detune: number // unison spread in cents
    // Additive only:
    brightness: number // -1..1, tilts the partials towards the low or the high ones
    oddEven: number // -1 = odd partials only, 1 = even only (plus the first)
    damping: number // 0..1, how much sooner high partials fade
    stretch: number // 0..1, from exact multiples to the partials of a struck bar
  }
  mod: {
    on: boolean
    wave: Wave
    shape: Harmonics
    ratio: number // modulator frequency = note frequency × ratio
    fine: number // cents
    index: number // FM modulation index (depth)
    envAmount: number // 0 = static index, 1 = index fully follows the envelope
    env: Envelope
  }
  op3: {
    on: boolean
    algorithm: Algorithm
    wave: Wave
    shape: Harmonics
    ratio: number // op3 frequency = carrier frequency × ratio
    fine: number // cents
    index: number // FM index when op3 is a modulator (stack, parallel)
    level: number // 0..1, output level when op3 is a carrier (dual)
    envAmount: number // 0 = static index/level, 1 = fully follows op3's envelope
    env: Envelope
  }
  noise: number // 0..1 white noise mixed into the filter
  filter: {
    on: boolean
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
  fx: Fx[] // in signal-chain order
  master: number // 0..1
}

export const DEFAULT_PATCH: Patch = {
  name: 'Init',
  carrier: { source: 'osc', wave: 'sine', shape: SINE_SHAPE, octave: 0, unison: 1, detune: 12, brightness: 0, oddEven: 0, damping: 0, stretch: 0 },
  mod: {
    on: true,
    wave: 'sine',
    shape: SINE_SHAPE,
    ratio: 1,
    fine: 0,
    index: 2,
    envAmount: 0.5,
    env: { attack: 0.005, decay: 0.6, sustain: 0.3, release: 0.5 },
  },
  op3: {
    on: false,
    algorithm: 'stack',
    wave: 'sine',
    shape: SINE_SHAPE,
    ratio: 2,
    fine: 0,
    index: 1,
    level: 0.5,
    envAmount: 0.5,
    env: { attack: 0.005, decay: 0.4, sustain: 0.2, release: 0.5 },
  },
  noise: 0,
  filter: {
    on: true,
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
  lfo1: { on: false, wave: 'sine', shape: SINE_SHAPE, rate: 5, depth: 0, dest: 'pitch', target: null },
  lfo2: { on: false, wave: 'triangle', shape: SINE_SHAPE, rate: 0.5, depth: 0, dest: 'cutoff', target: null },
  lfo3: { on: false, wave: 'sine', shape: SINE_SHAPE, rate: 1, depth: 0, dest: 'pitch', target: null },
  lfo4: { on: false, wave: 'sine', shape: SINE_SHAPE, rate: 1, depth: 0, dest: 'pitch', target: null },
  lfo5: { on: false, wave: 'sine', shape: SINE_SHAPE, rate: 1, depth: 0, dest: 'pitch', target: null },
  fx: [{ id: 'reverb1', type: 'reverb', on: true, ...FX_DEFAULTS.reverb }],
  master: 0.8,
}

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
  const target = isModTarget(l?.target) ? l.target : null
  const known = oneOf(l?.dest, LFO_DESTS, d.dest)
  const dest = known === 'knob' && !target ? d.dest : known
  const depth = clamp(l?.depth, 0, 1, d.depth)
  // Patches from before LFOs had a switch turned one off with its destination or its depth.
  const wasOn = l !== undefined && depth > 0 && (l.dest === undefined || l.dest === dest)
  return {
    on: bool(l?.on, wasOn),
    wave: oneOf(l?.wave, WAVES, d.wave),
    shape: normalizeShape(l?.shape),
    rate: clamp(l?.rate, 0.05, 30, d.rate),
    depth,
    dest,
    target,
  }
}

function normalizeFx(v: unknown): Fx | null {
  const o = obj(v)
  const type = o?.type
  if (!FX_TYPES.includes(type as FxType)) return null
  const id = typeof o?.id === 'string' ? o.id : ''
  const on = bool(o?.on, true)
  switch (type as FxType) {
    case 'drive': {
      const d = FX_DEFAULTS.drive
      return { id, type: 'drive', on, amount: clamp(o?.amount, 0, 1, d.amount), mix: clamp(o?.mix, 0, 1, d.mix) }
    }
    case 'crusher': {
      const d = FX_DEFAULTS.crusher
      return { id, type: 'crusher', on, bits: clamp(o?.bits, 1, 16, d.bits), rate: clamp(o?.rate, 500, 48000, d.rate), mix: clamp(o?.mix, 0, 1, d.mix) }
    }
    case 'tape': {
      const d = FX_DEFAULTS.tape
      return {
        id,
        type: 'tape',
        on,
        wow: clamp(o?.wow, 0, 1, d.wow),
        flutter: clamp(o?.flutter, 0, 1, d.flutter),
        tone: clamp(o?.tone, 1000, 20000, d.tone),
        hiss: clamp(o?.hiss, 0, 1, d.hiss),
      }
    }
    case 'chorus': {
      const d = FX_DEFAULTS.chorus
      return { id, type: 'chorus', on, rate: clamp(o?.rate, 0.05, 10, d.rate), depth: clamp(o?.depth, 0, 1, d.depth), mix: clamp(o?.mix, 0, 1, d.mix) }
    }
    case 'phaser': {
      const d = FX_DEFAULTS.phaser
      return { id, type: 'phaser', on, rate: clamp(o?.rate, 0.05, 10, d.rate), octaves: clamp(o?.octaves, 0.5, 6, d.octaves), mix: clamp(o?.mix, 0, 1, d.mix) }
    }
    case 'delay': {
      const d = FX_DEFAULTS.delay
      return {
        id,
        type: 'delay',
        on,
        time: clamp(o?.time, 0.02, 1.5, d.time),
        feedback: clamp(o?.feedback, 0, 0.9, d.feedback),
        pingPong: bool(o?.pingPong, d.pingPong),
        mix: clamp(o?.mix, 0, 1, d.mix),
      }
    }
    case 'reverb': {
      const d = FX_DEFAULTS.reverb
      return { id, type: 'reverb', on, decay: clamp(o?.decay, 0.2, 6, d.decay), mix: clamp(o?.mix, 0, 1, d.mix) }
    }
  }
}

const FX_ID = /^[a-z0-9]{1,12}$/i

/** Gives every effect a unique id, keeping the ones that are valid. */
function withIds(list: Fx[]): Fx[] {
  const used = new Set<string>()
  return list.map((f) => {
    let id = f.id
    if (!FX_ID.test(id) || used.has(id)) {
      // Deterministic, so a factory preset compares equal to itself after a reload.
      let n = 1
      while (used.has(`${f.type}${n}`)) n++
      id = `${f.type}${n}`
    }
    used.add(id)
    return { ...f, id }
  })
}

function normalizeFxList(v: unknown): Fx[] {
  if (!Array.isArray(v)) return withIds(DEFAULT_PATCH.fx)
  return withIds(v.map(normalizeFx).filter((f): f is Fx => f !== null).slice(0, MAX_FX))
}

/** A new effect with default settings and an id not used in `existing`. */
export function newFx(type: FxType, existing: Fx[]): Fx {
  const used = new Set(existing.map((f) => f.id))
  let id
  do id = Math.random().toString(36).slice(2, 8)
  while (used.has(id))
  return { ...(normalizeFx({ type }) as Fx), id }
}

/** Turns anything (an old saved patch, a shared link) into a valid, complete patch. */
export function normalizePatch(input: unknown): Patch {
  const d = DEFAULT_PATCH
  const p = obj(input)
  const c = obj(p?.carrier)
  const m = obj(p?.mod)
  const o3 = obj(p?.op3)
  const f = obj(p?.filter)
  const a = obj(p?.amp)
  const vo = obj(p?.voice)
  return {
    name: typeof p?.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 40) : d.name,
    carrier: {
      source: oneOf(c?.source, CARRIER_SOURCES, d.carrier.source),
      wave: oneOf(c?.wave, WAVES, d.carrier.wave),
      shape: normalizeShape(c?.shape),
      octave: Math.round(clamp(c?.octave, -2, 2, d.carrier.octave)),
      unison: Math.round(clamp(c?.unison, 1, 4, d.carrier.unison)),
      detune: clamp(c?.detune, 0, 50, d.carrier.detune),
      brightness: clamp(c?.brightness, -1, 1, d.carrier.brightness),
      oddEven: clamp(c?.oddEven, -1, 1, d.carrier.oddEven),
      damping: clamp(c?.damping, 0, 1, d.carrier.damping),
      stretch: clamp(c?.stretch, 0, 1, d.carrier.stretch),
    },
    mod: {
      on: bool(m?.on, d.mod.on),
      wave: oneOf(m?.wave, WAVES, d.mod.wave),
      shape: normalizeShape(m?.shape),
      ratio: clamp(m?.ratio, 0.25, 16, d.mod.ratio),
      fine: clamp(m?.fine, -100, 100, d.mod.fine),
      index: clamp(m?.index, 0, 20, d.mod.index),
      envAmount: clamp(m?.envAmount, 0, 1, d.mod.envAmount),
      env: envelope(m?.env, d.mod.env),
    },
    op3: {
      on: bool(o3?.on, d.op3.on),
      algorithm: oneOf(o3?.algorithm, ALGORITHMS, d.op3.algorithm),
      wave: oneOf(o3?.wave, WAVES, d.op3.wave),
      shape: normalizeShape(o3?.shape),
      ratio: clamp(o3?.ratio, 0.25, 16, d.op3.ratio),
      fine: clamp(o3?.fine, -100, 100, d.op3.fine),
      index: clamp(o3?.index, 0, 20, d.op3.index),
      level: clamp(o3?.level, 0, 1, d.op3.level),
      envAmount: clamp(o3?.envAmount, 0, 1, d.op3.envAmount),
      env: envelope(o3?.env, d.op3.env),
    },
    noise: clamp(p?.noise, 0, 1, d.noise),
    filter: {
      on: bool(f?.on, d.filter.on),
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
    ...(Object.fromEntries(LFO_KEYS.map((k) => [k, lfo(p?.[k], d[k])])) as Record<LfoKey, Lfo>),
    fx: normalizeFxList(p?.fx),
    master: clamp(p?.master, 0, 1, d.master),
  }
}

/** A patch from a partial description, the rest taken from the defaults. */
export function makePatch(partial: DeepPartial<Patch>): Patch {
  const p = deepMerge(DEFAULT_PATCH, partial)
  // An LFO that a preset sets up is on, unless it says otherwise.
  for (const k of LFO_KEYS) if (partial[k]) p[k].on = partial[k].on ?? true
  return normalizePatch(p)
}

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] }

function deepMerge<T>(base: T, over: unknown): T {
  if (!over || typeof over !== 'object') return (over === undefined ? base : over) as T
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) }
  for (const [k, v] of Object.entries(over)) {
    const b = (base as Record<string, unknown>)[k]
    // Lists replace rather than merge: a preset's effects are the whole chain.
    out[k] = b && typeof b === 'object' && !Array.isArray(b) && v && typeof v === 'object' && !Array.isArray(v) ? deepMerge(b, v) : v
  }
  return out as T
}

export function patchesEqual(a: Patch, b: Patch): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
