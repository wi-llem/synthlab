# AGENTS.md

SynthLab is a mobile-first FM synthesizer (two operators plus an optional third) that runs in the browser. It's built with React 19, TypeScript and Vite, and uses Tone.js for the effects. You design a sound (a patch), play it from the on-screen keyboard, the computer keyboard or a MIDI keyboard, and save it locally or share it as a link. The app has no backend: it's a static site that deploys to GitHub Pages.

## Commands

```sh
npm install
npm run dev      # dev server on http://localhost:5173
npm run build    # type-check (tsc -b) and production build into dist/
npm run lint     # oxlint
```

There's no test suite. To check a change, run `npm run build` and `npm run lint`, then try it in a browser. Audio only starts after a tap or key press.

## File navigation

```
src/
├── main.tsx              Entry point: sets up the audio context, then renders <App>
├── App.tsx               App shell: patch state, engine lifecycle, tabs, wiring of keyboard/MIDI/presets
├── audioSettings.ts      Audio buffer size (latency hint) setting
├── midi.ts               useMidi hook: Web MIDI access, devices, channel filter, message parsing
├── midiLearn.ts          MIDI learn: CC → knob assignments; knobs register as "<Card title>/<label>"
├── patchHistory.ts       usePatchHistory hook: the current patch with undo/redo; groups a drag into one step
├── storage.ts            localStorage (user patches, current patch) and share links (#p=… in the URL)
├── sequencer.ts          Step sequence model (4/4, 1/16 grid), its storage, and the lookahead player
├── synth/
│   ├── patch.ts          Patch type, DEFAULT_PATCH, normalizePatch (validates saved/shared patches)
│   ├── modTargets.ts     The knobs an LFO can be pointed at: patch path, name, range, live or per note
│   ├── scale.ts          Knob position ↔ value (lin/log/pow/steps), shared by Knob and the engine
│   ├── engine.ts         SynthEngine: voices from raw Web Audio nodes, LFOs, FX chain, sustain/bend/vibrato
│   ├── effects.ts        One unit of audio nodes per effect in the patch's effects list
│   ├── additive.ts       The additive carrier: an AudioWorklet per voice that sums up to 32 partials
│   ├── worklet.ts        Loads AudioWorklet processors, once per context
│   ├── lofi.ts           The Crusher (AudioWorklet) and Tape effects
│   ├── waveshape.ts      Custom waveforms as harmonics: drawing ↔ harmonics, standard shapes, validation
│   ├── presets.ts        Factory presets, grouped
│   └── offline.ts        Faster-than-real-time rendering with Tone.Offline
├── components/
│   ├── Sections.tsx      The editor panels: FM, Filter, Amp, LFO, FX (the Seq tab is Sequencer.tsx)
│   ├── controls.tsx      Shared controls: Card (with its info button), Segmented, Toggle, WavePicker, EnvelopeEditor
│   ├── explainers.ts     The text behind each card's info button: a summary and one entry per control
│   ├── Knob.tsx          Knob control (drag, wheel, arrow keys, double-tap to reset)
│   ├── collapsed.ts      Which cards are folded, remembered by card title
│   ├── lfoPick.ts        Context for picking the knob an LFO moves
│   ├── WaveEditor.tsx    Custom waveform editor: draw a cycle or drag harmonic bars
│   ├── Keyboard.tsx      Multitouch on-screen keyboard and computer-keyboard input
│   ├── PresetBar.tsx     Preset browser, save, share, and the Sheet modal used elsewhere
│   ├── Settings.tsx      Settings sheet: audio buffer and MIDI
│   ├── Sequencer.tsx     Seq tab: transport, BPM and the piano roll
│   ├── Scope.tsx         Output oscilloscope
│   └── format.ts         Value formatters for knob labels
├── App.css, index.css    Styles
pwa/
├── sw.js                 Service worker: page from the network first, other files from the cache; only in builds
└── plugin.ts             Vite plugin that emits sw.js with the list of built files and a version hash
public/                   Static assets: favicon, web app manifest, app icons (all precached for offline use)
.github/workflows/        GitHub Pages deploy on push to main
```

## Where to make common changes

- **A new sound parameter:** add it to `Patch` and the defaults in `synth/patch.ts` and make sure `normalizePatch` handles it. Apply it in `synth/engine.ts`, either per voice in `Voice` or globally in `applyGlobals`, then add a control in `components/Sections.tsx`.
- **A new knob on the FM, Filter or Amp panels:** add it to `synth/modTargets.ts` and spread `knobFor('…')` on the `Knob`, so an LFO can move it. Unless it's `perNote`, also connect its bus in `engine.ts` (`wireTarget` per voice, `settingBus` if global), and add it to `paramValue` if the audio parameter isn't in the knob's units.
- **A new preset:** `synth/presets.ts`.
- **A new MIDI message or controller:** the `onMessage` switch in `midi.ts`, plus a handler in `MidiHandlers`. `App.tsx` wires those handlers to the engine.
- **A new card, knob or option:** update its explainer in `components/explainers.ts` so the card's info sheet still describes every control.
- **A new knob:** put it inside a `Card`. Its MIDI learn ID is the card title plus the knob label, so that pair must be unique, and renaming either one drops any saved CC assignment for that knob.
- **A new setting:** `components/Settings.tsx`. Store it in `localStorage` with a `synthlab.*` key, the way `audioSettings.ts` and `midi.ts` do.

## Conventions

- Performance matters on phones. Keep effects that are switched off out of the signal path (see `wireEffects`), and don't rebuild audio nodes when a knob moves.
- Patches loaded from storage or a link are untrusted. Always pass them through `normalizePatch`.
- Comments explain *why*, not *what*.
