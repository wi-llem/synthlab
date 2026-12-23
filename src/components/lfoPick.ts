import { createContext, useContext } from 'react'
import type { ModTarget } from '../synth/modTargets'
import { LFO_KEYS, type LfoKey } from '../synth/patch'

/** "LFO 3" */
export const lfoName = (k: LfoKey) => `LFO ${LFO_KEYS.indexOf(k) + 1}`

/** Picking the knob an LFO moves: while it's on, tapping a knob chooses it instead of turning it. */
export interface LfoPick {
  picking: LfoKey | null
  /** What the LFO being set up moves now. */
  current: ModTarget | null
  start: (lfo: LfoKey) => void
  pick: (target: ModTarget) => void
}

const Ctx = createContext<LfoPick | null>(null)
export const LfoPickProvider = Ctx.Provider
export const useLfoPick = () => useContext(Ctx)
