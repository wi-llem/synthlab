# SynthLab

A mobile-first FM synthesizer you design yourself, in the browser. Pick waveforms, set up a two-operator FM voice, shape it with a resonant filter, envelopes, five LFOs and an effects chain, then save it or share it as a link. No sequencing or recording: it's an instrument to play.

## Features

- **FM voice**: carrier (sine/triangle/square/saw, octave, up to 4 detuned unison voices, noise) modulated by a second oscillator with its own waveform, frequency ratio (×0.25 to ×16, plus fine tune), modulation index and modulation envelope.
- **Additive carrier**: instead of an oscillator, the carrier can be up to 32 separate sine waves, set with bars. Brightness, Odd/even, Damping (high partials fade sooner) and Stretch (from exact multiples to bell-like) shape them together, and the modulator can still FM the result.
- **Filter**: low-pass, high-pass, band-pass or notch, 12 or 24 dB/oct, resonance, key tracking and a bipolar envelope. The filter and the modulator each have an on/off switch, which takes their envelope with them.
- **Amp**: ADSR envelope, velocity sensitivity, and poly, mono or legato voice modes with glide.
- **5 LFOs**: each with its own on/off switch and four waveforms, routable to pitch (vibrato), filter cutoff, FM index, amplitude (tremolo), pan, or any knob on the FM, Filter and Amp panels: choose **Knob**, then tap the one to move. Settings that only matter when a note starts (envelopes, glide, octave…) take the LFO's value at that moment.
- **Effects**: drive, chorus, phaser, delay (mono or ping-pong) and reverb.
- **20 factory presets** in five groups: keys, bells & mallets, bass, leads, pads & FX.
- **Your patches**: save them in the browser (`localStorage`); **Share** copies a link that carries the whole patch in its URL hash.
- **Undo and redo**: ↶ and ↷, or Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac), step through changes to the sound, including switching presets. A whole knob drag is one step. The history isn't kept after a reload and doesn't cover the sequencer.
- **Playing**: a multitouch keyboard. Touch lower on a key for a louder note, slide across keys for a glissando, and use −/+ to change octave. On a computer, keys `A W S E D F T G Y H U J K O L P` play a chromatic run from C and `Z`/`X` change octave.
- **MIDI**: turn it on in the settings (⚙) to play from MIDI keyboards, with velocity, sustain pedal, pitch bend (±2, 7 or 12 semitones), mod wheel (vibrato) and all-notes-off. Pick one device or all, one channel or all; devices plugged in later are picked up at once. Needs a browser with Web MIDI: Chrome, Edge, Opera or Firefox, not Safari or iOS.
- **MIDI learn**: tap **Learn** (top bar, or in the settings), tap a knob, then move a knob or slider on your MIDI device: it now turns that knob. Assignments are kept across sounds and visits, and are listed (and removed) in the settings.
- **Installable**: it's a PWA, so it runs as an app in its own window, also offline. On Android, open the site in Chrome and choose ⋮ → **Add to Home screen** → **Install**.
- A scope of the output, a stop-all button, and a setting for the audio buffer size (⚙): phones default to a larger buffer, for fewer dropouts at a few milliseconds more latency.

Knobs respond to vertical (or horizontal) drags, the mouse wheel and the arrow keys. Hold Shift for fine steps. Double-tap a knob to reset it. Tap a card's title to fold or unfold it; folded cards stay folded on your next visit.

## Development

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # type-check and production build into dist/
npm run lint
```

The app is static: serve `dist/` from any web server. Pushes to `main` deploy it to GitHub Pages (`.github/workflows/pages.yml`; the repository's Pages source must be set to GitHub Actions). Audio needs a secure context (HTTPS or localhost) on most mobile browsers.

## How it works

| Path | Role |
|------|------|
| `src/synth/patch.ts` | The `Patch` type (everything a sound is), defaults, and `normalizePatch`, which makes any saved or shared patch valid. |
| `src/synth/modTargets.ts` | The knobs an LFO can move, with their ranges. |
| `src/synth/engine.ts` | The audio engine. |
| `src/synth/presets.ts` | Factory presets. |
| `src/synth/offline.ts` | Renders a patch faster than real time (`Tone.Offline`), for tests and previews. |
| `src/midi.ts` | MIDI input (Web MIDI API): access, device and channel choice, and turning messages into notes and controls. |
| `src/midiLearn.ts` | MIDI learn: which controller (CC) drives which knob, and the context knobs register with. |
| `src/patchHistory.ts` | The patch being edited, with undo and redo. |
| `src/storage.ts` | Saved patches, the current patch, share links. |
| `pwa/` | The service worker (offline start), and the Vite plugin that gives it the list of built files. |
| `src/components/` | Knob, controls, the section panels, keyboard, preset bar, scope. |

Each voice is built from plain Web Audio nodes, because an `AudioParam` sums its own value with everything connected to it, which gives "base value + envelope + LFO" directly:

```
modulator ─► mod envelope ─► index (Hz of deviation) ─► carrier.frequency (× unison)
carriers + noise ─► filter (1–2 biquads) ─► amp envelope ─► voice bus
```

An additive carrier replaces the carriers with one `AudioWorklet` per voice, with the same frequency and detune inputs. Until the worklet has loaded, or where it can't (it needs HTTPS or localhost), its harmonics play as a plain waveform, without the four controls.

The filter envelope and cutoff LFO drive the biquads' `detune` (in cents), so their sweeps are exponential. The LFOs are shared by all voices: each feeds a bus (pitch, cutoff or FM index) that every voice connects to its parameters, or modulates the global tremolo gain or panner directly. An LFO pointed at a knob goes through a `WaveShaper` holding that knob's scale, so it moves the way turning the knob would and stops at its ends. After the voices, [Tone.js](https://tonejs.github.io/) runs the effects (drive → chorus → phaser → delay → reverb), then a master gain and a limiter. Only effects that are on are in the signal path: one left in with its mix at 0 still costs its full processing, which on a phone is enough to make the audio crackle.

The audio graph is created on the first tap or key press, since browsers only start audio after a user gesture. On iOS the page asks for the `playback` audio session, so it plays even with the silent switch on (Safari 17+).
