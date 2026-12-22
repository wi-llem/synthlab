import { useSyncExternalStore } from 'react'

/**
 * The notes being played right now, from the on-screen keyboard, the computer
 * keyboard or MIDI. A store rather than App state, so a key press re-renders
 * only the components that show held notes, not the whole editor.
 */
export class HeldNotes {
  private notes: ReadonlySet<number> = new Set()
  private listeners = new Set<() => void>()

  press(note: number) {
    if (this.notes.has(note)) return
    this.set(new Set(this.notes).add(note))
  }

  release(note: number) {
    if (!this.notes.has(note)) return
    const next = new Set(this.notes)
    next.delete(note)
    this.set(next)
  }

  clear() {
    if (this.notes.size) this.set(new Set())
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  snapshot = () => this.notes

  private set(notes: ReadonlySet<number>) {
    this.notes = notes
    for (const l of this.listeners) l()
  }
}

export function useHeldNotes(store: HeldNotes) {
  return useSyncExternalStore(store.subscribe, store.snapshot)
}
