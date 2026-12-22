import { useCallback, useEffect, useRef, useState } from 'react'
import type { CurrentState } from './storage'
import { patchesEqual, type Patch } from './synth/patch'

const MAX_STEPS = 100
/** Wheel, arrow-key and MIDI changes this close together (ms) undo as one. */
const MERGE_MS = 600

interface History {
  past: CurrentState[]
  present: CurrentState
  future: CurrentState[]
  /** The step the present belongs to: more edits with this id don't add another. */
  step: number | null
}

const sameSource = (a: CurrentState['source'], b: CurrentState['source']) => a?.kind === b?.kind && a?.name === b?.name

function push(h: History, next: CurrentState, step: number | null): History {
  return { past: [...h.past, h.present].slice(-MAX_STEPS), present: next, future: [], step }
}

function undoStep(h: History): History {
  const prev = h.past.at(-1)
  return prev ? { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future], step: null } : h
}

function redoStep(h: History): History {
  const [next, ...future] = h.future
  return next ? { past: [...h.past, h.present], present: next, future, step: null } : h
}

/** The patch being edited, with undo and redo. The history lasts until the page closes. */
export function usePatchHistory(initial: () => CurrentState) {
  const [history, setHistory] = useState<History>(() => ({ past: [], present: initial(), future: [], step: null }))

  // A drag changes the patch many times a second but should undo as one step,
  // however long it pauses, so steps follow the pointer rather than only time.
  const gesture = useRef({ id: 0, pointers: new Set<number>() })
  const last = useRef({ gesture: 0, time: -Infinity, step: 0 })
  useEffect(() => {
    const g = gesture.current
    const down = (e: PointerEvent) => {
      // Playing notes with one hand must not split a knob drag by the other.
      if ((e.target as Element | null)?.closest?.('.keyboard-area')) return
      g.id++
      g.pointers.add(e.pointerId)
    }
    const up = (e: PointerEvent) => g.pointers.delete(e.pointerId)
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
    return () => {
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
    }
  }, [])

  const edit = useCallback((change: (draft: Patch) => void) => {
    const g = gesture.current
    const l = last.current
    const now = performance.now()
    if (g.id !== l.gesture || (g.pointers.size === 0 && now - l.time > MERGE_MS)) l.step++
    l.gesture = g.id
    l.time = now
    const step = l.step
    setHistory((h) => {
      const patch = structuredClone(h.present.patch)
      change(patch)
      // Tapping the option that is already on is not a step.
      if (patchesEqual(patch, h.present.patch)) return h
      const next = { ...h.present, patch }
      return h.step === step ? { ...h, present: next } : push(h, next, step)
    })
  }, [])

  /** Switches to another sound, as a step of its own. */
  const replace = useCallback((next: CurrentState) => {
    setHistory((h) =>
      sameSource(h.present.source, next.source) && patchesEqual(h.present.patch, next.patch) ? h : push(h, next, null),
    )
  }, [])

  /** Saving renames the sound but doesn't change it, so it isn't a step. */
  const markSaved = useCallback((saved: CurrentState) => {
    setHistory((h) => ({ ...h, present: saved, step: null }))
  }, [])

  /** Detaches every step from a deleted patch, so undo can't bring back a link to it. */
  const forgetSource = useCallback((source: CurrentState['source']) => {
    const detach = (s: CurrentState) => (sameSource(s.source, source) ? { ...s, source: null } : s)
    setHistory((h) => ({ ...h, past: h.past.map(detach), present: detach(h.present), future: h.future.map(detach) }))
  }, [])

  const undo = useCallback(() => setHistory(undoStep), [])
  const redo = useCallback(() => setHistory(redoStep), [])

  return {
    state: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    edit,
    replace,
    markSaved,
    forgetSource,
    undo,
    redo,
  }
}
