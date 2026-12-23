// Value formatters
export const fmt = {
  hz: (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)}k` : v >= 10 ? `${Math.round(v)}` : v.toFixed(2)) + ' Hz',
  time: (v: number) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`),
  pct: (v: number) => `${Math.round(v * 100)}%`,
  signedPct: (v: number) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`,
  cents: (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)} ct`,
  int: (v: number) => `${Math.round(v)}`,
  signedInt: (v: number) => `${v > 0 ? '+' : ''}${Math.round(v)}`,
  ratio: (v: number) => `×${Number(v.toFixed(2))}`,
  num: (v: number) => v.toFixed(v < 10 ? 2 : 1),
  oct: (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} oct`,
}
