// A custom oscillator waveform, stored as its harmonics: the same form Web
// Audio's PeriodicWave takes, so the engine can play it exactly and the
// browser band-limits it (a hand-drawn shape doesn't alias).

/** Harmonic n (1-based) is sin[n - 1]·sin(nωt) + cos[n - 1]·cos(nωt). Trailing zeros are left out. */
export interface Harmonics {
  sin: number[]
  cos: number[]
}

export const HARMONICS = 32

export const SINE_SHAPE: Harmonics = { sin: [1], cos: [] }

const round = (v: number) => Math.round(v * 1000) / 1000

/** Rounds and drops trailing zeros, so equal shapes serialize equally (preset comparison, share links). */
function tidy(list: number[]): number[] {
  const out = list.slice(0, HARMONICS).map(round)
  while (out.length && out[out.length - 1] === 0) out.pop()
  return out
}

export function makeShape(sin: number[], cos: number[]): Harmonics {
  return { sin: tidy(sin), cos: tidy(cos) }
}

/** The harmonics of the built-in waves, scaled so the loudest is 1. */
export function standardShape(wave: 'sine' | 'triangle' | 'square' | 'sawtooth'): Harmonics {
  const sin = Array.from({ length: HARMONICS }, (_, i) => {
    const n = i + 1
    switch (wave) {
      case 'sine':
        return n === 1 ? 1 : 0
      case 'square':
        return n % 2 ? 1 / n : 0
      case 'triangle':
        return n % 2 ? (n % 4 === 1 ? 1 : -1) / (n * n) : 0
      case 'sawtooth':
        return (n % 2 ? 1 : -1) / n
    }
  })
  return makeShape(sin, [])
}

/** The harmonics to start editing from: those of the wave that was playing, unless the shape has been edited before. */
export const shapeOf = (o: { wave: Parameters<typeof standardShape>[0] | 'custom'; shape: Harmonics }): Harmonics =>
  o.wave !== 'custom' && JSON.stringify(o.shape) === JSON.stringify(SINE_SHAPE) ? standardShape(o.wave) : o.shape

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(-1, v)) : 0)

/** Validates a shape from a saved or shared patch. */
export function normalizeShape(v: unknown): Harmonics {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : undefined
  if (!o || !Array.isArray(o.sin) || !Array.isArray(o.cos)) return SINE_SHAPE
  return makeShape(o.sin.map(num), o.cos.map(num))
}

export const coef = (list: number[], i: number) => list[i] ?? 0

/** How loud harmonic i (0-based) is, 0..1. */
export const magnitude = (s: Harmonics, i: number) => Math.hypot(coef(s.sin, i), coef(s.cos, i))

/** Sets one harmonic's loudness, keeping its phase (a silent one starts as a sine). */
export function withMagnitude(s: Harmonics, i: number, m: number): Harmonics {
  const sin = Array.from({ length: HARMONICS }, (_, k) => coef(s.sin, k))
  const cos = Array.from({ length: HARMONICS }, (_, k) => coef(s.cos, k))
  const old = Math.hypot(sin[i], cos[i])
  if (old > 0) {
    sin[i] *= m / old
    cos[i] *= m / old
  } else {
    sin[i] = m
    cos[i] = 0
  }
  return makeShape(sin, cos)
}

/** One cycle as `n` samples, scaled to a peak of 1 the way PeriodicWave plays it. */
export function synthesize(s: Harmonics, n: number): Float32Array {
  const out = new Float32Array(n)
  let peak = 0
  for (let k = 0; k < n; k++) {
    let v = 0
    for (let h = 0; h < HARMONICS; h++) {
      const a = (2 * Math.PI * (h + 1) * k) / n
      v += coef(s.sin, h) * Math.sin(a) + coef(s.cos, h) * Math.cos(a)
    }
    out[k] = v
    peak = Math.max(peak, Math.abs(v))
  }
  if (peak > 0) for (let k = 0; k < n; k++) out[k] /= peak
  return out
}

/** The harmonics of one drawn cycle (a Fourier series), scaled so the loudest is 1. */
export function analyze(samples: ArrayLike<number>): Harmonics {
  const n = samples.length
  const sin: number[] = []
  const cos: number[] = []
  for (let h = 1; h <= HARMONICS; h++) {
    let s = 0
    let c = 0
    for (let k = 0; k < n; k++) {
      const a = (2 * Math.PI * h * k) / n
      s += samples[k] * Math.sin(a)
      c += samples[k] * Math.cos(a)
    }
    sin.push((2 * s) / n)
    cos.push((2 * c) / n)
  }
  const peak = Math.max(...sin.map((v, i) => Math.hypot(v, cos[i])))
  // A flat line leaves only rounding noise, which scaling up would turn into random harmonics.
  if (peak < 1e-4) return { sin: [], cos: [] }
  return makeShape(
    sin.map((v) => v / peak),
    cos.map((v) => v / peak),
  )
}
