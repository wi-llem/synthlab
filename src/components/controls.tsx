import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { WAVES, type Envelope, type Wave } from '../synth/patch'
import { knobFor, type EnvPath } from '../synth/modTargets'
import { SINE_SHAPE, standardShape, type Harmonics } from '../synth/waveshape'
import { WaveEditor } from './WaveEditor'
import type { Explainer } from './explainers'
import { fmt } from './format'
import { Knob } from './Knob'
import { Sheet } from './PresetBar'
import { KnobScope, useMidiLearnContext } from '../midiLearn'
import { isCollapsed, saveCollapsed } from './collapsed'
import { useLfoPick } from './lfoPick'

export function Card({ title, children, right, className, info }: { title: string; children: ReactNode; right?: ReactNode; className?: string; info?: Explainer }) {
  const [accent, setAccent] = useState<string | null>(null)
  const self = useRef<HTMLElement>(null)
  const bodyId = useId()
  const [collapsed, setCollapsed] = useState(() => isCollapsed(title))
  // While a knob is being chosen every card is open, or folded knobs couldn't be tapped.
  const choosing = [useMidiLearnContext()?.learning, useLfoPick()?.picking].some(Boolean)
  const open = choosing || !collapsed
  const toggle = () => {
    setCollapsed(!collapsed)
    saveCollapsed(title, !collapsed)
  }
  // The sheet is portalled out of the card, so it can't inherit the panel's accent colour; read it at open time instead.
  const explain = () => setAccent(self.current ? getComputedStyle(self.current).getPropertyValue('--accent') : '')
  return (
    <section ref={self} className={`card ${className ?? ''}${open ? '' : ' collapsed'}`}>
      <header className="card-head">
        <h3>
          <button type="button" className="card-toggle" aria-expanded={open} aria-controls={bodyId} disabled={choosing} onClick={toggle}>
            <svg viewBox="0 0 12 12" className="card-chevron" aria-hidden>
              <path d="M2.5 4.5 L6 8 L9.5 4.5" />
            </svg>
            {title}
          </button>
        </h3>
        {(right || info) && (
          <div className="card-head-right">
            {right}
            {info && (
              <button type="button" className="info-btn" aria-label={`About ${title}`} onClick={explain}>
                <span className="info-glyph" aria-hidden>
                  i
                </span>
              </button>
            )}
          </div>
        )}
      </header>
      {/* Hidden rather than unmounted: MIDI controllers keep driving the knobs of a folded card. */}
      <div id={bodyId} className="card-body" hidden={!open}>
        <KnobScope value={title}>{children}</KnobScope>
      </div>
      {/* Portalled to <body>, like the app's other sheets, so no card or panel styling (a switched-off card's dimming, say) can leak into it. */}
      {accent !== null && info && createPortal(<ExplainerSheet title={title} info={info} accent={accent} onClose={() => setAccent(null)} />, document.body)}
    </section>
  )
}

function ExplainerSheet({ title, info, accent, onClose }: { title: string; info: Explainer; accent: string; onClose: () => void }) {
  return (
    <div className="explainer-root" style={accent ? ({ '--accent': accent } as CSSProperties) : undefined}>
      <Sheet title={title} onClose={onClose}>
        <div className="explainer">
          <p className="explainer-summary">{info.summary}</p>
          <dl className="explainer-controls">
            {info.controls.map((c) => (
              <div key={c.name} className="explainer-control">
                <dt>{c.name}</dt>
                <dd>{c.text}</dd>
              </div>
            ))}
          </dl>
          {info.tip && (
            <p className="explainer-tip">
              <strong>Tip</strong> {info.tip}
            </p>
          )}
        </div>
      </Sheet>
    </div>
  )
}

export function Knobs({ children }: { children: ReactNode }) {
  return <div className="knobs">{children}</div>
}

