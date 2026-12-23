import { useState } from 'react'
import {
  DEFAULT_PATCH as D,
  FX_DEFAULTS,
  FX_TYPES,
  LFO_KEYS,
  MAX_FX,
  newFx,
  type Algorithm,
  type CarrierSource,
  type FilterType,
  type Fx,
  type FxOf,
  type FxType,
  type Lfo,
  type LfoDest,
  type LfoKey,
  type Patch,
  type VoiceMode,
} from '../synth/patch'
import { knobFor, modTarget } from '../synth/modTargets'
import { shapeOf } from '../synth/waveshape'
import { Card, EnvelopeEditor, Knobs, Segmented, Toggle, WavePicker } from './controls'
import { carrierExplainer, EXPLAINERS, FX_EXPLAINERS, FX_ORDER_TIP, op3Explainer, type Explainer } from './explainers'
import { fmt } from './format'
import { saveCollapsed } from './collapsed'
import { WaveEditor } from './WaveEditor'
import { Knob } from './Knob'
import { lfoName, useLfoPick } from './lfoPick'
import { Sheet } from './PresetBar'

export type Edit = (change: (draft: Patch) => void) => void
interface Props {
  patch: Patch
  edit: Edit
}

const ALGORITHM_OPTIONS: { value: Algorithm; label: string; title: string }[] = [
  { value: 'stack', label: 'Stack', title: 'Op 3 modulates the modulator' },
  { value: 'parallel', label: 'Parallel', title: 'Op 3 and the modulator both modulate the carrier' },
  { value: 'dual', label: 'Dual', title: 'Op 3 is a second carrier, modulated by the modulator' },
]

const SOURCE_OPTIONS: { value: CarrierSource; label: string; title: string }[] = [
  { value: 'osc', label: 'Oscillator', title: 'One repeating waveform' },
  { value: 'additive', label: 'Additive', title: 'Separate sine waves, each with its own fade and pitch' },
]

export function OscSection({ patch: p, edit }: Props) {
  const c = p.carrier
  const additive = c.source === 'additive'
  const pickSource = (s: CarrierSource) =>
    edit((d) => {
      // Start from the harmonics of the wave that was playing.
      if (s === 'additive') d.carrier.shape = shapeOf(d.carrier)
      d.carrier.source = s
    })
  return (
    <>
      <Card title="Carrier" className="accent-osc" info={carrierExplainer(c.source)}>
        <Segmented label="Carrier source" options={SOURCE_OPTIONS} value={c.source} onChange={pickSource} small />
        {additive ? (
          <WaveEditor label="Partials" shape={c.shape} onChange={(s) => edit((d) => void (d.carrier.shape = s))} />
        ) : (
          <WavePicker label="Carrier waveform" osc={c} set={(change) => edit((d) => change(d.carrier))} />
        )}
        <Knobs>
          <Knob label="Octave" value={p.carrier.octave} {...knobFor('carrier.octave')} format={fmt.signedInt} defaultValue={0} onChange={(v) => edit((d) => void (d.carrier.octave = v))} />
          {additive ? (
            <>
              <Knob label="Brightness" value={c.brightness} {...knobFor('carrier.brightness')} bipolar format={fmt.signedPct} defaultValue={0} onChange={(v) => edit((d) => void (d.carrier.brightness = v))} />
              <Knob label="Odd/even" value={c.oddEven} {...knobFor('carrier.oddEven')} bipolar format={fmt.signedPct} defaultValue={0} onChange={(v) => edit((d) => void (d.carrier.oddEven = v))} />
              <Knob label="Damping" value={c.damping} {...knobFor('carrier.damping')} format={fmt.pct} defaultValue={0} onChange={(v) => edit((d) => void (d.carrier.damping = v))} />
              <Knob label="Stretch" value={c.stretch} {...knobFor('carrier.stretch')} format={fmt.pct} defaultValue={0} onChange={(v) => edit((d) => void (d.carrier.stretch = v))} />
            </>
          ) : (
            <>
              <Knob label="Unison" value={p.carrier.unison} {...knobFor('carrier.unison')} format={fmt.int} defaultValue={1} onChange={(v) => edit((d) => void (d.carrier.unison = v))} />
              <Knob label="Spread" value={p.carrier.detune} {...knobFor('carrier.detune')} format={fmt.cents} defaultValue={D.carrier.detune} disabled={p.carrier.unison === 1} onChange={(v) => edit((d) => void (d.carrier.detune = v))} />
            </>
          )}
          <Knob label="Noise" value={p.noise} {...knobFor('noise')} format={fmt.pct} defaultValue={0} onChange={(v) => edit((d) => void (d.noise = v))} />
        </Knobs>
      </Card>
      <Card title="Modulator" className={`accent-osc${p.mod.on ? '' : ' off'}`} info={EXPLAINERS.modulator} right={<Toggle label="Modulator on" on={p.mod.on} onChange={(v) => edit((d) => void (d.mod.on = v))} />}>
        <WavePicker label="Modulator waveform" osc={p.mod} set={(c) => edit((d) => c(d.mod))} />
        <Knobs>
          <Knob label="Ratio" value={p.mod.ratio} {...knobFor('mod.ratio')} format={fmt.ratio} defaultValue={1} onChange={(v) => edit((d) => void (d.mod.ratio = v))} />
          <Knob label="Fine" value={p.mod.fine} {...knobFor('mod.fine')} bipolar format={fmt.cents} defaultValue={0} onChange={(v) => edit((d) => void (d.mod.fine = v))} />
          <Knob label="Index" value={p.mod.index} {...knobFor('mod.index')} format={fmt.num} defaultValue={D.mod.index} onChange={(v) => edit((d) => void (d.mod.index = v))} />
          <Knob label="Env amt" value={p.mod.envAmount} {...knobFor('mod.envAmount')} format={fmt.pct} defaultValue={D.mod.envAmount} onChange={(v) => edit((d) => void (d.mod.envAmount = v))} />
        </Knobs>
      </Card>
      <Card title="Modulation envelope" className={`accent-osc${p.mod.on ? '' : ' off'}`} info={EXPLAINERS.modEnvelope}>
        <EnvelopeEditor path="mod.env" env={p.mod.env} defaults={D.mod.env} onChange={(e) => edit((d) => void (d.mod.env = e))} />
      </Card>
      <Operator3 patch={p} edit={edit} />
    </>
  )
}

