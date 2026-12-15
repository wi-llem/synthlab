import type { SynthEngine } from './synth/engine'

// A one-clip, 4/4 step sequencer on a 1/16 grid. The sequence is stored apart
// from the patch: it's what you play, not the sound, so switching sounds
// keeps it.

export const STEPS_PER_BAR = 16
export const BAR_OPTIONS = [1, 2, 4] as const
export type Bars = (typeof BAR_OPTIONS)[number]
export const MIN_BPM = 40
export const MAX_BPM = 240
export const LOW_NOTE = 36 // C2
export const HIGH_NOTE = 84 // C6
const MAX_NOTES = 512
const VELOCITY = 0.8

export interface SeqNote {
  pitch: number // MIDI note
  step: number // 0-based, in 1/16 steps from the start of the clip
  length: number // in 1/16 steps
}

export interface Sequence {
  bpm: number
  bars: Bars
  notes: SeqNote[]
}

export const DEFAULT_SEQUENCE: Sequence = { bpm: 120, bars: 1, notes: [] }

const KEY = 'synthlab.sequence'

const int = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback

/** Stored sequences are untrusted, like patches. */
export function normalizeSequence(input: unknown): Sequence {
  const o = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  const maxSteps = STEPS_PER_BAR * BAR_OPTIONS[BAR_OPTIONS.length - 1]
  const seen = new Set<string>()
  const notes: SeqNote[] = []
  for (const n of Array.isArray(o.notes) ? o.notes : []) {
    if (!n || typeof n !== 'object' || notes.length >= MAX_NOTES) continue
    const r = n as Record<string, unknown>
    const inRange = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
    // Out-of-range notes are dropped, not clamped: moving them would change the music.
    if (!inRange(r.pitch, LOW_NOTE, HIGH_NOTE) || !inRange(r.step, 0, maxSteps - 1)) continue
    const note = { pitch: r.pitch as number, step: r.step as number, length: int(r.length, 1, maxSteps, 1) }
    const key = `${note.pitch}:${note.step}`
    if (seen.has(key)) continue
    seen.add(key)
    notes.push(note)
  }
  return {
    bpm: int(o.bpm, MIN_BPM, MAX_BPM, DEFAULT_SEQUENCE.bpm),
    bars: BAR_OPTIONS.includes(o.bars as Bars) ? (o.bars as Bars) : DEFAULT_SEQUENCE.bars,
    notes,
  }
}

export function loadSequence(): Sequence {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return normalizeSequence(JSON.parse(raw))
  } catch {
    // no storage, or not JSON
  }
  return DEFAULT_SEQUENCE
}

export function saveSequence(s: Sequence) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // no storage, or full
  }
}

const LOOKAHEAD = 0.12 // seconds of notes handed to the engine ahead of time
const TICK_MS = 25

/**
 * Plays a sequence in a loop. Timers in a page are late by tens of
 * milliseconds whenever the UI is busy, so notes are scheduled ahead on the
 * audio clock instead of being played from the timer itself: the timer only
 * has to wake up before the lookahead runs out.
 */
export class SequencePlayer {
  private timer: ReturnType<typeof setInterval> | undefined
  private nextStep = 0 // counts up across loops
  private nextTime = 0
  private offs: { pitch: number; time: number }[] = []
  /** Recently scheduled step starts, for the playhead. */
  private marks: { step: number; time: number }[] = []
  private readonly getEngine: () => SynthEngine
  private seq: Sequence

  constructor(getEngine: () => SynthEngine, seq: Sequence) {
    this.getEngine = getEngine
    this.seq = seq
  }

  get playing() {
    return this.timer !== undefined
  }

  /** Changes take effect from the next step scheduled, so edits and tempo changes apply while playing. */
  setSequence(seq: Sequence) {
    this.seq = seq
  }

  start() {
    if (this.playing) return
    const engine = this.getEngine()
    this.nextStep = 0
    this.nextTime = engine.ctx.currentTime + 0.06
    this.offs = []
    this.marks = []
    this.tick()
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  stop() {
    if (!this.playing) return
    clearInterval(this.timer)
    this.timer = undefined
    this.offs = []
    this.marks = []
    this.getEngine().allNotesOff()
  }

  /** Where the playhead is now, in steps from the start of the clip, or null when stopped. */
  position(): number | null {
    if (!this.playing) return null
    const now = this.getEngine().ctx.currentTime
    let mark: { step: number; time: number } | undefined
    for (const m of this.marks) if (m.time <= now) mark = m
    if (!mark) return null
    const total = this.seq.bars * STEPS_PER_BAR
    return (mark.step + Math.min(1, (now - mark.time) / this.stepLength())) % total
  }

  private stepLength() {
    return 60 / this.seq.bpm / 4
  }

  private tick() {
    const engine = this.getEngine()
    const horizon = engine.ctx.currentTime + LOOKAHEAD
    // The engine tracks held notes as calls arrive, so every note-on and
    // note-off must reach it in time order, note-offs first at equal times
    // (a note repeated back to back must end before it starts again).
    while (this.nextTime < horizon) {
      const t = this.nextTime
      this.flushOffs(engine, t)
      const total = this.seq.bars * STEPS_PER_BAR
      const step = this.nextStep % total
      const dur = this.stepLength()
      for (const n of this.seq.notes) {
        if (n.step !== step) continue
        engine.noteOn(n.pitch, VELOCITY, t)
        // A note that runs past the loop end stops there.
        const len = Math.min(n.length, total - step)
        this.offs.push({ pitch: n.pitch, time: t + len * dur })
      }
      this.marks.push({ step, time: t })
      if (this.marks.length > 16) this.marks.shift()
      this.nextStep++
      this.nextTime = t + dur
    }
    // Safe: every note-on still to come is at or after the horizon.
    this.flushOffs(engine, horizon)
  }

  private flushOffs(engine: SynthEngine, until: number) {
    const due = this.offs.filter((o) => o.time <= until).sort((a, b) => a.time - b.time)
    if (!due.length) return
    this.offs = this.offs.filter((o) => o.time > until)
    for (const o of due) engine.noteOff(o.pitch, o.time)
  }
}
