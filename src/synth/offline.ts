import * as Tone from 'tone'
import { SynthEngine } from './engine'
import type { Patch } from './patch'

export interface NoteEvent {
  note: number
  velocity?: number
  start: number
  end: number
}

/** Renders a patch playing the given notes, faster than real time (tests, previews). */
export async function renderPatch(patch: Patch, notes: NoteEvent[], duration: number): Promise<Tone.ToneAudioBuffer> {
  return Tone.Offline(async () => {
    const engine = new SynthEngine(patch)
    await engine.ready()
    for (const n of notes) {
      engine.noteOn(n.note, n.velocity ?? 0.8, n.start)
      engine.noteOff(n.note, n.end)
    }
  }, duration, 2, 44100)
}

/** Peak and RMS (over the whole buffer, both channels) plus a check for NaN. */
export function measure(buffer: Tone.ToneAudioBuffer) {
  let peak = 0
  let sum = 0
  let n = 0
  let nan = false
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const d = buffer.getChannelData(c)
    for (let i = 0; i < d.length; i++) {
      const v = d[i]
      if (Number.isNaN(v)) nan = true
      peak = Math.max(peak, Math.abs(v))
      sum += v * v
      n++
    }
  }
  return { peak, rms: Math.sqrt(sum / n), nan }
}