function Operator3({ patch: p, edit }: Props) {
  const o = p.op3
  const off = o.on ? '' : ' off'
  return (
    <>
      <Card title="Operator 3" className={`accent-osc${off}`} info={op3Explainer(o.algorithm)} right={<Toggle label="Operator 3 on" on={o.on} onChange={(v) => edit((d) => void (d.op3.on = v))} />}>
        <Segmented label="Algorithm" options={ALGORITHM_OPTIONS} value={o.algorithm} onChange={(a) => edit((d) => void (d.op3.algorithm = a))} small />
        <WavePicker label="Operator 3 waveform" osc={o} set={(c) => edit((d) => c(d.op3))} />
        <Knobs>
          <Knob label="Ratio" value={o.ratio} {...knobFor('op3.ratio')} format={fmt.ratio} defaultValue={D.op3.ratio} onChange={(v) => edit((d) => void (d.op3.ratio = v))} />
          <Knob label="Fine" value={o.fine} {...knobFor('op3.fine')} bipolar format={fmt.cents} defaultValue={0} onChange={(v) => edit((d) => void (d.op3.fine = v))} />
          {/* Separate knobs rather than one relabelled knob, so each keeps its own MIDI learn ID. */}
          {o.algorithm === 'dual' ? (
            <Knob label="Level" value={o.level} {...knobFor('op3.level')} format={fmt.pct} defaultValue={D.op3.level} onChange={(v) => edit((d) => void (d.op3.level = v))} />
          ) : (
            <Knob label="Index" value={o.index} {...knobFor('op3.index')} format={fmt.num} defaultValue={D.op3.index} onChange={(v) => edit((d) => void (d.op3.index = v))} />
          )}
          <Knob label="Env amt" value={o.envAmount} {...knobFor('op3.envAmount')} format={fmt.pct} defaultValue={D.op3.envAmount} onChange={(v) => edit((d) => void (d.op3.envAmount = v))} />
        </Knobs>
      </Card>
      <Card title="Operator 3 envelope" className={`accent-osc${off}`} info={EXPLAINERS.op3Envelope}>
        <EnvelopeEditor path="op3.env" env={o.env} defaults={D.op3.env} onChange={(e) => edit((d) => void (d.op3.env = e))} />
      </Card>
    </>
  )
}

