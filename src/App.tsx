import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as Tone from 'tone'
import './App.css'
import { Keyboard } from './components/Keyboard'
import { PresetBar } from './components/PresetBar'
import { Scope } from './components/Scope'
import { SequencerPanel } from './components/Sequencer'
import { Settings } from './components/Settings'
import { AmpSection, FilterSection, FxSection, LfoSection, OscSection } from './components/Sections'
import { Segmented } from './components/controls'
import { lfoName, LfoPickProvider, type LfoPick } from './components/lfoPick'
import { HeldNotes } from './heldNotes'
import { useMidi } from './midi'
import { knobName, MidiLearnProvider, useMidiLearn } from './midiLearn'
import { usePatchHistory } from './patchHistory'
import { loadCurrent, loadUserPatches, patchFromHash, saveCurrent, saveUserPatches, shareUrl, type CurrentState } from './storage'
import { loadAdditive } from './synth/additive'
import { SynthEngine } from './synth/engine'
import { modTarget, type ModTarget } from './synth/modTargets'
import { DEFAULT_PATCH, patchesEqual, type LfoKey, type Patch } from './synth/patch'
import { FACTORY_PRESETS, PRESET_GROUPS } from './synth/presets'

const TABS = [
  { id: 'osc', label: 'FM', Section: OscSection },
  { id: 'filter', label: 'Filter', Section: FilterSection },
  { id: 'amp', label: 'Amp', Section: AmpSection },
  { id: 'lfo', label: 'LFO', Section: LfoSection },
  { id: 'fx', label: 'FX', Section: FxSection },
  { id: 'seq', label: 'Seq', Section: null },
] as const
type TabId = (typeof TABS)[number]['id']
type View = 'synth' | 'seq'

const VIEW_OPTIONS: { value: View; label: string }[] = [
  { value: 'synth', label: 'Synth' },
  { value: 'seq', label: 'Sequencer' },
]

function initialState(): CurrentState {
  const shared = patchFromHash(window.location.hash)
  if (shared) {
    history.replaceState(null, '', window.location.pathname + window.location.search)
    return { patch: shared, source: null }
  }
  const first = FACTORY_PRESETS[0]
  return loadCurrent() ?? { patch: first, source: { kind: 'factory', name: first.name } }
}

