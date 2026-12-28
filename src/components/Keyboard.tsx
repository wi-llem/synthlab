import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

interface Props {
  onNoteOn: (note: number, velocity: number) => void
  onNoteOff: (note: number) => void
  /** Notes played elsewhere (MIDI), shown as pressed. */
  externalNotes?: ReadonlySet<number>
}

const BLACK = new Set([1, 3, 6, 8, 10])
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const MIN_KEY_WIDTH = 46

// Computer keyboard: two rows like a piano (a = C, w = C♯, …)
const KEYMAP: Record<string, number> = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ';': 16, "'": 17,
}

export function Keyboard({ onNoteOn, onNoteOff, externalNotes }: Props) {
  const [octave, setOctave] = useState(4)
  const [whiteCount, setWhiteCount] = useState(10)
  const [active, setActive] = useState<Set<number>>(new Set())
  const wrap = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, number>())
  const keysDown = useRef(new Map<string, number>())
  const cb = useRef({ onNoteOn, onNoteOff })
  useLayoutEffect(() => {
    cb.current = { onNoteOn, onNoteOff }
  })

  const refresh = useCallback(() => {
    setActive(new Set([...pointers.current.values(), ...keysDown.current.values()]))
  }, [])

  // As many keys as fit at a playable width.
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setWhiteCount(Math.max(7, Math.min(29, Math.floor(el.clientWidth / MIN_KEY_WIDTH))))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Android buzzes when a key is held, as for any long press. Only cancelling the
  // touch itself stops that, and React's own touchstart listeners are passive.
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const cancel = (e: TouchEvent) => e.preventDefault()
    el.addEventListener('touchstart', cancel, { passive: false })
    return () => el.removeEventListener('touchstart', cancel)
  }, [])

  const low = 12 * (octave + 1) // MIDI note of the lowest C
  const keys: { note: number; black: boolean; whiteIndex: number }[] = []
  let wi = 0
  for (let n = low; wi < whiteCount; n++) {
    const black = BLACK.has(n % 12)
    if (!black) wi++
    keys.push({ note: n, black, whiteIndex: wi - 1 })
  }

  const noteAt = (x: number, y: number): { note: number; velocity: number } | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null
    const key = el?.closest<HTMLElement>('[data-note]')
    if (!key || !wrap.current?.contains(key)) return null
    const r = key.getBoundingClientRect()
    // Lower on the key = louder, like striking it harder.
    const velocity = 0.3 + 0.7 * Math.min(1, Math.max(0, (y - r.top) / r.height))
    return { note: Number(key.dataset.note), velocity }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault()
    const hit = noteAt(e.clientX, e.clientY)
    if (!hit) return
    wrap.current?.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, hit.note)
    cb.current.onNoteOn(hit.note, hit.velocity)
    refresh()
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const cur = pointers.current.get(e.pointerId)
    if (cur === undefined) return
    const hit = noteAt(e.clientX, e.clientY)
    if (!hit || hit.note === cur) return
    // Glissando: slide across the keys.
    pointers.current.set(e.pointerId, hit.note)
    if (![...pointers.current.values(), ...keysDown.current.values()].includes(cur)) cb.current.onNoteOff(cur)
    cb.current.onNoteOn(hit.note, hit.velocity)
    refresh()
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const cur = pointers.current.get(e.pointerId)
    if (cur === undefined) return
    pointers.current.delete(e.pointerId)
    if (![...pointers.current.values(), ...keysDown.current.values()].includes(cur)) cb.current.onNoteOff(cur)
    refresh()
  }

  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
    }
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return
      const k = e.key.toLowerCase()
      if (k === 'z') return setOctave((o) => Math.max(1, o - 1))
      if (k === 'x') return setOctave((o) => Math.min(7, o + 1))
      const off = KEYMAP[k]
      if (off === undefined || keysDown.current.has(k)) return
      const note = low + off
      keysDown.current.set(k, note)
      cb.current.onNoteOn(note, 0.8)
      refresh()
    }
    const up = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      const note = keysDown.current.get(k)
      if (note === undefined) return
      keysDown.current.delete(k)
      if (![...pointers.current.values(), ...keysDown.current.values()].includes(note)) cb.current.onNoteOff(note)
      refresh()
    }
    const blur = () => {
      for (const n of keysDown.current.values()) cb.current.onNoteOff(n)
      keysDown.current.clear()
      refresh()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
    }
  }, [low, refresh])

  const whiteW = 100 / whiteCount

  return (
    <div className="keyboard-area">
      <div className="keyboard-bar">
        <button type="button" className="oct-btn" onClick={() => setOctave((o) => Math.max(1, o - 1))} disabled={octave <= 1} aria-label="Octave down">
          −
        </button>
        <span className="oct-label">C{octave}</span>
        <button type="button" className="oct-btn" onClick={() => setOctave((o) => Math.min(7, o + 1))} disabled={octave >= 7} aria-label="Octave up">
          +
        </button>
        <span className="keyboard-hint">Play lower on a key for louder notes · slide to glide</span>
      </div>
      <div
        ref={wrap}
        className="keyboard"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        {keys.map((k) =>
          k.black ? (
            <div
              key={k.note}
              data-note={k.note}
              className={`key black${active.has(k.note) || externalNotes?.has(k.note) ? ' down' : ''}`}
              style={{ left: `${(k.whiteIndex + 1) * whiteW - whiteW * 0.31}%`, width: `${whiteW * 0.62}%` }}
            />
          ) : (
            <div
              key={k.note}
              data-note={k.note}
              className={`key white${active.has(k.note) || externalNotes?.has(k.note) ? ' down' : ''}`}
              style={{ left: `${k.whiteIndex * whiteW}%`, width: `${whiteW}%` }}
            >
              {k.note % 12 === 0 && <span className="key-label">{NAMES[0] + (k.note / 12 - 1)}</span>}
            </div>
          ),
        )}
      </div>
    </div>
  )
}