const FILTER_OPTIONS: { value: FilterType; label: string }[] = [
  { value: 'lowpass', label: 'LP' },
  { value: 'highpass', label: 'HP' },
  { value: 'bandpass', label: 'BP' },
  { value: 'notch', label: 'Notch' },
]

export function FilterSection({ patch: p, edit }: Props) {
  const off = p.filter.on ? '' : ' off'
  return (
    <>
      <Card title="Filter" className={`accent-filter${off}`} info={EXPLAINERS.filter} right={<Toggle label="Filter on" on={p.filter.on} onChange={(v) => edit((d) => void (d.filter.on = v))} />}>
        <div className="row">
          <Segmented label="Filter type" options={FILTER_OPTIONS} value={p.filter.type} onChange={(t) => edit((d) => void (d.filter.type = t))} />
          <Segmented
            label="Filter slope"
            small
            options={[
              { value: 12, label: '12', title: '12 dB/octave' },
              { value: 24, label: '24', title: '24 dB/octave' },
            ]}
            value={p.filter.slope}
            onChange={(s) => edit((d) => void (d.filter.slope = s))}
          />
        </div>
        <Knobs>
          <Knob label="Cutoff" value={p.filter.cutoff} {...knobFor('filter.cutoff')} format={fmt.hz} defaultValue={D.filter.cutoff} onChange={(v) => edit((d) => void (d.filter.cutoff = v))} />
          <Knob label="Reso" value={p.filter.resonance} {...knobFor('filter.resonance')} format={fmt.pct} defaultValue={D.filter.resonance} onChange={(v) => edit((d) => void (d.filter.resonance = v))} />
          <Knob label="Env amt" value={p.filter.envAmount} {...knobFor('filter.envAmount')} bipolar format={fmt.oct} defaultValue={0} onChange={(v) => edit((d) => void (d.filter.envAmount = v))} />
          <Knob label="Key track" value={p.filter.keyTrack} {...knobFor('filter.keyTrack')} format={fmt.pct} defaultValue={D.filter.keyTrack} onChange={(v) => edit((d) => void (d.filter.keyTrack = v))} />
        </Knobs>
      </Card>
      <Card title="Filter envelope" className={`accent-filter${off}`} info={EXPLAINERS.filterEnvelope}>
        <EnvelopeEditor path="filter.env" env={p.filter.env} defaults={D.filter.env} onChange={(e) => edit((d) => void (d.filter.env = e))} />
      </Card>
    </>
  )
}

const MODE_OPTIONS: { value: VoiceMode; label: string; title: string }[] = [
  { value: 'poly', label: 'Poly', title: 'Play chords' },
  { value: 'mono', label: 'Mono', title: 'One note, retriggers envelopes' },
  { value: 'legato', label: 'Legato', title: 'One note, slides without retriggering' },
]

export function AmpSection({ patch: p, edit }: Props) {
  return (
    <>
      <Card title="Amp envelope" className="accent-amp" info={EXPLAINERS.ampEnvelope}>
        <EnvelopeEditor path="amp.env" env={p.amp.env} defaults={D.amp.env} onChange={(e) => edit((d) => void (d.amp.env = e))} />
      </Card>
      <Card title="Voice" className="accent-amp" info={EXPLAINERS.voice}>
        <Segmented label="Voice mode" options={MODE_OPTIONS} value={p.voice.mode} onChange={(m) => edit((d) => void (d.voice.mode = m))} />
        <Knobs>
          <Knob label="Glide" value={p.voice.glide} {...knobFor('voice.glide')} format={fmt.time} defaultValue={D.voice.glide} disabled={p.voice.mode === 'poly'} onChange={(v) => edit((d) => void (d.voice.glide = v))} />
          <Knob label="Velocity" value={p.amp.velocity} {...knobFor('amp.velocity')} format={fmt.pct} defaultValue={D.amp.velocity} onChange={(v) => edit((d) => void (d.amp.velocity = v))} />
          <Knob label="Level" value={p.amp.level} {...knobFor('amp.level')} format={fmt.pct} defaultValue={D.amp.level} onChange={(v) => edit((d) => void (d.amp.level = v))} />
          <Knob label="Master" value={p.master} {...knobFor('master')} format={fmt.pct} defaultValue={D.master} onChange={(v) => edit((d) => void (d.master = v))} />
        </Knobs>
      </Card>
    </>
  )
}

