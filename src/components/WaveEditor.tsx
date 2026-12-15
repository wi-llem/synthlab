import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import type { StandardWave } from '../synth/patch'
import { analyze, HARMONICS, magnitude, standardShape, synthesize, withMagnitude, type Harmonics } from '../synth/waveshape'

const SAMPLES = 128
const W = 200
const H = 72
const BAR_W = 6
const BARS_H = 44

const STARTS: { wave: StandardWave; label: string }[] = [
  { wave: 'sine', label: 'Sine' },
  { wave: 'triangle', label: 'Tri' },
  { wave: 'square', label: 'Square' },
  { wave: 'sawtooth', label: 'Saw' },
]

function wavePath(samples: ArrayLike<number>) {
  let d = ''
  for (let k = 0; k <= samples.length; k++) {
    const v = samples[k % samples.length]
    const x = (k / samples.length) * W
    const y = H / 2 - v * (H / 2 - 4)
    d += `${k ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`
  }
  return d
}

/** Where a pointer is inside an element, each axis 0..1. */
function relPos(e: PointerEvent<Element>) {
  const r = e.currentTarget.getBoundingClientRect()
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
  return { x: clamp01((e.clientX - r.left) / r.width), y: clamp01((e.clientY - r.top) / r.height) }
}

/**
 * Edits a custom waveform two ways: draw one cycle on the waveform, or drag
 * the harmonic bars. Both end up as harmonics; the waveform shows what the
 * oscillator plays, which for a drawing is a smoothed, band-limited version.
 */
export function WaveEditor({ label, shape, onChange }: { label: string; shape: Harmonics; onChange: (s: Harmonics) => void }) {
  // While drawing, show the raw stroke: the band-limited result is rescaled
  // to full height, which would make the line jump under the finger.
  const [stroke, setStroke] = useState<Float32Array | null>(null)
  const draw = useRef<{ buf: Float32Array; last: number } | null>(null)
  // Successive pointer moves must build on each other, even before the new shape comes back as a prop.
  const latest = useRef(shape)
  useLayoutEffect(() => {
    latest.current = shape
  }, [shape])
  const bars = useRef<{ i: number; m: number } | null>(null)

  const change = (s: Harmonics) => {
    latest.current = s
    onChange(s)
  }

  const drawAt = (e: PointerEvent<SVGSVGElement>) => {
    const d = draw.current
    if (!d) return
    const { x, y } = relPos(e)
    const k = Math.min(SAMPLES - 1, Math.round(x * (SAMPLES - 1)))
    const v = 1 - 2 * y
    // Fill the samples a fast stroke skipped over.
    const from = d.last < 0 ? k : d.last
    const steps = Math.abs(k - from)
    const fromV = d.last < 0 ? v : d.buf[from]
    for (let s = 0; s <= steps; s++) {
      const t = steps ? s / steps : 1
      d.buf[Math.round(from + (k - from) * t)] = fromV + (v - fromV) * t
    }
    d.last = k
    setStroke(Float32Array.from(d.buf))
    change(analyze(d.buf))
  }

  const barsAt = (e: PointerEvent<SVGSVGElement>) => {
    if (!bars.current) return
    const { x, y } = relPos(e)
    const i = Math.min(HARMONICS - 1, Math.floor(x * HARMONICS))
    const m = Math.round((1 - y) * 100) / 100
    // A quick sweep can skip bars: set the ones in between too.
    const prev = bars.current.i < 0 ? { i, m } : bars.current
    let s = latest.current
    const n = Math.abs(i - prev.i)
    for (let step = 0; step <= n; step++) {
      const t = n ? step / n : 1
      s = withMagnitude(s, Math.round(prev.i + (i - prev.i) * t), prev.m + (m - prev.m) * t)
    }
    bars.current = { i, m }
    change(s)
  }

  const shown = stroke ?? synthesize(shape, SAMPLES)

  return (
    <div className="wave-editor">
      <svg
        className="wave-draw"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label}: one cycle. Drag to draw a new waveform.`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          draw.current = { buf: Float32Array.from(synthesize(latest.current, SAMPLES)), last: -1 }
          drawAt(e)
        }}
        onPointerMove={drawAt}
        onPointerUp={() => {
          draw.current = null
          setStroke(null)
        }}
        onPointerCancel={() => {
          draw.current = null
          setStroke(null)
        }}
      >
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} className="wave-axis" />
        <path d={wavePath(shown)} className="wave-line" vectorEffect="non-scaling-stroke" />
      </svg>
      <svg
        className="wave-bars"
        viewBox={`0 0 ${HARMONICS * BAR_W} ${BARS_H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${label}: harmonic levels. Drag the bars to change them.`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          bars.current = { i: -1, m: 0 }
          barsAt(e)
        }}
        onPointerMove={barsAt}
        onPointerUp={() => (bars.current = null)}
        onPointerCancel={() => (bars.current = null)}
      >
        {Array.from({ length: HARMONICS }, (_, i) => {
          const h = Math.min(1, magnitude(shape, i)) * BARS_H
          return <rect key={i} x={i * BAR_W + 0.75} width={BAR_W - 1.5} y={BARS_H - h} height={h} className="wave-bar" />
        })}
      </svg>
      <div className="wave-starts">
        <span>Start from</span>
        {STARTS.map((s) => (
          <button key={s.wave} type="button" onClick={() => change(standardShape(s.wave))}>
            {s.label}
          </button>
        ))}
      </div>
    </div>
  )
}
