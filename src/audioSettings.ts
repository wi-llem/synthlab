import * as Tone from 'tone'

/**
 * The audio buffer size, as a latency hint. Smaller buffers answer the keys
 * faster but leave the audio thread less time per block: on a busy phone it
 * then misses deadlines, which is heard as crackles. Phones default to
 * 'balanced'. The context is made once, so a change takes a reload.
 */
export type BufferSetting = 'interactive' | 'balanced' | 'playback'

const KEY = 'synthlab.buffer'

export const BUFFER_OPTIONS: { value: BufferSetting; label: string; title: string }[] = [
  { value: 'interactive', label: 'Fast', title: 'Lowest latency; may crackle on phones' },
  { value: 'balanced', label: 'Balanced', title: 'A little more latency, fewer dropouts' },
  { value: 'playback', label: 'Stable', title: 'Most latency, no dropouts on slow devices' },
]

export function defaultBuffer(): BufferSetting {
  return window.matchMedia('(pointer: coarse)').matches ? 'balanced' : 'interactive'
}

export function loadBuffer(): BufferSetting {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'interactive' || v === 'balanced' || v === 'playback') return v
  } catch {
    // no storage
  }
  return defaultBuffer()
}

export function saveBuffer(v: BufferSetting) {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    // no storage
  }
}

/** Call once, before anything uses Tone's context. */
export function setupAudioContext() {
  Tone.setContext(new Tone.Context({ latencyHint: loadBuffer(), lookAhead: 0.05 }))
}