const DEST_OPTIONS: { value: LfoDest; label: string; title: string }[] = [
  { value: 'pitch', label: 'Pitch', title: 'Vibrato' },
  { value: 'cutoff', label: 'Cutoff', title: 'Filter sweep' },
  { value: 'index', label: 'FM', title: 'FM index (timbre)' },
  { value: 'amp', label: 'Amp', title: 'Tremolo' },
  { value: 'pan', label: 'Pan', title: 'Auto-pan' },
  { value: 'knob', label: 'Knob', title: 'Any knob on the FM, Filter and Amp panels' },
]

function LfoCard({ id, lfo, set }: { id: LfoKey; lfo: Lfo; set: (change: (l: Lfo) => void) => void }) {
  const title = lfoName(id)
  const pick = useLfoPick()
  const chooseDest = (v: LfoDest) => {
    // Without a knob to move there is nothing to switch to until one is picked.
    if (v === 'knob' && !lfo.target) pick?.start(id)
    else set((l) => void (l.dest = v))
  }
  const toggle = (on: boolean) =>
    set((l) => {
      l.on = on
      // At depth 0 switching it on would seem to do nothing.
      if (on && l.depth === 0) l.depth = 0.25
    })
  const target = lfo.dest === 'knob' && lfo.target ? modTarget(lfo.target) : null
  return (
    <Card title={title} className={`accent-lfo${lfo.on ? '' : ' off'}`} info={EXPLAINERS.lfo} right={<Toggle label={`${title} on`} on={lfo.on} onChange={toggle} />}>
      <Segmented label={`${title} destination`} options={DEST_OPTIONS} value={lfo.dest} onChange={chooseDest} small />
      {target && (
        <div className="lfo-target">
          <span>
            Moves <b>{target.name}</b>
            {target.perNote && <small>Set once per note</small>}
          </span>
          <button type="button" onClick={() => pick?.start(id)}>
            Change
          </button>
        </div>
      )}
      <WavePicker label={`${title} waveform`} osc={lfo} set={set} />
      <Knobs>
        <Knob label="Rate" value={lfo.rate} min={0.05} max={30} curve="log" format={fmt.hz} defaultValue={5} onChange={(v) => set((l) => void (l.rate = v))} />
        <Knob label="Depth" value={lfo.depth} min={0} max={1} format={fmt.pct} defaultValue={0} onChange={(v) => set((l) => void (l.depth = v))} />
      </Knobs>
    </Card>
  )
}

export function LfoSection({ patch: p, edit }: Props) {
  return (
    <>
      {LFO_KEYS.map((k) => (
        <LfoCard key={k} id={k} lfo={p[k]} set={(c) => edit((d) => c(d[k]))} />
      ))}
    </>
  )
}

const FX_INFO: Record<FxType, { label: string; about: string }> = {
  drive: { label: 'Drive', about: 'Saturation and grit' },
  crusher: { label: 'Crusher', about: 'Lo-fi bits and sample rate' },
  tape: { label: 'Tape', about: 'Lo-fi wobble, dullness and hiss' },
  chorus: { label: 'Chorus', about: 'Thickens and widens' },
  phaser: { label: 'Phaser', about: 'Sweeping, swirling notches' },
  delay: { label: 'Delay', about: 'Echoes, mono or ping-pong' },
  reverb: { label: 'Reverb', about: 'Room and space' },
}

/** The title of the nth effect of a type. */
const fxTitle = (type: FxType, n: number) => (n > 1 ? `${FX_INFO[type].label} ${n}` : FX_INFO[type].label)

const withOrderTip = (e: Explainer): Explainer => ({ ...e, tip: e.tip ? `${e.tip} ${FX_ORDER_TIP}` : FX_ORDER_TIP })

type SetFx<F extends Fx> = (change: (f: F) => void) => void

