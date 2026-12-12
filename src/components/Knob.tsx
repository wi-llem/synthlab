import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useKnobScope, useMidiLearnContext } from '../midiLearn'

export type Curve = 'lin' | 'log' | 'pow'

export interface KnobProps {
  label: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
  /** lin: even; log: frequencies/rates (min > 0); pow: times (fine control near min). */
  curve?: Curve
  /** Discrete values to snap to (overrides min/max/curve for positioning). */
  steps?: number[]
  /** Rounding step for continuous values. */
  step?: number
  defaultValue?: number
  format?: (v: number) => string
  /** Draws the value arc from the middle (for ± values). */
  bipolar?: boolean
  disabled?: boolean
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

function toPos(v: number, { min, max, curve = 'lin', steps }: KnobProps): number {
  if (steps) {
    let best = 0
    steps.forEach((s, i) => Math.abs(s - v) < Math.abs(steps[best] - v) && (best = i))
    return best / (steps.length - 1)
  }
  if (curve === 'log') return clamp01(Math.log(v / min) / Math.log(max / min))
  const lin = clamp01((v - min) / (max - min))
  return curve === 'pow' ? Math.cbrt(lin) : lin
}

function fromPos(pos: number, { min, max, curve = 'lin', steps, step }: KnobProps): number {
  pos = clamp01(pos)
  if (steps) return steps[Math.round(pos * (steps.length - 1))]
  let v: number
  if (curve === 'log') v = min * Math.pow(max / min, pos)
  else if (curve === 'pow') v = min + (max - min) * pos * pos * pos
  else v = min + (max - min) * pos
  if (step) v = Math.round(v / step) * step
  return Math.min(max, Math.max(min, Number(v.toPrecision(6))))
}

const START = -135
const SWEEP = 270

function arc(cx: number, cy: number, r: number, a0: number, a1: number) {
  const p = (a: number) => {
    const rad = ((a - 90) * Math.PI) / 180
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]
  }
  const [x0, y0] = p(a0)
  const [x1, y1] = p(a1)
  const large = Math.abs(a1 - a0) > 180 ? 1 : 0
  const sweep = a1 > a0 ? 1 : 0
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} ${sweep} ${x1} ${y1}`
}

export function Knob(props: KnobProps) {
  const { label, value, onChange, format, bipolar, disabled, defaultValue } = props
  const [dragging, setDragging] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; pos: number; moved: boolean } | null>(null)
  const lastTap = useRef(0)
  const propsRef = useRef(props)
  useLayoutEffect(() => {
    propsRef.current = props
  })

  const pos = toPos(value, props)
  const angle = START + SWEEP * pos
  const zeroAngle = bipolar ? START + SWEEP * toPos(0, props) : START

  const setPos = (p: number) => {
    const v = fromPos(p, propsRef.current)
    if (v !== propsRef.current.value) propsRef.current.onChange(v)
  }

  // MIDI learn: a controller can drive this knob.
  const learn = useMidiLearnContext()
  const scope = useKnobScope()
  const learnId = `${scope}/${label}`
  const register = learn?.register
  useEffect(
    () =>
      register?.(learnId, {
        setPos: (p) => {
          if (!propsRef.current.disabled) setPos(p)
        },
      }),
    // setPos only reads propsRef.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [register, learnId],
  )
  const learning = !!learn?.learning
  const armed = learning && learn?.armed === learnId
  const cc = learning ? Object.entries(learn.map).find(([, id]) => id === learnId)?.[0] : undefined

  // Wheel needs a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (propsRef.current.disabled) return
      e.preventDefault()
      const cur = toPos(propsRef.current.value, propsRef.current)
      const steps = propsRef.current.steps
      const delta = steps ? Math.sign(-e.deltaY) / (steps.length - 1) : -e.deltaY / (e.shiftKey ? 3000 : 800)
      setPos(cur + delta)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const onPointerDown = (e: React.PointerEvent) => {
    if (learning) {
      e.preventDefault()
      learn.arm(learnId)
      return
    }
    if (disabled || drag.current) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, pos, moved: false }
    setDragging(true)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const dx = e.clientX - d.x
    const dy = d.y - e.clientY
    if (!d.moved && Math.hypot(dx, dy) < 3) return
    d.moved = true
    const sensitivity = e.shiftKey ? 900 : 220
    setPos(d.pos + (dy + dx) / sensitivity)
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    setDragging(false)
    if (!d.moved) {
      const now = performance.now()
      if (now - lastTap.current < 320 && defaultValue !== undefined) {
        onChange(defaultValue)
        lastTap.current = 0
      } else {
        lastTap.current = now
      }
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (learning) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        learn.arm(learnId)
      }
      return
    }
    const steps = props.steps
    const inc = steps ? 1 / (steps.length - 1) : e.shiftKey ? 0.002 : 0.01
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') setPos(pos + inc)
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') setPos(pos - inc)
    else if (e.key === 'Home') setPos(0)
    else if (e.key === 'End') setPos(1)
    else return
    e.preventDefault()
  }

  const text = format ? format(value) : String(Math.round(value * 100) / 100)
  const a0 = Math.min(zeroAngle, angle)
  const a1 = Math.max(zeroAngle, angle)

  return (
    <div
      ref={ref}
      className={`knob${dragging ? ' dragging' : ''}${disabled ? ' disabled' : ''}${learning ? ' learn' : ''}${armed ? ' armed' : ''}`}
      role="slider"
      tabIndex={disabled && !learning ? -1 : 0}
      aria-label={learning ? `${label}: ${armed ? 'move a MIDI control to assign it' : cc ? `assigned to CC ${cc}` : 'tap to assign a MIDI control'}` : label}
      aria-valuetext={text}
      aria-valuenow={value}
      aria-valuemin={props.steps ? props.steps[0] : props.min}
      aria-valuemax={props.steps ? props.steps[props.steps.length - 1] : props.max}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={onKeyDown}
    >
      <svg viewBox="0 0 64 64" className="knob-dial" aria-hidden>
        <path d={arc(32, 32, 26, START, START + SWEEP)} className="knob-track" />
        {a1 - a0 > 0.5 && <path d={arc(32, 32, 26, a0, a1)} className="knob-value" />}
        <circle cx="32" cy="32" r="18" className="knob-cap" />
        <line
          x1="32"
          y1="32"
          x2={32 + 15 * Math.sin((angle * Math.PI) / 180)}
          y2={32 - 15 * Math.cos((angle * Math.PI) / 180)}
          className="knob-pointer"
        />
      </svg>
      <div className="knob-text">{dragging ? text : label}</div>
      <div className="knob-sub">{dragging ? label : text}</div>
      {learning && (cc || armed) && <div className="knob-cc">{armed ? '…' : `CC ${cc}`}</div>}
    </div>
  )
}
