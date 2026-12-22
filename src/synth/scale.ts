/** How a knob's travel maps to its value. */
export type Curve = 'lin' | 'log' | 'pow'

export interface Range {
  min: number
  max: number
  /** lin: even; log: frequencies/rates (min > 0); pow: times (fine control near min). */
  curve?: Curve
  /** Discrete values to snap to (overrides min/max/curve for positioning). */
  steps?: number[]
  /** Rounding step for continuous values. */
  step?: number
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** Where a value sits along the knob's travel, 0–1. */
export function toPos(v: number, { min, max, curve = 'lin', steps }: Range): number {
  if (steps) {
    let best = 0
    steps.forEach((s, i) => Math.abs(s - v) < Math.abs(steps[best] - v) && (best = i))
    return best / (steps.length - 1)
  }
  if (curve === 'log') return clamp01(Math.log(v / min) / Math.log(max / min))
  const lin = clamp01((v - min) / (max - min))
  return curve === 'pow' ? Math.cbrt(lin) : lin
}

/** The value at a position along the knob's travel, before rounding to `step`. */
export function valueAt(pos: number, { min, max, curve = 'lin', steps }: Range): number {
  pos = clamp01(pos)
  if (steps) return steps[Math.round(pos * (steps.length - 1))]
  if (curve === 'log') return min * Math.pow(max / min, pos)
  if (curve === 'pow') return min + (max - min) * pos * pos * pos
  return min + (max - min) * pos
}

export function fromPos(pos: number, range: Range): number {
  let v = valueAt(pos, range)
  if (range.steps) return v
  if (range.step) v = Math.round(v / range.step) * range.step
  return Math.min(range.max, Math.max(range.min, Number(v.toPrecision(6))))
}