function FxKnobs({ fx, set }: { fx: Fx; set: SetFx<Fx> }) {
  const D = FX_DEFAULTS
  switch (fx.type) {
    case 'drive': {
      const s = set as SetFx<FxOf<'drive'>>
      return (
        <Knobs>
          <Knob label="Amount" value={fx.amount} min={0} max={1} format={fmt.pct} defaultValue={D.drive.amount} onChange={(v) => s((f) => void (f.amount = v))} />
          <Knob label="Mix" value={fx.mix} min={0} max={1} format={fmt.pct} defaultValue={D.drive.mix} onChange={(v) => s((f) => void (f.mix = v))} />
        </Knobs>
      )
    }
    case 'crusher': {
      const s = set as SetFx<FxOf<'crusher'>>
      return (
        <Knobs>
          <Knob label="Bits" value={fx.bits} min={1} max={16} step={1} format={(v) => `${Math.round(v)}-bit`} defaultValue={D.crusher.bits} onChange={(v) => s((f) => void (f.bits = v))} />
          <Knob label="Rate" value={fx.rate} min={500} max={48000} curve="log" format={fmt.hz} defaultValue={D.crusher.rate} onChange={(v) => s((f) => void (f.rate = v))} />
          <Knob label="Mix" value={fx.mix} min={0} max={1} format={fmt.pct} defaultValue={D.crusher.mix} onChange={(v) => s((f) => void (f.mix = v))} />
        </Knobs>
      )
    }
    case 'tape': {
      const s = set as SetFx<FxOf<'tape'>>
      return (
        <Knobs>
          <Knob label="Wow" value={fx.wow} min={0} max={1} format={fmt.pct} defaultValue={D.tape.wow} onChange={(v) => s((f) => void (f.wow = v))} />
          <Knob label="Flutter" value={fx.flutter} min={0} max={1} format={fmt.pct} defaultValue={D.tape.flutter} onChange={(v) => s((f) => void (f.flutter = v))} />
          <Knob label="Tone" value={fx.tone} min={1000} max={20000} curve="log" format={fmt.hz} defaultValue={D.tape.tone} onChange={(v) => s((f) => void (f.tone = v))} />
          <Knob label="Hiss" value={fx.hiss} min={0} max={1} format={fmt.pct} defaultValue={D.tape.hiss} onChange={(v) => s((f) => void (f.hiss = v))} />
        </Knobs>
      )
    }
    case 'chorus': {
      const s = set as SetFx<FxOf<'chorus'>>
      return (
        <Knobs>
          <Knob label="Rate" value={fx.rate} min={0.05} max={10} curve="log" format={fmt.hz} defaultValue={D.chorus.rate} onChange={(v) => s((f) => void (f.rate = v))} />
          <Knob label="Depth" value={fx.depth} min={0} max={1} format={fmt.pct} defaultValue={D.chorus.depth} onChange={(v) => s((f) => void (f.depth = v))} />
          <Knob label="Mix" value={fx.mix} min={0} max={1} format={fmt.pct} defaultValue={D.chorus.mix} onChange={(v) => s((f) => void (f.mix = v))} />
        </Knobs>
      )
    }
    case 'phaser': {
      const s = set as SetFx<FxOf<'phaser'>>
      return (
        <Knobs>
          <Knob label="Rate" value={fx.rate} min={0.05} max={10} curve="log" format={fmt.hz} defaultValue={D.phaser.rate} onChange={(v) => s((f) => void (f.rate = v))} />
          <Knob label="Range" value={fx.octaves} min={0.5} max={6} format={(v) => `${v.toFixed(1)} oct`} defaultValue={D.phaser.octaves} onChange={(v) => s((f) => void (f.octaves = v))} />
          <Knob label="Mix" value={fx.mix} min={0} max={1} format={fmt.pct} defaultValue={D.phaser.mix} onChange={(v) => s((f) => void (f.mix = v))} />
        </Knobs>
      )
    }
    case 'delay': {
      const s = set as SetFx<FxOf<'delay'>>
      return (
        <>
          <Segmented
            label="Delay type"
            small
            options={[
              { value: 'mono', label: 'Mono' },
              { value: 'pp', label: 'Ping-pong' },
            ]}
            value={fx.pingPong ? 'pp' : 'mono'}
            onChange={(v) => s((f) => void (f.pingPong = v === 'pp'))}
          />
          <Knobs>
            <Knob label="Time" value={fx.time} min={0.02} max={1.5} curve="pow" format={fmt.time} defaultValue={D.delay.time} onChange={(v) => s((f) => void (f.time = v))} />
            <Knob label="Feedback" value={fx.feedback} min={0} max={0.9} format={fmt.pct} defaultValue={D.delay.feedback} onChange={(v) => s((f) => void (f.feedback = v))} />
            <Knob label="Mix" value={fx.mix} min={0} max={1} format={fmt.pct} defaultValue={D.delay.mix} onChange={(v) => s((f) => void (f.mix = v))} />
          </Knobs>
        </>
      )
    }
    case 'reverb': {
      const s = set as SetFx<FxOf<'reverb'>>
      return (
        <Knobs>
          <Knob label="Size" value={fx.decay} min={0.2} max={6} curve="pow" format={fmt.time} defaultValue={D.reverb.decay} onChange={(v) => s((f) => void (f.decay = v))} />
          <Knob label="Mix" value={fx.mix} min={0} max={1} format={fmt.pct} defaultValue={D.reverb.mix} onChange={(v) => s((f) => void (f.mix = v))} />
        </Knobs>
      )
    }
  }
}

