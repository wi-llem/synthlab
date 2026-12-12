import { useState } from 'react'
import { BUFFER_OPTIONS, loadBuffer, saveBuffer } from '../audioSettings'
import { BEND_RANGES, type useMidi } from '../midi'
import { Segmented, Toggle } from './controls'
import { Sheet } from './PresetBar'

type Midi = ReturnType<typeof useMidi>

export function Settings({ onClose, midi }: { onClose: () => void; midi: Midi }) {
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