export interface Option<T> {
  value: T
  label: ReactNode
  title?: string
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  small,
}: {
  options: Option<T>[]
  value: T
  onChange: (v: T) => void
  label: string
  small?: boolean
}) {
  return (
    <div className={`segmented${small ? ' small' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          className={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const WAVE_PATHS: Record<Wave, string> = {
  sine: 'M2 12 C 6 2, 10 2, 14 12 S 22 22, 26 12',
  triangle: 'M2 12 L 8 4 L 20 20 L 26 12',
  square: 'M2 12 V 5 H 14 V 19 H 26 V 12',
  sawtooth: 'M2 16 L 14 5 V 19 L 26 8',
  custom: 'M2 13 C 4 4, 7 4, 9 11 S 12 19, 15 9 L 18 5 L 22 19 L 26 12',
}

export function WaveIcon({ wave }: { wave: Wave }) {
  return (
    <svg viewBox="0 0 28 24" className="wave-icon" aria-hidden>
      <path d={WAVE_PATHS[wave]} />
    </svg>
  )
}

const WAVE_NAMES: Record<Wave, string> = { sine: 'Sine', triangle: 'Triangle', square: 'Square', sawtooth: 'Saw', custom: 'Custom (draw your own)' }

export interface OscWave {
  wave: Wave
  shape: Harmonics
}

/** Waveform choice for an oscillator, plus the editor for its custom shape. */
export function WavePicker({ label, osc, set }: { label: string; osc: OscWave; set: (change: (o: OscWave) => void) => void }) {
  const pick = (w: Wave) =>
    set((o) => {
      // The first time Custom is picked, start from the wave that was playing, not a bare sine.
      if (w === 'custom' && o.wave !== 'custom' && JSON.stringify(o.shape) === JSON.stringify(SINE_SHAPE)) o.shape = standardShape(o.wave)
      o.wave = w
    })
  return (
    <>
      <Segmented
        label={label}
        value={osc.wave}
        onChange={pick}
        options={WAVES.map((w) => ({
          value: w,
          title: WAVE_NAMES[w],
          label: (
            <>
              <WaveIcon wave={w} />
              <span className="sr-only">{WAVE_NAMES[w]}</span>
            </>
          ),
        }))}
      />
      {osc.wave === 'custom' && <WaveEditor label={label} shape={osc.shape} onChange={(shape) => set((o) => void (o.shape = shape))} />}
    </>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={`toggle${on ? ' on' : ''}`} onClick={() => onChange(!on)}>
      <span className="toggle-knob" />
    </button>
  )
}

function EnvelopeGraph({ env }: { env: Envelope }) {
  const W = 200
  const H = 60
  const pad = 4
  // Square roots keep short and long stages both visible.
  const a = Math.sqrt(env.attack) + 0.02
  const d = Math.sqrt(env.decay) + 0.02
  const r = Math.sqrt(env.release) + 0.02
  const s = (a + d + r) * 0.35
  const total = a + d + s + r
  const x = (t: number) => pad + (t / total) * (W - 2 * pad)
  const y = (lvl: number) => H - pad - lvl * (H - 2 * pad)
  const xa = x(a)
  const xd = x(a + d)
  const xs = x(a + d + s)
  const xr = x(total)
  const ys = y(env.sustain)
  const path = `M ${x(0)} ${y(0)} L ${xa} ${y(1)} Q ${xa + (xd - xa) * 0.2} ${ys} ${xd} ${ys} L ${xs} ${ys} Q ${xs + (xr - xs) * 0.2} ${y(0)} ${xr} ${y(0)}`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="env-graph" preserveAspectRatio="none" aria-hidden>
      <path d={`${path} Z`} className="env-fill" />
      <path d={path} className="env-line" />
    </svg>
  )
}

export function EnvelopeEditor({ path, env, onChange, defaults }: { path: EnvPath; env: Envelope; onChange: (e: Envelope) => void; defaults: Envelope }) {
  const set = (k: keyof Envelope) => (v: number) => onChange({ ...env, [k]: v })
  return (
    <div className="envelope">
      <EnvelopeGraph env={env} />
      <Knobs>
        <Knob label="Attack" value={env.attack} {...knobFor(`${path}.attack`)} format={fmt.time} onChange={set('attack')} defaultValue={defaults.attack} />
        <Knob label="Decay" value={env.decay} {...knobFor(`${path}.decay`)} format={fmt.time} onChange={set('decay')} defaultValue={defaults.decay} />
        <Knob label="Sustain" value={env.sustain} {...knobFor(`${path}.sustain`)} format={fmt.pct} onChange={set('sustain')} defaultValue={defaults.sustain} />
        <Knob label="Release" value={env.release} {...knobFor(`${path}.release`)} format={fmt.time} onChange={set('release')} defaultValue={defaults.release} />
      </Knobs>
    </div>
  )
}
