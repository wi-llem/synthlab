import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import {
  BAR_OPTIONS,
  HIGH_NOTE,
  LOW_NOTE,
  MAX_BPM,
  MIN_BPM,
  SequencePlayer,
  STEPS_PER_BAR,
  loadSequence,
  saveSequence,
  type Bars,
  type SeqNote,
} from '../sequencer'
import { useHeldNotes, type HeldNotes } from '../heldNotes'
import type { SynthEngine } from '../synth/engine'
import { Segmented } from './controls'

const CELL_W = 24
const ROW_H = 18
const ROWS = HIGH_NOTE - LOW_NOTE + 1
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const isBlack = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12)
const noteName = (pitch: number) => `${NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`

const LENGTHS: { value: number; label: string }[] = [
  { value: 1, label: '1/16' },
  { value: 2, label: '1/8' },
  { value: 4, label: '1/4' },
  { value: 8, label: '1/2' },
  { value: 16, label: '1' },
]

/** A press that moves less than this is a tap; more, and the grid scrolls instead. */
const TAP_SLOP = 8

export function SequencerPanel({ getEngine, heldNotes }: { getEngine: () => SynthEngine; heldNotes: HeldNotes }) {
  const held = useHeldNotes(heldNotes)
  const prevHeld = useRef(held)
  const [seq, setSeq] = useState(loadSequence)
  const [playing, setPlaying] = useState(false)
  const [noteLength, setNoteLength] = useState(1)
  const [bpmText, setBpmText] = useState(String(seq.bpm))
  const playerRef = useRef<SequencePlayer | null>(null)
  const getEngineRef = useRef(getEngine)
  const scrollRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    getEngineRef.current = getEngine
  }, [getEngine])

  // Bring a note you just played into view, so its lit key is never off-screen.
  useEffect(() => {
    const pressed = [...held].filter((n) => !prevHeld.current.has(n) && n >= LOW_NOTE && n <= HIGH_NOTE)
    prevHeld.current = held
    const el = scrollRef.current
    // offsetParent is null while the sequencer is hidden behind another tab.
    if (!pressed.length || !el || !el.offsetParent) return
    const top = (HIGH_NOTE - pressed[pressed.length - 1]) * ROW_H
    if (top < el.scrollTop || top + ROW_H > el.scrollTop + el.clientHeight) {
      el.scrollTo({ top: top - (el.clientHeight - ROW_H) / 2, behavior: 'smooth' })
    }
  }, [held])

  const player = () => (playerRef.current ??= new SequencePlayer(() => getEngineRef.current(), seq))

  useEffect(() => {
    playerRef.current?.setSequence(seq)
    const t = setTimeout(() => saveSequence(seq), 300)
    return () => clearTimeout(t)
  }, [seq])

  // Page timers are throttled in background tabs, which would make playback stutter: stop instead.
  useEffect(() => {
    const onHide = () => {
      if (!document.hidden) return
      playerRef.current?.stop()
      setPlaying(false)
    }
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      playerRef.current?.stop()
    }
  }, [])

  // The playhead moves every frame: set its style directly rather than re-rendering.
  useEffect(() => {
    if (!playing) return
    const el = playheadRef.current
    let raf = 0
    const frame = () => {
      const pos = playerRef.current?.position()
      if (el) {
        el.style.display = pos == null ? 'none' : 'block'
        if (pos != null) el.style.transform = `translateX(${pos * CELL_W}px)`
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      if (el) el.style.display = 'none'
    }
  }, [playing])

  // Start scrolled to the middle of the range (around C4), where most melodies sit.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = (HIGH_NOTE - 67) * ROW_H
  }, [])

  const toggle = () => {
    const p = player()
    if (p.playing) p.stop()
    else p.start()
    setPlaying(p.playing)
  }

  const setBpm = (bpm: number) => {
    const v = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)))
    setSeq((s) => ({ ...s, bpm: v }))
    setBpmText(String(v))
  }

  const audition = (pitch: number) => {
    if (playerRef.current?.playing) return
    const engine = getEngineRef.current()
    engine.noteOn(pitch, 0.8)
    engine.noteOff(pitch, engine.ctx.currentTime + 0.25)
  }

  // --- Grid gestures ---------------------------------------------------------

  const total = seq.bars * STEPS_PER_BAR
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const resize = useRef<{ note: SeqNote; x: number; length: number } | null>(null)

  const cellAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { step: Math.floor((e.clientX - r.left) / CELL_W), pitch: HIGH_NOTE - Math.floor((e.clientY - r.top) / ROW_H) }
  }

  const noteAt = (pitch: number, step: number) => seq.notes.find((n) => n.pitch === pitch && step >= n.step && step < n.step + n.length && n.step < total)

  const onGridDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    press.current = { x: e.clientX, y: e.clientY, moved: false }
  }
  const onGridMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > TAP_SLOP) p.moved = true
  }
  const onGridUp = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current
    press.current = null
    if (!p || p.moved) return
    const { step, pitch } = cellAt(e)
    if (step < 0 || step >= total || pitch < LOW_NOTE || pitch > HIGH_NOTE) return
    const hit = noteAt(pitch, step)
    if (hit) {
      setSeq((s) => ({ ...s, notes: s.notes.filter((n) => n !== hit) }))
    } else {
      const note = { pitch, step, length: Math.min(noteLength, total - step) }
      setSeq((s) => ({ ...s, notes: [...s.notes.filter((n) => !(n.pitch === pitch && n.step === step)), note] }))
      audition(pitch)
    }
  }

  const onHandleDown = (e: PointerEvent<HTMLDivElement>, note: SeqNote) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    resize.current = { note, x: e.clientX, length: note.length }
  }
  const onHandleMove = (e: PointerEvent<HTMLDivElement>) => {
    const r = resize.current
    if (!r) return
    const length = Math.max(1, Math.min(total - r.note.step, r.length + Math.round((e.clientX - r.x) / CELL_W)))
    if (length === r.note.length) return
    const next = { ...r.note, length }
    setSeq((s) => ({ ...s, notes: s.notes.map((n) => (n === r.note ? next : n)) }))
    r.note = next
  }
  const onHandleUp = () => (resize.current = null)

  const visible = seq.notes.filter((n) => n.step < total)

  return (
    <div className="seq">
      <div className="seq-transport">
        <button type="button" className={`seq-play${playing ? ' on' : ''}`} onClick={toggle} aria-label={playing ? 'Stop' : 'Play'}>
          {playing ? '■' : '▶'}
        </button>
        <div className="seq-bpm" role="group" aria-label="Tempo">
          <button type="button" onClick={() => setBpm(seq.bpm - 1)} aria-label="Slower">
            −
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={MIN_BPM}
            max={MAX_BPM}
            value={bpmText}
            aria-label="BPM"
            onChange={(e) => {
              setBpmText(e.target.value)
              const v = Number(e.target.value)
              if (v >= MIN_BPM && v <= MAX_BPM) setSeq((s) => ({ ...s, bpm: Math.round(v) }))
            }}
            onBlur={() => setBpm(Number(bpmText) || seq.bpm)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          <button type="button" onClick={() => setBpm(seq.bpm + 1)} aria-label="Faster">
            +
          </button>
          <span>BPM</span>
        </div>
        <span className="seq-sig" title="Time signature">
          4/4
        </span>
        <button type="button" className="seq-clear" disabled={!seq.notes.length} onClick={() => setSeq((s) => ({ ...s, notes: [] }))}>
          Clear
        </button>
      </div>
      <div className="seq-options">
        <label>
          <span>Bars</span>
          <Segmented<Bars> label="Loop length in bars" small options={BAR_OPTIONS.map((b) => ({ value: b, label: String(b) }))} value={seq.bars} onChange={(bars) => setSeq((s) => ({ ...s, bars }))} />
        </label>
        <label>
          <span>Note</span>
          <Segmented<number> label="Length of new notes" small options={LENGTHS} value={noteLength} onChange={setNoteLength} />
        </label>
      </div>

      <div className="seq-scroll" ref={scrollRef}>
        <div className="seq-roll" style={{ width: 44 + total * CELL_W, height: ROWS * ROW_H }}>
          <div className="seq-keys">
            {Array.from({ length: ROWS }, (_, i) => {
              const pitch = HIGH_NOTE - i
              return (
                <button key={pitch} type="button" className={`seq-key${isBlack(pitch) ? ' black' : ''}${held.has(pitch) ? ' lit' : ''}`} style={{ height: ROW_H }} onClick={() => audition(pitch)} tabIndex={-1}>
                  {pitch % 12 === 0 ? noteName(pitch) : ''}
                </button>
              )
            })}
          </div>
          <div
            className="seq-grid"
            style={{ width: total * CELL_W, height: ROWS * ROW_H, ['--cell' as string]: `${CELL_W}px` }}
            onPointerDown={onGridDown}
            onPointerMove={onGridMove}
            onPointerUp={onGridUp}
            onPointerCancel={() => (press.current = null)}
            role="group"
            aria-label="Piano roll: tap to add or remove a note, drag a note's right edge to change its length"
          >
            {Array.from({ length: ROWS }, (_, i) =>
              isBlack(HIGH_NOTE - i) ? <div key={i} className="seq-row-black" style={{ top: i * ROW_H, height: ROW_H }} /> : null,
            )}
            {Array.from({ length: ROWS }, (_, i) =>
              (HIGH_NOTE - i) % 12 === 0 && HIGH_NOTE - i !== LOW_NOTE ? <div key={`o${i}`} className="seq-octave" style={{ top: (i + 1) * ROW_H - 1 }} /> : null,
            )}
            {visible.map((n) => (
              <div
                key={`${n.pitch}:${n.step}`}
                className="seq-note"
                style={{ left: n.step * CELL_W, top: (HIGH_NOTE - n.pitch) * ROW_H, width: Math.min(n.length, total - n.step) * CELL_W - 1, height: ROW_H - 1 }}
                title={noteName(n.pitch)}
              >
                <div className="seq-note-handle" onPointerDown={(e) => onHandleDown(e, n)} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp} />
              </div>
            ))}
            <div className="seq-playhead" ref={playheadRef} />
          </div>
        </div>
      </div>
    </div>
  )
}
