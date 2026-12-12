import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

/**
 * MIDI input through the Web MIDI API (Chrome, Edge, Opera, Firefox; not
 * Safari or iOS). Access is asked for only once the player turns MIDI on in
 * the settings, since browsers show a permission prompt for it; the choice is
 * remembered, and on later visits access is asked for at once.
 */

export interface MidiSettings {
  enabled: boolean
  /** A MIDIInput id, or 'all'. */
  input: string
  /** 1–16, or 0 for all channels. */
  channel: number
  /** Pitch-bend range in semitones. */
  bendRange: number
}

export type MidiStatus = 'unsupported' | 'off' | 'pending' | 'ready' | 'denied'

export interface MidiHandlers {
  noteOn: (note: number, velocity: number) => void
  noteOff: (note: number) => void
  /** Sustain pedal (CC 64). */
  sustain: (down: boolean) => void
  /** In cents. */
  pitchBend: (cents: number) => void
  /** Mod wheel (CC 1), 0–1. */
  modWheel: (amount: number) => void
  allNotesOff: () => void
  /** Any control change (value 0–1), first: true if it was used, which skips the built-in meaning. */
  controlChange?: (cc: number, value: number) => boolean
}

export const BEND_RANGES = [2, 7, 12]

const KEY = 'synthlab.midi'
const DEFAULTS: MidiSettings = { enabled: false, input: 'all', channel: 0, bendRange: 2 }

export const midiSupported = () => typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator

function loadSettings(): MidiSettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<MidiSettings> | null
    if (!s) return DEFAULTS
    return {
      enabled: s.enabled === true,
      input: typeof s.input === 'string' ? s.input : DEFAULTS.input,
      channel: Number.isInteger(s.channel) && s.channel! >= 0 && s.channel! <= 16 ? s.channel! : DEFAULTS.channel,
      bendRange: BEND_RANGES.includes(s.bendRange!) ? s.bendRange! : DEFAULTS.bendRange,
    }
  } catch {
    return DEFAULTS
  }
}

function saveSettings(s: MidiSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // no storage
  }
}

export interface MidiDevice {
  id: string
  name: string
}

function listInputs(access: MIDIAccess): MidiDevice[] {
  return [...access.inputs.values()]
    .filter((i) => i.state === 'connected')
    .map((i) => ({ id: i.id, name: i.name || i.manufacturer || 'MIDI device' }))
}

export function useMidi(handlers: MidiHandlers) {
  const [settings, setSettingsState] = useState(loadSettings)
  // The answer to the last request for access, while MIDI is on.
  const [result, setResult] = useState<MIDIAccess | 'denied' | null>(null)
  const [portsVersion, setPortsVersion] = useState(0)
  /** Notes held on MIDI keyboards, for the on-screen keyboard. */
  const [notes, setNotes] = useState<ReadonlySet<number>>(new Set())

  const h = useRef(handlers)
  useLayoutEffect(() => {
    h.current = handlers
  })

  const setSettings = useCallback((change: Partial<MidiSettings>) => {
    if (change.enabled !== undefined) setResult(null)
    setSettingsState((s) => {
      const next = { ...s, ...change }
      saveSettings(next)
      return next
    })
  }, [])

  // Ask for access while MIDI is on.
  useEffect(() => {
    if (!midiSupported() || !settings.enabled) return
    let live = true
    navigator.requestMIDIAccess().then(
      (a) => live && setResult(a),
      () => live && setResult('denied'),
    )
    return () => {
      live = false
    }
  }, [settings.enabled])

  const access = settings.enabled && result && result !== 'denied' ? result : null
  const status: MidiStatus = !midiSupported()
    ? 'unsupported'
    : !settings.enabled
      ? 'off'
      : result === null
        ? 'pending'
        : result === 'denied'
          ? 'denied'
          : 'ready'

  // Follow devices being plugged in and out.
  useEffect(() => {
    if (!access) return
    const bump = () => setPortsVersion((v) => v + 1)
    access.addEventListener('statechange', bump)
    return () => access.removeEventListener('statechange', bump)
  }, [access])
  // portsVersion: re-read the ports after each change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const devices = useMemo(() => (access ? listInputs(access) : []), [access, portsVersion])
  // Changes only when devices come or go, not when a port merely opens.
  const deviceKey = devices.map((d) => d.id).join('\n')

  // Listen to the chosen inputs.
  useEffect(() => {
    if (!access) return
    const { input, channel, bendRange } = settings
    // How many sources hold each note: two keyboards may play the same one.
    const held = new Map<number, number>()
    let sustainDown = false
    let bent = false
    let modded = false
    const show = () => setNotes(new Set(held.keys()))

    const noteOff = (n: number) => {
      const c = held.get(n)
      if (!c) return
      if (c > 1) return held.set(n, c - 1)
      held.delete(n)
      h.current.noteOff(n)
      show()
    }
    const releaseAll = () => {
      for (const n of held.keys()) h.current.noteOff(n)
      held.clear()
      show()
    }
    const resetControllers = () => {
      if (sustainDown) h.current.sustain(false)
      if (bent) h.current.pitchBend(0)
      if (modded) h.current.modWheel(0)
      sustainDown = bent = modded = false
    }

    const onMessage = (e: MIDIMessageEvent) => {
      const d = e.data
      if (!d || d.length < 2 || d[0] >= 0xf0) return // system messages: clock, sensing, sysex
      const type = d[0] & 0xf0
      if (channel && (d[0] & 0x0f) + 1 !== channel) return
      const d1 = d[1]
      const d2 = d[2] ?? 0
      switch (type) {
        case 0x90:
          if (d2 === 0) return noteOff(d1) // note on with velocity 0 is a note off
          held.set(d1, (held.get(d1) ?? 0) + 1)
          h.current.noteOn(d1, d2 / 127)
          return show()
        case 0x80:
          return noteOff(d1)
        case 0xe0: {
          const v = ((d2 << 7) | d1) - 8192
          bent = v !== 0
          return h.current.pitchBend((v / 8192) * bendRange * 100)
        }
        case 0xb0:
          if (h.current.controlChange?.(d1, d2 / 127)) return
          switch (d1) {
            case 1:
              modded = d2 > 0
              return h.current.modWheel(d2 / 127)
            case 64:
              if ((d2 >= 64) === sustainDown) return
              sustainDown = d2 >= 64
              return h.current.sustain(sustainDown)
            case 120: // all sound off
            case 123: // all notes off
              held.clear()
              show()
              return h.current.allNotesOff()
            case 121: // reset all controllers
              return resetControllers()
          }
      }
    }

    const ports = [...access.inputs.values()].filter((i) => input === 'all' || i.id === input)
    for (const p of ports) p.onmidimessage = onMessage

    // A device unplugged mid-note would leave its notes hanging.
    const onState = (e: Event) => {
      const port = (e as MIDIConnectionEvent).port
      if (port?.type === 'input' && port.state === 'disconnected' && ports.some((p) => p.id === port.id)) {
        releaseAll()
        resetControllers()
      }
    }
    access.addEventListener('statechange', onState)

    return () => {
      access.removeEventListener('statechange', onState)
      for (const p of ports) if (p.onmidimessage === onMessage) p.onmidimessage = null
      releaseAll()
      resetControllers()
    }
    // deviceKey: listen to inputs plugged in after the start too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [access, settings, deviceKey])

  return { settings, setSettings, status, devices, notes }
}