function AddEffectSheet({ onAdd, onClose }: { onAdd: (type: FxType) => void; onClose: () => void }) {
  return (
    <Sheet title="Add effect" onClose={onClose}>
      <div className="fx-menu">
        {FX_TYPES.map((t) => (
          <button key={t} type="button" className="preset-item fx-menu-item" onClick={() => onAdd(t)}>
            <span>{FX_INFO[t].label}</span>
            <small>{FX_INFO[t].about}</small>
          </button>
        ))}
      </div>
    </Sheet>
  )
}

export function FxSection({ patch: p, edit }: Props) {
  const [adding, setAdding] = useState(false)
  const list = p.fx
  const seen: Partial<Record<FxType, number>> = {}

  const editList = (change: (list: Fx[]) => void) => edit((d) => change(d.fx))
  const move = (i: number, by: number) =>
    editList((l) => {
      const [f] = l.splice(i, 1)
      l.splice(i + by, 0, f)
    })

  return (
    <>
      {list.map((fx, i) => {
        // The first of a type keeps the plain name, so it keeps the MIDI learn
        // IDs ("<Card title>/<label>") the fixed effect cards had.
        const n = (seen[fx.type] = (seen[fx.type] ?? 0) + 1)
        const title = fxTitle(fx.type, n)
        const set: SetFx<Fx> = (change) =>
          editList((l) => {
            const f = l.find((x) => x.id === fx.id)
            if (f) change(f)
          })
        return (
          <Card
            key={fx.id}
            title={title}
            className={`accent-fx${fx.on ? '' : ' off'}`}
            info={withOrderTip(FX_EXPLAINERS[fx.type])}
            right={
              <div className="fx-actions">
                <button type="button" className="icon-btn small" aria-label={`Move ${title} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className="icon-btn small" aria-label={`Move ${title} down`} disabled={i === list.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
                <Toggle label={`${title} on`} on={fx.on} onChange={(v) => set((f) => void (f.on = v))} />
                <button type="button" className="icon-btn small" aria-label={`Remove ${title}`} onClick={() => editList((l) => void l.splice(i, 1))}>
                  ×
                </button>
              </div>
            }
          >
            <FxKnobs fx={fx} set={set} />
          </Card>
        )
      })}
      <button type="button" className="preset-item add-fx" disabled={list.length >= MAX_FX} onClick={() => setAdding(true)}>
        {list.length >= MAX_FX ? `Up to ${MAX_FX} effects` : '+ Add effect'}
      </button>
      {adding && (
        <AddEffectSheet
          onAdd={(t) => {
            // A new effect starts open, even if one with its name was folded before.
            const n = list.filter((f) => f.type === t).length + 1
            saveCollapsed(fxTitle(t, n), false)
            editList((l) => void l.push(newFx(t, l)))
            setAdding(false)
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </>
  )
}
