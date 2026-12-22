import { useEffect, useRef, useState } from 'react'
import type { PresetGroup } from '../synth/presets'
import type { Patch } from '../synth/patch'
import type { CurrentState } from '../storage'

type Source = CurrentState['source']

interface Props {
  patch: Patch
  source: Source
  edited: boolean
  groups: PresetGroup[]
  userPatches: Patch[]
  onLoad: (patch: Patch, source: Source) => void
  onInit: () => void
  onStep: (dir: -1 | 1) => void
  onSave: (name: string) => void
  onDeleteUser: (name: string) => void
  onShare: () => void
  /** Shown before the preset controls (the wide layout's Synth/Sequencer switch). */
  lead?: React.ReactNode
  /** Undo and redo, shown before Save. */
  history?: React.ReactNode
}

export function PresetBar(props: Props) {
  const { patch, source, edited, onStep, onShare, lead, history } = props
  const [browsing, setBrowsing] = useState(false)
  const [saving, setSaving] = useState(false)

  return (
    <div className="preset-bar">
      {lead}
      <button type="button" className="icon-btn" onClick={() => onStep(-1)} aria-label="Previous preset">
        ‹
      </button>
      <button type="button" className="preset-name" onClick={() => setBrowsing(true)} aria-haspopup="dialog">
        <span className="preset-kind">{source?.kind === 'user' ? 'My patch' : source ? 'Preset' : 'Unsaved'}</span>
        <span className="preset-title">
          {patch.name}
          {edited && <span className="edited-dot" title="Edited" aria-label="edited" />}
        </span>
      </button>
      <button type="button" className="icon-btn" onClick={() => onStep(1)} aria-label="Next preset">
        ›
      </button>
      {history}
      <button type="button" className="text-btn" onClick={() => setSaving(true)}>
        Save
      </button>
      <button type="button" className="text-btn" onClick={onShare}>
        Share
      </button>
      {browsing && <PresetBrowser {...props} onClose={() => setBrowsing(false)} />}
      {saving && <SaveDialog {...props} onClose={() => setSaving(false)} />}
    </div>
  )
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEscape(onClose)
  return (
    <div className="sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  )
}

function PresetBrowser({ groups, userPatches, source, onLoad, onInit, onDeleteUser, onClose }: Props & { onClose: () => void }) {
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'center' })
  }, [])
  const isCurrent = (kind: 'factory' | 'user', name: string) => source?.kind === kind && source.name === name

  return (
    <Sheet title="Sounds" onClose={onClose}>
      <button
        type="button"
        className="preset-item init"
        onClick={() => {
          onInit()
          onClose()
        }}
      >
        ＋ Start from scratch
      </button>
      <h4 className="preset-group">My patches</h4>
      {userPatches.length === 0 && <p className="empty">Patches you save appear here.</p>}
      <div className="preset-grid">
        {userPatches.map((p) => (
          <div key={p.name} className={`preset-item user${isCurrent('user', p.name) ? ' current' : ''}`}>
            <button
              type="button"
              ref={isCurrent('user', p.name) ? current : undefined}
              onClick={() => {
                onLoad(p, { kind: 'user', name: p.name })
                onClose()
              }}
            >
              {p.name}
            </button>
            <button
              type="button"
              className="delete"
              aria-label={`Delete ${p.name}`}
              onClick={() => {
                if (confirm(`Delete “${p.name}”?`)) onDeleteUser(p.name)
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      {groups.map((g) => (
        <div key={g.name}>
          <h4 className="preset-group">{g.name}</h4>
          <div className="preset-grid">
            {g.presets.map((p) => (
              <button
                type="button"
                key={p.name}
                ref={isCurrent('factory', p.name) ? current : undefined}
                className={`preset-item${isCurrent('factory', p.name) ? ' current' : ''}`}
                onClick={() => {
                  onLoad(p, { kind: 'factory', name: p.name })
                  onClose()
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Sheet>
  )
}

function SaveDialog({ patch, source, userPatches, onSave, onClose }: Props & { onClose: () => void }) {
  const [name, setName] = useState(source?.kind === 'user' ? patch.name : source ? `${patch.name} (mine)` : patch.name)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  const trimmed = name.trim().slice(0, 40)
  const exists = userPatches.some((p) => p.name === trimmed)

  return (
    <Sheet title="Save patch" onClose={onClose}>
      <form
        className="save-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!trimmed) return
          onSave(trimmed)
          onClose()
        }}
      >
        <label>
          Name
          <input ref={input} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
        </label>
        {exists && <p className="hint">A patch with this name exists and will be replaced.</p>}
        <div className="form-actions">
          <button type="button" className="text-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="primary-btn" disabled={!trimmed}>
            {exists ? 'Replace' : 'Save'}
          </button>
        </div>
      </form>
    </Sheet>
  )
}
