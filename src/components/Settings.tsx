import { useState } from 'react'
import { BUFFER_OPTIONS, loadBuffer, saveBuffer } from '../audioSettings'
import { Segmented } from './controls'
import { Sheet } from './PresetBar'

export function Settings({ onClose }: { onClose: () => void }) {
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
      </div>
    </Sheet>
  )
}
