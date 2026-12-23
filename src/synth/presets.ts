import { makePatch, type Patch } from './patch'
import { standardShape } from './waveshape'

export interface PresetGroup {
  name: string
  presets: Patch[]
}

export const PRESET_GROUPS: PresetGroup[] = [
  {
    name: 'Keys',
    presets: [
      makePatch({
        name: 'Tine Piano',
        mod: { ratio: 1, index: 3.2, envAmount: 1, env: { attack: 0, decay: 0.9, sustain: 0.08, release: 0.4 } },
        filter: { cutoff: 9000, keyTrack: 0.2 },
        amp: { velocity: 0.7, env: { attack: 0.002, decay: 2.8, sustain: 0, release: 0.45 } },
        lfo1: { wave: 'sine', rate: 4.2, depth: 0.18, dest: 'amp' },
        fx: [{ type: 'chorus', rate: 0.8, depth: 0.35, mix: 0.35 }, { type: 'reverb', decay: 2.2, mix: 0.18 }],
      }),
      makePatch({
        name: 'Drawbar Organ',
        mod: { ratio: 2, index: 1.1, envAmount: 0.15, env: { attack: 0, decay: 0.08, sustain: 0, release: 0.1 } },
        filter: { cutoff: 7000 },
        amp: { velocity: 0, level: 0.7, env: { attack: 0.004, decay: 0.1, sustain: 1, release: 0.07 } },
        lfo1: { wave: 'sine', rate: 6.3, depth: 0.12, dest: 'amp' },
        lfo2: { wave: 'sine', rate: 6.3, depth: 0.35, dest: 'pan' },
        fx: [{ type: 'chorus', rate: 5.8, depth: 0.25, mix: 0.4 }, { type: 'reverb', decay: 1.6, mix: 0.15 }],
      }),
      makePatch({
        name: 'Funky Clav',
        carrier: { wave: 'square' },
        mod: { ratio: 3, index: 1.4, envAmount: 1, env: { attack: 0, decay: 0.2, sustain: 0.1, release: 0.1 } },
        filter: { type: 'lowpass', cutoff: 700, resonance: 0.45, envAmount: 2.6, keyTrack: 0.6, env: { attack: 0, decay: 0.22, sustain: 0.2, release: 0.1 } },
        amp: { velocity: 0.8, level: 1, env: { attack: 0.002, decay: 0.45, sustain: 0.25, release: 0.08 } },
        fx: [{ type: 'phaser', rate: 0.35, octaves: 2.5, mix: 0.45 }, { type: 'reverb', decay: 1.2, mix: 0.12 }],
      }),
      makePatch({
        name: 'Vibraphone',
        mod: { ratio: 4, index: 1.3, envAmount: 1, env: { attack: 0, decay: 0.25, sustain: 0.05, release: 0.3 } },
        amp: { velocity: 0.6, env: { attack: 0.002, decay: 3.5, sustain: 0, release: 1.2 } },
        lfo1: { wave: 'sine', rate: 5.2, depth: 0.45, dest: 'amp' },
        fx: [{ type: 'reverb', decay: 3, mix: 0.28 }],
      }),
    ],
  },
  {
    name: 'Bells & Mallets',
    presets: [
      makePatch({
        name: 'Crystal Bell',
        mod: { ratio: 3.5, index: 5, envAmount: 1, env: { attack: 0, decay: 2.5, sustain: 0.1, release: 2.5 } },
        amp: { velocity: 0.5, env: { attack: 0.002, decay: 4.5, sustain: 0, release: 3 } },
        filter: { cutoff: 12000, keyTrack: 0 },
        fx: [{ type: 'delay', time: 0.42, feedback: 0.3, pingPong: true, mix: 0.18 }, { type: 'reverb', decay: 4.5, mix: 0.35 }],
      }),
      makePatch({
        name: 'Marimba',
        mod: { ratio: 4, index: 2.4, envAmount: 1, env: { attack: 0, decay: 0.07, sustain: 0, release: 0.1 } },
        amp: { velocity: 0.7, env: { attack: 0.001, decay: 0.6, sustain: 0, release: 0.4 } },
        fx: [{ type: 'reverb', decay: 1.8, mix: 0.2 }],
      }),
      makePatch({
        name: 'Kalimba',
        carrier: { octave: 1 },
        mod: { ratio: 7, index: 1.6, envAmount: 1, env: { attack: 0, decay: 0.05, sustain: 0, release: 0.05 } },
        amp: { velocity: 0.6, env: { attack: 0.001, decay: 1.1, sustain: 0, release: 0.6 } },
        fx: [{ type: 'delay', time: 0.28, feedback: 0.25, pingPong: true, mix: 0.15 }, { type: 'reverb', decay: 2, mix: 0.22 }],
      }),
      makePatch({
        name: 'Temple Gong',
        carrier: { octave: -1 },
        mod: { ratio: 1.41, index: 6, envAmount: 0.8, env: { attack: 1.2, decay: 4, sustain: 0.3, release: 5 } },
        filter: { cutoff: 6000, keyTrack: 0 },
        amp: { velocity: 0.4, env: { attack: 0.005, decay: 7, sustain: 0, release: 6 } },
        lfo2: { wave: 'sine', rate: 0.15, depth: 0.6, dest: 'pan' },
        fx: [{ type: 'reverb', decay: 4.5, mix: 0.5 }],
      }),
    ],
  },
  {
    name: 'Three operators',
    presets: [
      makePatch({
        name: 'DX Tine EP',
        // Parallel: a low-ratio modulator gives the body, a high-ratio one a short metallic tine on the attack.
        mod: { ratio: 1, index: 1.8, envAmount: 0.8, env: { attack: 0, decay: 1.4, sustain: 0.15, release: 0.4 } },
        op3: { on: true, algorithm: 'parallel', ratio: 14, index: 2.5, envAmount: 1, env: { attack: 0, decay: 0.06, sustain: 0, release: 0.05 } },
        filter: { cutoff: 10000, keyTrack: 0.2 },
        amp: { velocity: 0.8, env: { attack: 0.002, decay: 2.6, sustain: 0, release: 0.4 } },
        fx: [{ type: 'chorus', rate: 0.7, depth: 0.3, mix: 0.3 }, { type: 'reverb', decay: 2, mix: 0.18 }],
      }),
      makePatch({
        name: 'Stack Brass',
        // Stack: op3 roughens the modulator, and the slow mod envelope makes the tone brighten as it swells.
        mod: { ratio: 1, index: 2.2, envAmount: 0.9, env: { attack: 0.08, decay: 0.5, sustain: 0.6, release: 0.2 } },
        op3: { on: true, algorithm: 'stack', ratio: 1, index: 1.2, envAmount: 0.7, env: { attack: 0.12, decay: 0.6, sustain: 0.5, release: 0.2 } },
        filter: { cutoff: 6000, keyTrack: 0.4 },
        amp: { velocity: 0.6, env: { attack: 0.05, decay: 0.3, sustain: 0.8, release: 0.2 } },
        lfo1: { wave: 'sine', rate: 5.2, depth: 0.1, dest: 'pitch' },
        fx: [{ type: 'reverb', decay: 1.8, mix: 0.18 }],
      }),
      makePatch({
        name: 'Octave Organ',
        // Dual: op3 is a second carrier an octave up, both lightly modulated by the same modulator.
        mod: { ratio: 1, index: 0.7, envAmount: 0.3, env: { attack: 0, decay: 0.1, sustain: 0, release: 0.1 } },
        op3: { on: true, algorithm: 'dual', ratio: 2, fine: 3, level: 0.6, envAmount: 0 },
        filter: { cutoff: 7000 },
        amp: { velocity: 0, level: 0.65, env: { attack: 0.004, decay: 0.1, sustain: 1, release: 0.08 } },
        lfo2: { wave: 'sine', rate: 6, depth: 0.3, dest: 'pan' },
        fx: [{ type: 'chorus', rate: 5.5, depth: 0.25, mix: 0.35 }, { type: 'reverb', decay: 1.6, mix: 0.15 }],
      }),
    ],
  },
  {
    name: 'Bass',
    presets: [
      makePatch({
        name: 'FM Slap Bass',
        carrier: { octave: -1 },
        mod: { ratio: 1, index: 4.5, envAmount: 1, env: { attack: 0, decay: 0.22, sustain: 0.12, release: 0.1 } },
        filter: { cutoff: 3200, keyTrack: 0.4 },
        amp: { velocity: 0.6, env: { attack: 0.002, decay: 0.7, sustain: 0.55, release: 0.09 } },
        voice: { mode: 'legato', glide: 0.03 },
        fx: [],
      }),
      makePatch({
        name: 'Wobble',
        carrier: { wave: 'sawtooth', octave: -1, unison: 2, detune: 10 },
        mod: { wave: 'square', ratio: 0.5, index: 1.6, envAmount: 0 },
        filter: { cutoff: 380, slope: 24, resonance: 0.55, keyTrack: 0.2 },
        amp: { velocity: 0.2, env: { attack: 0.004, decay: 0.2, sustain: 1, release: 0.12 } },
        voice: { mode: 'legato', glide: 0.06 },
        lfo1: { wave: 'sine', rate: 3, depth: 0.62, dest: 'cutoff' },
        fx: [{ type: 'drive', amount: 0.45, mix: 0.8 }],
      }),
      makePatch({
        name: 'Acid Line',
        carrier: { wave: 'sawtooth', octave: -1 },
        mod: { index: 0, envAmount: 0 },
        filter: { cutoff: 260, slope: 24, resonance: 0.78, envAmount: 3.4, keyTrack: 0.3, env: { attack: 0.002, decay: 0.28, sustain: 0.05, release: 0.15 } },
        amp: { velocity: 0.4, env: { attack: 0.002, decay: 0.3, sustain: 0.8, release: 0.08 } },
        voice: { mode: 'mono', glide: 0.07 },
        fx: [{ type: 'drive', amount: 0.35, mix: 0.7 }, { type: 'delay', time: 0.375, feedback: 0.35, pingPong: false, mix: 0.18 }],
      }),
      makePatch({
        name: 'Deep Sub',
        carrier: { octave: -1 },
        mod: { ratio: 1, index: 0.5, envAmount: 0.6, env: { attack: 0, decay: 0.15, sustain: 0.2, release: 0.1 } },
        filter: { cutoff: 600, keyTrack: 0 },
        amp: { velocity: 0.2, level: 0.9, env: { attack: 0.004, decay: 0.3, sustain: 1, release: 0.15 } },
        voice: { mode: 'legato', glide: 0.05 },
        fx: [{ type: 'drive', amount: 0.15, mix: 0.5 }],
      }),
      makePatch({
        name: 'Boom Bap 808',
        // A clean decaying sub that sits under samples. No glide and no attack transient: a fast pitch slide or
        // FM burst at the start of a sub reads as a kick or tom. Drive adds harmonics so the bass still reads on
        // phone and laptop speakers.
        carrier: { octave: -1 },
        mod: { ratio: 1, index: 1, envAmount: 0.9, env: { attack: 0, decay: 0.35, sustain: 0.1, release: 0.2 } },
        filter: { cutoff: 900, keyTrack: 0.3, envAmount: 0.8, env: { attack: 0, decay: 0.18, sustain: 0, release: 0.2 } },
        amp: { velocity: 0.5, level: 0.9, env: { attack: 0.004, decay: 1.8, sustain: 0.25, release: 0.35 } },
        voice: { mode: 'mono', glide: 0 },
        fx: [{ type: 'drive', amount: 0.28, mix: 0.55 }],
      }),
    ],
  },
  {
    name: 'Leads',
    presets: [
      makePatch({
        name: 'Hollow Brass',
        carrier: { unison: 2, detune: 8 },
        mod: { ratio: 1, index: 3, envAmount: 0.7, env: { attack: 0.07, decay: 0.4, sustain: 0.7, release: 0.2 } },
        filter: { cutoff: 2600, envAmount: 1.2, keyTrack: 0.5, env: { attack: 0.08, decay: 0.4, sustain: 0.6, release: 0.2 } },
        amp: { velocity: 0.5, env: { attack: 0.05, decay: 0.3, sustain: 0.85, release: 0.25 } },
        lfo1: { wave: 'sine', rate: 5.5, depth: 0.09, dest: 'pitch' },
        fx: [{ type: 'chorus', rate: 0.6, depth: 0.3, mix: 0.25 }, { type: 'reverb', decay: 2.4, mix: 0.22 }],
      }),
      makePatch({
        name: 'Supersaw',
        carrier: { wave: 'sawtooth', unison: 4, detune: 32 },
        mod: { index: 0, envAmount: 0 },
        filter: { cutoff: 5200, resonance: 0.15, keyTrack: 0.3 },
        amp: { velocity: 0.3, env: { attack: 0.01, decay: 0.4, sustain: 0.9, release: 0.35 } },
        fx: [{ type: 'chorus', rate: 0.4, depth: 0.4, mix: 0.3 }, { type: 'delay', time: 0.33, feedback: 0.3, pingPong: true, mix: 0.2 }, { type: 'reverb', decay: 3, mix: 0.25 }],
      }),
      makePatch({
        name: 'Chip Lead',
        carrier: { wave: 'square' },
        mod: { index: 0, envAmount: 0 },
        filter: { cutoff: 16000, keyTrack: 0 },
        amp: { velocity: 0, level: 0.6, env: { attack: 0.002, decay: 0.1, sustain: 0.85, release: 0.05 } },
        voice: { mode: 'mono', glide: 0.02 },
        lfo1: { wave: 'triangle', rate: 6, depth: 0.12, dest: 'pitch' },
        fx: [{ type: 'delay', time: 0.2, feedback: 0.3, pingPong: true, mix: 0.2 }],
      }),
      makePatch({
        name: 'Breath Flute',
        mod: { ratio: 1, index: 0.6, envAmount: 0.5, env: { attack: 0.15, decay: 0.4, sustain: 0.6, release: 0.3 } },
        noise: 0.45,
        filter: { cutoff: 1800, keyTrack: 1, resonance: 0.2 },
        amp: { velocity: 0.4, env: { attack: 0.11, decay: 0.3, sustain: 0.9, release: 0.25 } },
        voice: { mode: 'legato', glide: 0.05 },
        lfo1: { wave: 'sine', rate: 5, depth: 0.08, dest: 'pitch' },
        fx: [{ type: 'reverb', decay: 2.8, mix: 0.3 }],
      }),
    ],
  },
  {
    name: 'Pads & FX',
    presets: [
      makePatch({
        name: 'Warm Analog Pad',
        carrier: { wave: 'sawtooth', unison: 4, detune: 22 },
        mod: { ratio: 1, index: 0.3, envAmount: 0 },
        filter: { cutoff: 900, resonance: 0.2, envAmount: 1.3, keyTrack: 0.3, env: { attack: 1.5, decay: 2, sustain: 0.6, release: 2 } },
        amp: { velocity: 0.2, env: { attack: 1.1, decay: 1, sustain: 0.9, release: 2.5 } },
        lfo2: { wave: 'sine', rate: 0.2, depth: 0.15, dest: 'cutoff' },
        fx: [{ type: 'chorus', rate: 0.5, depth: 0.6, mix: 0.45 }, { type: 'reverb', decay: 3.5, mix: 0.4 }],
      }),
      makePatch({
        name: 'Glass Pad',
        carrier: { unison: 2, detune: 9 },
        mod: { ratio: 2, index: 1.8, envAmount: 0.8, env: { attack: 2, decay: 2, sustain: 0.5, release: 3 } },
        filter: { cutoff: 7000 },
        amp: { velocity: 0.2, env: { attack: 1.4, decay: 1, sustain: 0.85, release: 3 } },
        lfo1: { wave: 'triangle', rate: 0.12, depth: 0.25, dest: 'index' },
        lfo2: { wave: 'sine', rate: 0.25, depth: 0.5, dest: 'pan' },
        fx: [{ type: 'delay', time: 0.5, feedback: 0.4, pingPong: true, mix: 0.2 }, { type: 'reverb', decay: 4, mix: 0.45 }],
      }),
      makePatch({
        name: 'Phase Strings',
        carrier: { wave: 'sawtooth', unison: 3, detune: 14 },
        mod: { index: 0, envAmount: 0 },
        filter: { cutoff: 3000, resonance: 0.1, keyTrack: 0.4 },
        amp: { velocity: 0.3, env: { attack: 0.5, decay: 0.6, sustain: 0.85, release: 1.2 } },
        lfo1: { wave: 'sine', rate: 4.8, depth: 0.05, dest: 'pitch' },
        fx: [{ type: 'chorus', rate: 0.7, depth: 0.5, mix: 0.3 }, { type: 'phaser', rate: 0.18, octaves: 3.5, mix: 0.5 }, { type: 'reverb', decay: 4, mix: 0.35 }],
      }),
      makePatch({
        name: 'Laser Swarm',
        carrier: { wave: 'triangle' },
        mod: { wave: 'sawtooth', ratio: 1.5, index: 7, envAmount: 0.4, env: { attack: 0.5, decay: 1.5, sustain: 0.6, release: 1 } },
        filter: { cutoff: 5000, resonance: 0.4 },
        amp: { velocity: 0.3, env: { attack: 0.05, decay: 0.5, sustain: 0.8, release: 1.2 } },
        lfo1: { wave: 'triangle', rate: 0.3, depth: 0.55, dest: 'index' },
        lfo2: { wave: 'square', rate: 7, depth: 0.25, dest: 'pitch' },
        fx: [{ type: 'delay', time: 0.27, feedback: 0.55, pingPong: true, mix: 0.3 }, { type: 'reverb', decay: 4, mix: 0.3 }],
      }),
    ],
  },
  {
    name: 'Lo-fi',
    presets: [
      makePatch({
        name: 'Lo-fi Keys',
        mod: { ratio: 1, index: 2.4, envAmount: 1, env: { attack: 0, decay: 0.8, sustain: 0.1, release: 0.4 } },
        filter: { cutoff: 7000, keyTrack: 0.2 },
        amp: { velocity: 0.6, env: { attack: 0.003, decay: 2.4, sustain: 0, release: 0.5 } },
        fx: [
          { type: 'crusher', bits: 10, rate: 16000, mix: 0.6 },
          { type: 'tape', wow: 0.45, flutter: 0.3, tone: 4200, hiss: 0.2 },
          { type: 'reverb', decay: 1.8, mix: 0.2 },
        ],
      }),
      makePatch({
        name: 'Cassette Pad',
        carrier: { wave: 'sawtooth', unison: 3, detune: 12 },
        mod: { ratio: 1, index: 0.4, envAmount: 0 },
        filter: { cutoff: 1800, resonance: 0.1, keyTrack: 0.3 },
        amp: { velocity: 0.2, env: { attack: 0.8, decay: 1, sustain: 0.85, release: 2 } },
        fx: [
          { type: 'chorus', rate: 0.4, depth: 0.4, mix: 0.3 },
          { type: 'reverb', decay: 3.5, mix: 0.35 },
          { type: 'tape', wow: 0.6, flutter: 0.35, tone: 3500, hiss: 0.3 },
        ],
      }),
      makePatch({
        name: '8-Bit Lead',
        carrier: { wave: 'square' },
        mod: { ratio: 2, index: 0.8, envAmount: 0.6, env: { attack: 0, decay: 0.15, sustain: 0.2, release: 0.05 } },
        filter: { cutoff: 16000, keyTrack: 0 },
        amp: { velocity: 0, level: 0.6, env: { attack: 0.002, decay: 0.1, sustain: 0.85, release: 0.05 } },
        voice: { mode: 'mono', glide: 0.02 },
        fx: [
          { type: 'crusher', bits: 4, rate: 6000, mix: 1 },
          { type: 'delay', time: 0.18, feedback: 0.3, pingPong: true, mix: 0.18 },
        ],
      }),
    ],
  },
  {
    name: 'Additive',
    presets: [
      makePatch({
        name: 'Struck Bar',
        carrier: { source: 'additive', shape: { sin: [1, 0.6, 0.45, 0.3, 0.2], cos: [] }, octave: 1, damping: 0.35, stretch: 1 },
        mod: { index: 0 },
        filter: { cutoff: 18000 },
        amp: { velocity: 0.6, env: { attack: 0.001, decay: 4, sustain: 0, release: 2 } },
        fx: [{ type: 'reverb', decay: 3, mix: 0.25 }],
      }),
      makePatch({
        name: 'Steel String',
        carrier: { source: 'additive', shape: standardShape('sawtooth'), brightness: 0.15, damping: 0.3, stretch: 0.12 },
        mod: { index: 0 },
        filter: { cutoff: 14000 },
        amp: { velocity: 0.6, env: { attack: 0.001, decay: 5, sustain: 0, release: 0.3 } },
        fx: [{ type: 'chorus', rate: 0.6, depth: 0.25, mix: 0.25 }, { type: 'reverb', decay: 2, mix: 0.18 }],
      }),
      makePatch({
        name: 'Shifting Reed',
        carrier: { source: 'additive', shape: standardShape('sawtooth'), brightness: -0.2, oddEven: -0.5 },
        mod: { index: 0 },
        filter: { cutoff: 9000 },
        amp: { velocity: 0.3, env: { attack: 0.12, decay: 0.5, sustain: 0.85, release: 0.6 } },
        lfo1: { wave: 'sine', rate: 0.25, depth: 0.5, dest: 'knob', target: 'carrier.oddEven' },
        fx: [{ type: 'reverb', decay: 3, mix: 0.3 }],
      }),
    ],
  },
]

export const FACTORY_PRESETS: Patch[] = PRESET_GROUPS.flatMap((g) => g.presets)
