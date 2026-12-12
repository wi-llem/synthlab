import { useEffect, useRef } from 'react'
import type * as Tone from 'tone'

/** A small oscilloscope of the output. */
export function Scope({ waveform }: { waveform: Tone.Waveform | null }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const c = canvas.current
    if (!c || !waveform) return
    const g = c.getContext('2d')
    if (!g) return
    let raf = 0
    const color = getComputedStyle(c).color
    let last = 0
    const draw = (now = 0) => {
      raf = requestAnimationFrame(draw)
      // 30 fps is plenty, and leaves the phone's CPU to the audio.
      if (document.hidden || now - last < 30) return
      last = now
      const dpr = window.devicePixelRatio || 1
      const w = c.clientWidth * dpr
      const h = c.clientHeight * dpr
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
      }
      const data = waveform.getValue()
      g.clearRect(0, 0, w, h)
      // Start at a rising zero crossing so periodic waves stand still.
      let start = 0
      for (let i = 1; i < data.length / 2; i++) {
        if (data[i - 1] < 0 && data[i] >= 0) {
          start = i
          break
        }
      }
      const n = data.length / 2
      g.lineWidth = 1.5 * dpr
      g.strokeStyle = color
      g.beginPath()
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * w
        const y = h / 2 - data[start + i] * (h / 2) * 0.9
        if (i === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [waveform])

  return <canvas ref={canvas} className="scope" aria-hidden />
}