export default function App() {
  const { state, canUndo, canRedo, edit, replace, markSaved, forgetSource, undo, redo } = usePatchHistory(initialState)
  const [userPatches, setUserPatches] = useState(loadUserPatches)
  const [tab, setTab] = useState<TabId>('osc')
  // Wide screens show every editor panel at once, so they only switch between
  // the editors and the sequencer. Deriving that from the phone tab keeps both
  // layouts in step when the window is resized.
  const view: View = tab === 'seq' ? 'seq' : 'synth'
  const lastEditorTab = useRef<TabId>('osc')
  const selectTab = (id: TabId) => {
    if (id !== 'seq') lastEditorTab.current = id
    setTab(id)
  }
  const [engine, setEngine] = useState<SynthEngine | null>(null)
  const [audioOn, setAudioOn] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [heldNotes] = useState(() => new HeldNotes())
  const { patch, source } = state
  const patchRef = useRef(patch)
  const engineRef = useRef<SynthEngine | null>(null)

  useEffect(() => {
    patchRef.current = patch
    // Ahead of the engine, so the first note already has it. A failure is reported there.
    if (patch.carrier.source === 'additive') loadAdditive(Tone.getContext()).catch(() => {})
    engineRef.current?.setPatch(patch)
  }, [patch])

  /**
   * The audio graph is built on the first gesture: browsers only start audio
   * from one, and nodes made before warn about a suspended context.
   */
  const ensureEngine = useCallback(() => {
    if (Tone.getContext().state !== 'running') {
      const nav = navigator as Navigator & { audioSession?: { type: string } }
      // iOS: play even when the ring/silent switch is on silent.
      if (nav.audioSession) nav.audioSession.type = 'playback'
      void Tone.start().then(() => setAudioOn(Tone.getContext().state === 'running'))
    } else if (!audioOn) {
      setAudioOn(true)
    }
    if (!engineRef.current) {
      engineRef.current = new SynthEngine(patchRef.current)
      setEngine(engineRef.current)
    }
    return engineRef.current
  }, [audioOn])

  useEffect(
    () => () => {
      engineRef.current?.dispose()
      engineRef.current = null
    },
    [],
  )

  // Remember the patch being edited (debounced: knobs change it many times a
  // second), and at once when the page goes away.
  useEffect(() => {
    const t = setTimeout(() => saveCurrent(state), 300)
    const flush = () => saveCurrent(state)
    window.addEventListener('pagehide', flush)
    return () => {
      clearTimeout(t)
      window.removeEventListener('pagehide', flush)
    }
  }, [state])

  useEffect(() => {
    const start = () => ensureEngine()
    const hidden = () => {
      if (!document.hidden) return
      engineRef.current?.allNotesOff()
      heldNotes.clear()
    }
    window.addEventListener('pointerdown', start, true)
    window.addEventListener('keydown', start, true)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      window.removeEventListener('pointerdown', start, true)
      window.removeEventListener('keydown', start, true)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [ensureEngine, heldNotes])

  // A share link opened in a tab that already runs the app.
  useEffect(() => {
    const onHash = () => {
      const shared = patchFromHash(window.location.hash)
      if (!shared) return
      history.replaceState(null, '', window.location.pathname + window.location.search)
      engineRef.current?.allNotesOff()
      replace({ patch: shared, source: null })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [replace])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 2200)
    return () => clearTimeout(t)
  }, [toast])

  // The history holds sounds, not sequences: undoing while the sequencer is
  // open would change a sound whose controls are out of sight.
  const undoable = canUndo && view === 'synth'
  const redoable = canRedo && view === 'synth'
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const k = e.key.toLowerCase()
      const back = k === 'z' && !e.shiftKey
      if (!back && k !== 'y' && k !== 'z') return
      // Text fields keep their own undo.
      if ((e.target as Element | null)?.closest?.('input:not([type=range]):not([type=checkbox]), textarea')) return
      e.preventDefault()
      if (back && undoable) undo()
      else if (!back && redoable) redo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undoable, redoable, undo, redo])

  const sourcePatch = useMemo(() => {
    if (!source) return null
    const list = source.kind === 'factory' ? FACTORY_PRESETS : userPatches
    return list.find((p) => p.name === source.name) ?? null
  }, [source, userPatches])
  const edited = sourcePatch ? !patchesEqual(sourcePatch, patch) : false

  const load = (p: Patch, src: CurrentState['source']) => {
    engine?.allNotesOff()
    replace({ patch: structuredClone(p), source: src })
  }

  const step = (dir: -1 | 1) => {
    const all = [
      ...FACTORY_PRESETS.map((p) => ({ p, src: { kind: 'factory' as const, name: p.name } })),
      ...userPatches.map((p) => ({ p, src: { kind: 'user' as const, name: p.name } })),
    ]
    const i = all.findIndex((x) => x.src.kind === source?.kind && x.src.name === source?.name)
    const next = all[i < 0 ? 0 : (i + dir + all.length) % all.length]
    load(next.p, next.src)
  }

  const save = (name: string) => {
    const saved = { ...structuredClone(patch), name }
    const list = userPatches.some((p) => p.name === name)
      ? userPatches.map((p) => (p.name === name ? saved : p))
      : [...userPatches, saved]
    setUserPatches(list)
    saveUserPatches(list)
    markSaved({ patch: saved, source: { kind: 'user', name } })
    setToast(`Saved “${name}”`)
  }

  const deleteUser = (name: string) => {
    const list = userPatches.filter((p) => p.name !== name)
    setUserPatches(list)
    saveUserPatches(list)
    forgetSource({ kind: 'user', name })
  }

  const share = async () => {
    const url = shareUrl(patch)
    const coarse = window.matchMedia('(pointer: coarse)').matches
    try {
      if (coarse && navigator.share) {
        await navigator.share({ title: `SynthLab – ${patch.name}`, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setToast('Link copied: anyone opening it gets this sound')
    } catch (e) {
      if ((e as Error).name !== 'AbortError') window.prompt('Copy this link to share the sound:', url)
    }
  }

  const noteOn = useCallback(
    (n: number, v: number) => {
      heldNotes.press(n)
      ensureEngine().noteOn(n, v)
    },
    [ensureEngine, heldNotes],
  )
  const noteOff = useCallback(
    (n: number) => {
      heldNotes.release(n)
      engineRef.current?.noteOff(n)
    },
    [heldNotes],
  )
  const stopAll = () => {
    engineRef.current?.allNotesOff()
    heldNotes.clear()
  }

  const { learn, controlChange } = useMidiLearn((cc, id) => setToast(`CC ${cc} → ${knobName(id)}`))
  const { learning, setLearning } = learn
  useEffect(() => {
    if (!learning) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setLearning(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [learning, setLearning])

  const [picking, setPicking] = useState<LfoKey | null>(null)
  // Both modes take over tapping a knob: only one can be on.
  const toggleLearning = (on: boolean) => {
    if (on) setPicking(null)
    setLearning(on)
  }
  const lfoPick: LfoPick = {
    picking,
    current: picking && patch[picking].target,
    start: (lfo) => {
      setLearning(false)
      setPicking(lfo)
    },
    pick: (target: ModTarget) => {
      if (!picking) return
      edit((d) => {
        const l = d[picking]
        l.on = true
        l.dest = 'knob'
        l.target = target
        // At depth 0 picking a knob would seem to do nothing.
        if (l.depth === 0) l.depth = 0.25
      })
      setToast(`${lfoName(picking)} → ${modTarget(target).name}`)
      setPicking(null)
      selectTab('lfo')
    },
  }
  useEffect(() => {
    if (!picking) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPicking(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [picking])

  const midi = useMidi({
    controlChange,
    noteOn,
    noteOff,
    sustain: (down) => engineRef.current?.setSustain(down),
    pitchBend: (cents) => engineRef.current?.setPitchBend(cents),
    modWheel: (amount) => engineRef.current?.setModWheel(amount),
    allNotesOff: stopAll,
  })

  // Phones have room for these in the top bar only, wider screens (and
  // landscape phones, which hide the top bar) next to the sound they act on.
  const historyButtons = (place: 'top' | 'bar') => (
    <div className={`history-btns in-${place}`}>
      <button type="button" className="icon-btn" onClick={undo} disabled={!undoable} aria-label="Undo" title="Undo sound change (Ctrl+Z)">
        ↶
      </button>
      <button type="button" className="icon-btn" onClick={redo} disabled={!redoable} aria-label="Redo" title="Redo sound change (Ctrl+Shift+Z)">
        ↷
      </button>
    </div>
  )

  return (
    <MidiLearnProvider value={learn}>
    <LfoPickProvider value={lfoPick}>
    <div className={`app${learning ? ' learning' : ''}`}>
      <header className="top">
        <div className="brand" aria-label="SynthLab">
          <span className="brand-mark">◢</span>
          <span className="brand-name">
            Synth<b>Lab</b>
          </span>
        </div>
        <Scope waveform={engine?.waveform ?? null} />
        {historyButtons('top')}
        {(midi.status === 'ready' || learning) && (
          <button
            type="button"
            className={`icon-btn panic learn-btn${learning ? ' on' : ''}`}
            onClick={() => toggleLearning(!learning)}
            aria-pressed={learning}
            title="MIDI learn: assign controls on your MIDI device to knobs"
          >
            Learn
          </button>
        )}
        <button type="button" className="icon-btn panic" onClick={() => setSettingsOpen(true)} aria-label="Settings" title="Settings">
          ⚙
        </button>
        <button type="button" className="icon-btn panic" onClick={stopAll} aria-label="Stop all notes" title="Stop all notes">
          ■
        </button>
      </header>

      <PresetBar
        patch={patch}
        source={source}
        edited={edited}
        groups={PRESET_GROUPS}
        userPatches={userPatches}
        onLoad={load}
        onInit={() => load({ ...DEFAULT_PATCH, name: 'New patch' }, null)}
        onStep={step}
        onSave={save}
        onDeleteUser={deleteUser}
        onShare={() => void share()}
        history={historyButtons('bar')}
        lead={
          <div className={`view-switch view-${view}`}>
            <Segmented label="View" options={VIEW_OPTIONS} value={view} onChange={(v) => selectTab(v === 'seq' ? 'seq' : lastEditorTab.current)} />
          </div>
        }
      />

      <nav className="tabs" role="tablist" aria-label="Sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            className={`tab tab-${t.id}${tab === t.id ? ' on' : ''}`}
            onClick={() => selectTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main className={`panels view-${view}`}>
        {TABS.map(({ id, label, Section }) => (
          <div key={id} id={`panel-${id}`} role="tabpanel" className={`panel panel-${id}${tab === id ? ' active' : ''}`}>
            <h2 className="panel-title">{id === 'seq' ? 'Sequencer' : label}</h2>
            {Section ? <Section patch={patch} edit={edit} /> : <SequencerPanel getEngine={ensureEngine} heldNotes={heldNotes} />}
          </div>
        ))}
      </main>

      <Keyboard onNoteOn={noteOn} onNoteOff={noteOff} externalNotes={midi.notes} />

      {!audioOn && (
        <div className="audio-hint">{midi.notes.size ? 'Tap anywhere to start the sound' : 'Tap a key to start the sound'}</div>
      )}
      {learning && (
        <div className="learn-bar" role="status">
          <span>
            {learn.armed
              ? `Move a knob or slider on your MIDI device for ${knobName(learn.armed)}`
              : 'MIDI learn: tap a knob, then move a control on your MIDI device'}
          </span>
          <button type="button" onClick={() => setLearning(false)}>
            Done
          </button>
        </div>
      )}
      {picking && (
        <div className="learn-bar pick-bar" role="status">
          <span>Tap a knob for {lfoName(picking)} to move</span>
          <button type="button" onClick={() => setPicking(null)}>
            Cancel
          </button>
        </div>
      )}
      {settingsOpen && (
        <Settings
          onClose={() => setSettingsOpen(false)}
          midi={midi}
          learn={learn}
          onStartLearn={() => {
            setSettingsOpen(false)
            toggleLearning(true)
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
    </LfoPickProvider>
    </MidiLearnProvider>
  )
}
