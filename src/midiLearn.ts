import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

/**
 * MIDI learn: a controller (CC) on a MIDI device drives a knob.
 *
 * Every knob registers itself under an id made of its card's title and its
 * label ("Filter/Cutoff"), which is unique and stays the same across visits.
 * All panels are always mounted (tabs only hide them), so every knob can be
 * driven, whichever tab is showing. A CC value goes through the knob's own
 * scaling (log, steps, …), exactly as if it were dragged to that position.
 *
 * Assignments belong to the player's setup, not to a sound: they're kept
 * across patches, in localStorage.
 */

const KEY = 'synthlab.midi.cc'

/** Sustain pedal and channel mode messages (all notes off, …) are never learnt. */
export const learnable = (cc: number) => cc !== 64 && cc < 120

/** cc number → knob id */
export type CcMap = Record<number, string>

function loadMap(): CcMap {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown
    if (!m || typeof m !== 'object') return {}
    return Object.fromEntries(
      Object.entries(m).filter(([cc, id]) => learnable(Number(cc)) && Number(cc) >= 0 && typeof id === 'string'),
    ) as CcMap
  } catch {
    return {}
  }
}

function saveMap(m: CcMap) {
  try {
    localStorage.setItem(KEY, JSON.stringify(m))
  } catch {
    // no storage
  }
}

/** A knob id shown to people: "Filter · Cutoff". */
export const knobName = (id: string) => id.replace('/', ' · ')

interface Target {
  /** Moves the knob to a position, 0–1, along its own scale. */
  setPos: (pos: number) => void
}

export interface MidiLearn {
  learning: boolean
  /** The knob waiting for a controller. */
  armed: string | null
  map: CcMap
  setLearning: (on: boolean) => void
  /** Picks the knob the next controller moved will drive (again: un-picks it). */
  arm: (id: string) => void
  unassign: (cc: number) => void
  clear: () => void
  register: (id: string, target: Target) => () => void
}

const Ctx = createContext<MidiLearn | null>(null)
export const MidiLearnProvider = Ctx.Provider
export const useMidiLearnContext = () => useContext(Ctx)

/** The title of the card a knob is in, to make its id. */
const ScopeCtx = createContext('')
export const KnobScope = ScopeCtx.Provider
export const useKnobScope = () => useContext(ScopeCtx)

export function useMidiLearn(onLearnt: (cc: number, id: string) => void) {
  const [learning, setLearningState] = useState(false)
  const [armed, setArmed] = useState<string | null>(null)
  const [map, setMap] = useState(loadMap)
  const targets = useRef(new Map<string, Target>())
  const mapRef = useRef(map)
  const armedRef = useRef(armed)
  const onLearntRef = useRef(onLearnt)
  useEffect(() => {
    mapRef.current = map
    armedRef.current = armed
    onLearntRef.current = onLearnt
  })

  const update = useCallback((m: CcMap) => {
    mapRef.current = m
    setMap(m)
    saveMap(m)
  }, [])

  const setLearning = useCallback((on: boolean) => {
    setLearningState(on)
    setArmed(null)
    armedRef.current = null
  }, [])

  const arm = useCallback((id: string) => {
    setArmed((a) => {
      const next = a === id ? null : id
      armedRef.current = next
      return next
    })
  }, [])

  const unassign = useCallback(
    (cc: number) => {
      const m = { ...mapRef.current }
      delete m[cc]
      update(m)
    },
    [update],
  )

  const clear = useCallback(() => update({}), [update])

  const register = useCallback((id: string, target: Target) => {
    if (import.meta.env.DEV && targets.current.has(id)) console.warn(`Two knobs share the MIDI learn id “${id}”`)
    targets.current.set(id, target)
    return () => {
      if (targets.current.get(id) === target) targets.current.delete(id)
    }
  }, [])

  // CC messages come faster than the screen redraws: apply the latest value
  // of each knob once per frame.
  const pending = useRef(new Map<string, number>())
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  /** Handles a control change (value 0–1); false if it's not assigned to a knob. */
  const controlChange = useCallback(
    (cc: number, value: number): boolean => {
      if (!learnable(cc)) return false
      const a = armedRef.current
      if (a) {
        const m = Object.fromEntries(Object.entries(mapRef.current).filter(([, id]) => id !== a)) as CcMap
        m[cc] = a
        update(m)
        armedRef.current = null
        setArmed(null)
        onLearntRef.current(cc, a)
        return true
      }
      const id = mapRef.current[cc]
      if (!id) return false
      pending.current.set(id, value)
      if (!frame.current) {
        frame.current = requestAnimationFrame(() => {
          frame.current = 0
          for (const [k, v] of pending.current) targets.current.get(k)?.setPos(v)
          pending.current.clear()
        })
      }
      return true
    },
    [update],
  )

  const learn: MidiLearn = useMemo(
    () => ({ learning, armed, map, setLearning, arm, unassign, clear, register }),
    [learning, armed, map, setLearning, arm, unassign, clear, register],
  )
  return { learn, controlChange }
}
