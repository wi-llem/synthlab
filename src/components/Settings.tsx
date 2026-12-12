import { useState } from 'react'
import { BUFFER_OPTIONS, loadBuffer, saveBuffer } from '../audioSettings'
import { BEND_RANGES, type useMidi } from '../midi'
import { knobName, type MidiLearn } from '../midiLearn'
import { Segmented, Toggle } from './controls'
import { Sheet } from './PresetBar'

type Midi = ReturnType<typeof useMidi>

interface Props {
  onClose: () => void
  midi: Midi
  learn: MidiLearn
  onStartLearn: () => void
}

export function Settings({ onClose, midi, learn, onStartLearn }: Props) {
  const [buffer] = useState(loadBuffer)
  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="settings">
        <h4 className="preset-group">Audio buffer</h4>
        <Segmented
          label="Audio buffer"
          options={BUFFER_OPTIONS}
          value={buffer}
          onChange={(v) => {
            if (v === buffer) return
            saveBuffer(v)
            window.location.reload()
          }}
        />
        <p className="hint">
          If the sound crackles or drops out, pick a larger buffer: notes start a few milliseconds later, but the
          device gets more time to compute the sound. Changing it reloads the page; your sound is kept.
        </p>

        <h4 className="preset-group">MIDI</h4>
        <MidiSettings midi={midi} />
        {midi.status === 'ready' && <KnobAssignments learn={learn} onStartLearn={onStartLearn} />}
      </div>
    </Sheet>
  )
}

function MidiSettings({ midi }: { midi: Midi }) {
  const { settings, setSettings, status, devices } = midi
  if (status === 'unsupported') {
    return (
      <p className="hint">
        This browser can’t use MIDI devices. Chrome, Edge, Opera and Firefox can, on computers and Android; Safari and
        iOS can’t.
      </p>
    )
  }
  const missing = settings.input !== 'all' && !devices.some((d) => d.id === settings.input)
  return (
    <>
      <div className="setting-row">
        <span>Play from MIDI keyboards</span>
        <Toggle label="Play from MIDI keyboards" on={settings.enabled} onChange={(enabled) => setSettings({ enabled })} />
      </div>
      {status === 'pending' && <p className="hint">Waiting for permission to use MIDI devices…</p>}
      {status === 'denied' && (
        <p className="hint">
          MIDI access was refused. Allow it in the browser’s site settings, then turn MIDI off and on again.
        </p>
      )}
      {status === 'ready' && (
        <>
          <label className="setting-row">
            <span>Device</span>
            <select value={settings.input} onChange={(e) => setSettings({ input: e.target.value })}>
              <option value="all">All devices</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
              {missing && <option value={settings.input}>(not connected)</option>}
            </select>
          </label>
          <label className="setting-row">
            <span>Channel</span>
            <select value={settings.channel} onChange={(e) => setSettings({ channel: Number(e.target.value) })}>
              <option value={0}>All channels</option>
              {Array.from({ length: 16 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <div className="setting-row">
            <span>Pitch bend</span>
            <Segmented
              small
              label="Pitch bend range"
              value={settings.bendRange}
              onChange={(bendRange) => setSettings({ bendRange })}
              options={BEND_RANGES.map((r) => ({ value: r, label: `±${r}`, title: `${r} semitones` }))}
            />
          </div>
          <p className="hint">
            {devices.length === 0
              ? 'No MIDI device found. Plug one in: it is picked up at once. '
              : `${devices.length} device${devices.length > 1 ? 's' : ''} connected. `}
            Velocity, the sustain pedal, pitch bend and the mod wheel (vibrato) all play.
          </p>
        </>
      )}
    </>
  )
}

function KnobAssignments({ learn, onStartLearn }: { learn: MidiLearn; onStartLearn: () => void }) {
  const entries = Object.entries(learn.map)
    .map(([cc, id]) => ({ cc: Number(cc), id }))
    .sort((a, b) => a.cc - b.cc)
  return (
    <>
      <h4 className="preset-group">MIDI knobs</h4>
      <p className="hint">
        Let knobs and sliders on your MIDI device turn the knobs here. Tap Learn, tap a knob, then move a control. A
        control assigned to a knob no longer does its usual job (the mod wheel stops adding vibrato).
      </p>
      {entries.length > 0 && (
        <ul className="cc-list">
          {entries.map(({ cc, id }) => (
            <li key={cc}>
              <span className="cc-num">CC {cc}</span>
              <span className="cc-name">{knobName(id)}</span>
              <button type="button" className="icon-btn" onClick={() => learn.unassign(cc)} aria-label={`Remove CC ${cc} from ${knobName(id)}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="form-actions">
        {entries.length > 0 && (
          <button type="button" className="text-btn" onClick={learn.clear}>
            Clear all
          </button>
        )}
        <button type="button" className="primary-btn" onClick={onStartLearn}>
          Learn
        </button>
      </div>
    </>
  )
}
