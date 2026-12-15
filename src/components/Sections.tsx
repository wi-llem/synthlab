import { DEFAULT_PATCH as D, RATIOS, type Algorithm, type FilterType, type Lfo, type LfoDest, type Patch, type VoiceMode } from '../synth/patch'
import { Card, EnvelopeEditor, Knobs, Segmented, Toggle, WavePicker } from './controls'
import { fmt } from './format'
import { Knob } from './Knob'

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

export function OscSection({ patch: p, edit }: Props) {
  return (
    <>
      <Card title="Carrier" className="accent-osc">
        <WavePicker label="Carrier waveform" value={p.carrier.wave} onChange={(w) => edit((d) => void (d.carrier.wave = w))} />
        <Knobs>
          <Knob label="Octave" value={p.carrier.octave} min={-2} max={2} step={1} format={fmt.signedInt} defaultValue={0} onChange={(v) => edit((d) => void (d.carrier.octave = v))} />
          <Knob label="Unison" value={p.carrier.unison} min={1} max={4} step={1} format={fmt.int} defaultValue={1} onChange={(v) => edit((d) => void (d.carrier.unison = v))} />
          <Knob label="Spread" value={p.carrier.detune} min={0} max={50} format={fmt.cents} defaultValue={D.carrier.detune} disabled={p.carrier.unison === 1} onChange={(v) => edit((d) => void (d.carrier.detune = v))} />
          <Knob label="Noise" value={p.noise} min={0} max={1} format={fmt.pct} defaultValue={0} onChange={(v) => edit((d) => void (d.noise = v))} />
        </Knobs>
      </Card>
      <Card title="Modulator" className="accent-osc">
        <WavePicker label="Modulator waveform" value={p.mod.wave} onChange={(w) => edit((d) => void (d.mod.wave = w))} />
        <Knobs>
          <Knob label="Ratio" value={p.mod.ratio} min={0.25} max={16} steps={RATIOS} format={fmt.ratio} defaultValue={1} onChange={(v) => edit((d) => void (d.mod.ratio = v))} />
          <Knob label="Fine" value={p.mod.fine} min={-100} max={100} step={1} bipolar format={fmt.cents} defaultValue={0} onChange={(v) => edit((d) => void (d.mod.fine = v))} />
          <Knob label="Index" value={p.mod.index} min={0} max={20} curve="pow" format={fmt.num} defaultValue={D.mod.index} onChange={(v) => edit((d) => void (d.mod.index = v))} />
          <Knob label="Env amt" value={p.mod.envAmount} min={0} max={1} format={fmt.pct} defaultValue={D.mod.envAmount} onChange={(v) => edit((d) => void (d.mod.envAmount = v))} />
        </Knobs>
      </Card>
      <Card title="Modulation envelope" className="accent-osc">
        <EnvelopeEditor env={p.mod.env} defaults={D.mod.env} onChange={(e) => edit((d) => void (d.mod.env = e))} />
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
      <Card title="Operator 3" className={`accent-osc${off}`} right={<Toggle label="Operator 3 on" on={o.on} onChange={(v) => edit((d) => void (d.op3.on = v))} />}>
        <Segmented label="Algorithm" options={ALGORITHM_OPTIONS} value={o.algorithm} onChange={(a) => edit((d) => void (d.op3.algorithm = a))} small />
        <WavePicker label="Operator 3 waveform" value={o.wave} onChange={(w) => edit((d) => void (d.op3.wave = w))} />
        <Knobs>
          <Knob label="Ratio" value={o.ratio} min={0.25} max={16} steps={RATIOS} format={fmt.ratio} defaultValue={D.op3.ratio} onChange={(v) => edit((d) => void (d.op3.ratio = v))} />
          <Knob label="Fine" value={o.fine} min={-100} max={100} step={1} bipolar format={fmt.cents} defaultValue={0} onChange={(v) => edit((d) => void (d.op3.fine = v))} />
          {/* Separate knobs rather than one relabelled knob, so each keeps its own MIDI learn ID. */}
          {o.algorithm === 'dual' ? (
            <Knob label="Level" value={o.level} min={0} max={1} format={fmt.pct} defaultValue={D.op3.level} onChange={(v) => edit((d) => void (d.op3.level = v))} />
          ) : (
            <Knob label="Index" value={o.index} min={0} max={20} curve="pow" format={fmt.num} defaultValue={D.op3.index} onChange={(v) => edit((d) => void (d.op3.index = v))} />
          )}
          <Knob label="Env amt" value={o.envAmount} min={0} max={1} format={fmt.pct} defaultValue={D.op3.envAmount} onChange={(v) => edit((d) => void (d.op3.envAmount = v))} />
        </Knobs>
      </Card>
      <Card title="Operator 3 envelope" className={`accent-osc${off}`}>
        <EnvelopeEditor env={o.env} defaults={D.op3.env} onChange={(e) => edit((d) => void (d.op3.env = e))} />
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
  return (
    <>
      <Card title="Filter" className="accent-filter">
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
          <Knob label="Cutoff" value={p.filter.cutoff} min={20} max={18000} curve="log" format={fmt.hz} defaultValue={D.filter.cutoff} onChange={(v) => edit((d) => void (d.filter.cutoff = v))} />
          <Knob label="Reso" value={p.filter.resonance} min={0} max={1} format={fmt.pct} defaultValue={D.filter.resonance} onChange={(v) => edit((d) => void (d.filter.resonance = v))} />
          <Knob label="Env amt" value={p.filter.envAmount} min={-5} max={5} step={0.1} bipolar format={fmt.oct} defaultValue={0} onChange={(v) => edit((d) => void (d.filter.envAmount = v))} />
          <Knob label="Key track" value={p.filter.keyTrack} min={0} max={1} format={fmt.pct} defaultValue={D.filter.keyTrack} onChange={(v) => edit((d) => void (d.filter.keyTrack = v))} />
        </Knobs>
      </Card>
      <Card title="Filter envelope" className="accent-filter">
        <EnvelopeEditor env={p.filter.env} defaults={D.filter.env} onChange={(e) => edit((d) => void (d.filter.env = e))} />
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
      <Card title="Amp envelope" className="accent-amp">
        <EnvelopeEditor env={p.amp.env} defaults={D.amp.env} onChange={(e) => edit((d) => void (d.amp.env = e))} />
      </Card>
      <Card title="Voice" className="accent-amp">
        <Segmented label="Voice mode" options={MODE_OPTIONS} value={p.voice.mode} onChange={(m) => edit((d) => void (d.voice.mode = m))} />
        <Knobs>
          <Knob label="Glide" value={p.voice.glide} min={0} max={1} curve="pow" format={fmt.time} defaultValue={D.voice.glide} disabled={p.voice.mode === 'poly'} onChange={(v) => edit((d) => void (d.voice.glide = v))} />
          <Knob label="Velocity" value={p.amp.velocity} min={0} max={1} format={fmt.pct} defaultValue={D.amp.velocity} onChange={(v) => edit((d) => void (d.amp.velocity = v))} />
          <Knob label="Level" value={p.amp.level} min={0} max={1} format={fmt.pct} defaultValue={D.amp.level} onChange={(v) => edit((d) => void (d.amp.level = v))} />
          <Knob label="Master" value={p.master} min={0} max={1} format={fmt.pct} defaultValue={D.master} onChange={(v) => edit((d) => void (d.master = v))} />
        </Knobs>
      </Card>
    </>
  )
}

const DEST_OPTIONS: { value: LfoDest; label: string; title: string }[] = [
  { value: 'off', label: 'Off', title: 'Not routed' },
  { value: 'pitch', label: 'Pitch', title: 'Vibrato' },
  { value: 'cutoff', label: 'Cutoff', title: 'Filter sweep' },
  { value: 'index', label: 'FM', title: 'FM index (timbre)' },
  { value: 'amp', label: 'Amp', title: 'Tremolo' },
  { value: 'pan', label: 'Pan', title: 'Auto-pan' },
]

function LfoCard({ title, lfo, set }: { title: string; lfo: Lfo; set: (change: (l: Lfo) => void) => void }) {
  return (
    <Card title={title} className="accent-lfo">
      <Segmented label={`${title} destination`} options={DEST_OPTIONS} value={lfo.dest} onChange={(v) => set((l) => void (l.dest = v))} small />
      <WavePicker label={`${title} waveform`} value={lfo.wave} onChange={(w) => set((l) => void (l.wave = w))} />
      <Knobs>
        <Knob label="Rate" value={lfo.rate} min={0.05} max={30} curve="log" format={fmt.hz} defaultValue={5} onChange={(v) => set((l) => void (l.rate = v))} />
        <Knob label="Depth" value={lfo.depth} min={0} max={1} format={fmt.pct} defaultValue={0} disabled={lfo.dest === 'off'} onChange={(v) => set((l) => void (l.depth = v))} />
      </Knobs>
    </Card>
  )
}

export function LfoSection({ patch: p, edit }: Props) {
  return (
    <>
      <LfoCard title="LFO 1" lfo={p.lfo1} set={(c) => edit((d) => c(d.lfo1))} />
      <LfoCard title="LFO 2" lfo={p.lfo2} set={(c) => edit((d) => c(d.lfo2))} />
    </>
  )
}

export function FxSection({ patch: p, edit }: Props) {
  const fx = p.fx
  return (
    <>
      <Card title="Drive" className={`accent-fx${fx.drive.on ? '' : ' off'}`} right={<Toggle label="Drive on" on={fx.drive.on} onChange={(v) => edit((d) => void (d.fx.drive.on = v))} />}>
        <Knobs>
          <Knob label="Amount" value={fx.drive.amount} min={0} max={1} format={fmt.pct} defaultValue={D.fx.drive.amount} onChange={(v) => edit((d) => void (d.fx.drive.amount = v))} />
          <Knob label="Mix" value={fx.drive.mix} min={0} max={1} format={fmt.pct} defaultValue={D.fx.drive.mix} onChange={(v) => edit((d) => void (d.fx.drive.mix = v))} />
        </Knobs>
      </Card>
      <Card title="Chorus" className={`accent-fx${fx.chorus.on ? '' : ' off'}`} right={<Toggle label="Chorus on" on={fx.chorus.on} onChange={(v) => edit((d) => void (d.fx.chorus.on = v))} />}>
        <Knobs>
          <Knob label="Rate" value={fx.chorus.rate} min={0.05} max={10} curve="log" format={fmt.hz} defaultValue={D.fx.chorus.rate} onChange={(v) => edit((d) => void (d.fx.chorus.rate = v))} />
          <Knob label="Depth" value={fx.chorus.depth} min={0} max={1} format={fmt.pct} defaultValue={D.fx.chorus.depth} onChange={(v) => edit((d) => void (d.fx.chorus.depth = v))} />
          <Knob label="Mix" value={fx.chorus.mix} min={0} max={1} format={fmt.pct} defaultValue={D.fx.chorus.mix} onChange={(v) => edit((d) => void (d.fx.chorus.mix = v))} />
        </Knobs>
      </Card>
      <Card title="Phaser" className={`accent-fx${fx.phaser.on ? '' : ' off'}`} right={<Toggle label="Phaser on" on={fx.phaser.on} onChange={(v) => edit((d) => void (d.fx.phaser.on = v))} />}>
        <Knobs>
          <Knob label="Rate" value={fx.phaser.rate} min={0.05} max={10} curve="log" format={fmt.hz} defaultValue={D.fx.phaser.rate} onChange={(v) => edit((d) => void (d.fx.phaser.rate = v))} />
          <Knob label="Range" value={fx.phaser.octaves} min={0.5} max={6} format={(v) => `${v.toFixed(1)} oct`} defaultValue={D.fx.phaser.octaves} onChange={(v) => edit((d) => void (d.fx.phaser.octaves = v))} />
          <Knob label="Mix" value={fx.phaser.mix} min={0} max={1} format={fmt.pct} defaultValue={D.fx.phaser.mix} onChange={(v) => edit((d) => void (d.fx.phaser.mix = v))} />
        </Knobs>
      </Card>
      <Card
        title="Delay"
        className={`accent-fx${fx.delay.on ? '' : ' off'}`}
        right={<Toggle label="Delay on" on={fx.delay.on} onChange={(v) => edit((d) => void (d.fx.delay.on = v))} />}
      >
        <Segmented
          label="Delay type"
          small
          options={[
            { value: 'mono', label: 'Mono' },
            { value: 'pp', label: 'Ping-pong' },
          ]}
          value={fx.delay.pingPong ? 'pp' : 'mono'}
          onChange={(v) => edit((d) => void (d.fx.delay.pingPong = v === 'pp'))}
        />
        <Knobs>
          <Knob label="Time" value={fx.delay.time} min={0.02} max={1.5} curve="pow" format={fmt.time} defaultValue={D.fx.delay.time} onChange={(v) => edit((d) => void (d.fx.delay.time = v))} />
          <Knob label="Feedback" value={fx.delay.feedback} min={0} max={0.9} format={fmt.pct} defaultValue={D.fx.delay.feedback} onChange={(v) => edit((d) => void (d.fx.delay.feedback = v))} />
          <Knob label="Mix" value={fx.delay.mix} min={0} max={1} format={fmt.pct} defaultValue={D.fx.delay.mix} onChange={(v) => edit((d) => void (d.fx.delay.mix = v))} />
        </Knobs>
      </Card>
      <Card title="Reverb" className={`accent-fx${fx.reverb.on ? '' : ' off'}`} right={<Toggle label="Reverb on" on={fx.reverb.on} onChange={(v) => edit((d) => void (d.fx.reverb.on = v))} />}>
        <Knobs>
          <Knob label="Size" value={fx.reverb.decay} min={0.2} max={6} curve="pow" format={fmt.time} defaultValue={D.fx.reverb.decay} onChange={(v) => edit((d) => void (d.fx.reverb.decay = v))} />
          <Knob label="Mix" value={fx.reverb.mix} min={0} max={1} format={fmt.pct} defaultValue={D.fx.reverb.mix} onChange={(v) => edit((d) => void (d.fx.reverb.mix = v))} />
        </Knobs>
      </Card>
    </>
  )
}
