import type { Patch } from './patch'
import type { Range } from './scale'

/*
 * The knobs an LFO can be pointed at with its "Knob" destination. An id is the
 * setting's path in the patch, so it survives relabelling a knob or card.
 * Effects aren't here: several of their settings rebuild nodes when they change.
 */

export const RATIOS = [
  0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16,
]

interface Target extends Range {
  /** Shown to people: "Card · Knob". */
  name: string
  /**
   * Only read when a note starts (release: when it ends), so each note takes
   * the LFO's value at that moment. The others move while a note sounds.
   */
  perNote?: true
}

const pct = { min: 0, max: 1 }
const ratio = { min: 0.25, max: 16, steps: RATIOS }
const fine = { min: -100, max: 100, step: 1 }
const index = { min: 0, max: 20, curve: 'pow' } as const
const attack = { min: 0, max: 5, curve: 'pow', perNote: true } as const
const decay = { min: 0, max: 8, curve: 'pow', perNote: true } as const
const sustain = { min: 0, max: 1, perNote: true } as const
const release = { min: 0, max: 10, curve: 'pow', perNote: true } as const

const TARGETS = {
  'carrier.octave': { name: 'Carrier · Octave', min: -2, max: 2, step: 1, perNote: true },
  'carrier.unison': { name: 'Carrier · Unison', min: 1, max: 4, step: 1, perNote: true },
  'carrier.detune': { name: 'Carrier · Spread', min: 0, max: 50 },
  'carrier.brightness': { name: 'Carrier · Brightness', min: -1, max: 1 },
  'carrier.oddEven': { name: 'Carrier · Odd/even', min: -1, max: 1 },
  'carrier.damping': { name: 'Carrier · Damping', ...pct },
  'carrier.stretch': { name: 'Carrier · Stretch', ...pct },
  noise: { name: 'Carrier · Noise', ...pct },
  'mod.ratio': { name: 'Modulator · Ratio', ...ratio },
  'mod.fine': { name: 'Modulator · Fine', ...fine },
  'mod.index': { name: 'Modulator · Index', ...index },
  'mod.envAmount': { name: 'Modulator · Env amt', ...pct, perNote: true },
  'mod.env.attack': { name: 'Modulation envelope · Attack', ...attack },
  'mod.env.decay': { name: 'Modulation envelope · Decay', ...decay },
  'mod.env.sustain': { name: 'Modulation envelope · Sustain', ...sustain },
  'mod.env.release': { name: 'Modulation envelope · Release', ...release },
  'op3.ratio': { name: 'Operator 3 · Ratio', ...ratio },
  'op3.fine': { name: 'Operator 3 · Fine', ...fine },
  'op3.index': { name: 'Operator 3 · Index', ...index },
  'op3.level': { name: 'Operator 3 · Level', ...pct },
  'op3.envAmount': { name: 'Operator 3 · Env amt', ...pct, perNote: true },
  'op3.env.attack': { name: 'Operator 3 envelope · Attack', ...attack },
  'op3.env.decay': { name: 'Operator 3 envelope · Decay', ...decay },
  'op3.env.sustain': { name: 'Operator 3 envelope · Sustain', ...sustain },
  'op3.env.release': { name: 'Operator 3 envelope · Release', ...release },
  'filter.cutoff': { name: 'Filter · Cutoff', min: 20, max: 18000, curve: 'log' },
  'filter.resonance': { name: 'Filter · Reso', ...pct },
  'filter.envAmount': { name: 'Filter · Env amt', min: -5, max: 5, step: 0.1, perNote: true },
  'filter.keyTrack': { name: 'Filter · Key track', ...pct },
  'filter.env.attack': { name: 'Filter envelope · Attack', ...attack },
  'filter.env.decay': { name: 'Filter envelope · Decay', ...decay },
  'filter.env.sustain': { name: 'Filter envelope · Sustain', ...sustain },
  'filter.env.release': { name: 'Filter envelope · Release', ...release },
  'amp.env.attack': { name: 'Amp envelope · Attack', ...attack },
  'amp.env.decay': { name: 'Amp envelope · Decay', ...decay },
  'amp.env.sustain': { name: 'Amp envelope · Sustain', ...sustain },
  'amp.env.release': { name: 'Amp envelope · Release', ...release },
  'voice.glide': { name: 'Voice · Glide', min: 0, max: 1, curve: 'pow', perNote: true },
  'amp.velocity': { name: 'Voice · Velocity', ...pct, perNote: true },
  'amp.level': { name: 'Voice · Level', ...pct },
  master: { name: 'Voice · Master', ...pct },
} satisfies Record<string, Target>

export type ModTarget = keyof typeof TARGETS
export type EnvPath = 'mod.env' | 'op3.env' | 'filter.env' | 'amp.env'

export const modTarget = (id: ModTarget): Target => TARGETS[id]

export const isModTarget = (v: unknown): v is ModTarget => typeof v === 'string' && Object.hasOwn(TARGETS, v)

/** The Knob props for a setting: its range, and the id an LFO can point at. */
export function knobFor(id: ModTarget): Range & { mod: ModTarget } {
  const { min, max, curve, steps, step } = modTarget(id)
  return { min, max, curve, steps, step, mod: id }
}

type Tree = { [k: string]: Tree | number }

export function readTarget(p: Patch, id: ModTarget): number {
  return id.split('.').reduce<Tree | number>((o, k) => (o as Tree)[k], p as unknown as Tree) as number
}

/** A copy of the patch with one setting changed, sharing everything else. */
export function withTarget(p: Patch, id: ModTarget, value: number): Patch {
  const set = (o: Tree, [k, ...rest]: string[]): Tree => ({ ...o, [k]: rest.length ? set(o[k] as Tree, rest) : value })
  return set(p as unknown as Tree, id.split('.')) as unknown as Patch
}
