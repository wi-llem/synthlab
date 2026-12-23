import type { Algorithm, CarrierSource, FxType } from '../synth/patch'

/** The text behind a card's info button: what the card does, then one entry per control. */
export interface Explainer {
  summary: string
  controls: { name: string; text: string }[]
  tip?: string
}

const ENVELOPE_CONTROLS = (what: string): Explainer['controls'] => [
  { name: 'Attack', text: `How long ${what} takes to rise from nothing to its peak after a key is pressed.` },
  { name: 'Decay', text: `How long it then takes to fall from the peak to the sustain level.` },
  { name: 'Sustain', text: `The level it holds at for as long as the key stays down.` },
  { name: 'Release', text: `How long it takes to fade back to nothing after the key is let go.` },
]

const WAVEFORM = (role: string, extra = ''): Explainer['controls'][number] => ({
  name: 'Waveform',
  text: `The basic shape of ${role}. Sine is pure; triangle, square and saw add more and more harmonics. Custom lets you draw a cycle or set the harmonics yourself.${extra && ` ${extra}`}`,
})

const RATIO = (of: string): Explainer['controls'][number] => ({
  name: 'Ratio',
  text: `Its frequency as a multiple of ${of}. Whole numbers (1, 2, 3…) sound harmonic and musical; in-between values sound metallic or bell-like.`,
})

const FINE = { name: 'Fine', text: 'Detunes it slightly, in cents (hundredths of a semitone). Small amounts make the sound slowly beat or shimmer.' }

const CARRIER_COMMON = {
  source: { name: 'Source', text: 'What the carrier is made of. Oscillator plays one repeating waveform; Additive builds the sound from separate sine waves (partials), each with its own fade and pitch.' },
  octave: { name: 'Octave', text: 'Shifts the whole sound up or down by whole octaves.' },
  noise: { name: 'Noise', text: 'Mixes white noise in with the carrier, before the filter. Useful for breath, wind and percussive attacks.' },
}

const CARRIER_EXPLAINERS: Record<CarrierSource, Explainer> = {
  osc: {
    summary:
      'The carrier is the oscillator you actually hear. On its own it plays a plain waveform at the pitch of the note; the modulator (and optionally operator 3) bends its frequency to create the FM timbre.',
    controls: [
      CARRIER_COMMON.source,
      WAVEFORM('the carrier'),
      CARRIER_COMMON.octave,
      { name: 'Unison', text: 'Stacks up to 4 copies of the carrier for a thicker sound. Each extra copy costs a little more processing.' },
      { name: 'Spread', text: 'How far apart the unison copies are detuned, in cents. Only active when Unison is above 1.' },
      CARRIER_COMMON.noise,
    ],
    tip: 'With the modulator\u2019s Index at 0 you hear the carrier alone. Turn Index up slowly to hear FM take over.',
  },
  additive: {
    summary:
      'The carrier is the part you actually hear. Here it is a stack of up to 32 sine waves, called partials. The bars set how loud each one is when the note starts; the knobs then shape them all together.',
    controls: [
      CARRIER_COMMON.source,
      { name: 'Bars', text: 'Each bar is one sine wave: the first is the note itself, the second twice its frequency, and so on. You can also draw a cycle above them, and the bars follow.' },
      CARRIER_COMMON.octave,
      { name: 'Brightness', text: 'Tilts the bars: up favours the high partials, down the low ones. It only changes bars that are raised.' },
      { name: 'Odd/even', text: 'Down removes the even partials, for a hollow, clarinet-like sound. Up removes the odd ones, except the first, for a sound closer to an octave higher.' },
      { name: 'Damping', text: 'Makes each partial fade sooner than the one below it, like a plucked string: bright at first, then mellow. At 0 the balance stays the same for the whole note.' },
      { name: 'Stretch', text: 'Moves the partials away from exact multiples of the note. A little sounds like piano strings; a lot sounds like bells and metal bars.' },
      CARRIER_COMMON.noise,
    ],
    tip: 'Turn the modulator\u2019s Index to 0 to hear the partials alone. With Index up, the modulator bends all of them, as it does an oscillator.',
  },
}

export const carrierExplainer = (source: CarrierSource) => CARRIER_EXPLAINERS[source]

export const EXPLAINERS = {
  modulator: {
    summary:
      'The modulator is never heard directly. It wobbles the carrier\u2019s frequency very fast, which adds new frequencies (sidebands) around the note. Its ratio sets which overtones appear; its index sets how bright the result is.',
    controls: [
      { name: 'On/off', text: 'The switch at the top of the card. Switched off, there is no modulator FM and its envelope does nothing, but the settings are kept. Operator 3 in Stack works through the modulator, so it goes quiet too.' },
      WAVEFORM('the modulator', 'Richer shapes give a harsher, buzzier FM sound.'),
      RATIO('the note'),
      FINE,
      { name: 'Index', text: 'How strongly the modulator bends the carrier. 0 means no FM at all; higher values add more and higher overtones, so the sound gets brighter.' },
      { name: 'Env amt', text: 'How much the modulation envelope controls the index. At 0 the index stays fixed; at 100% it follows the envelope completely, so the timbre changes over the note.' },
    ],
    tip: 'Ratio 1 gives saw-like tones, 2 gives square-like hollow tones, and 3.5 or 1.41 give bells.',
  },
  modEnvelope: {
    summary:
      'Shapes the modulator\u2019s index over the length of each note, so the timbre can change as it plays: a bright attack that mellows, or a sound that slowly opens up. How much it acts depends on the modulator\u2019s Env amt.',
    controls: ENVELOPE_CONTROLS('the FM brightness'),
    tip: 'A short decay with low sustain gives the classic plucked FM electric piano and bass.',
  },
  op3Envelope: {
    summary: 'Shapes operator 3 over the length of each note. How much it acts depends on operator 3\u2019s Env amt.',
    controls: ENVELOPE_CONTROLS('operator 3'),
  },
  filter: {
    summary:
      'The filter removes part of the frequency range after the oscillators, to make the sound darker, thinner or more vocal. It works on the carrier, operator 3 (in Dual) and the noise together.',
    controls: [
      { name: 'On/off', text: 'The switch at the top of the card. Switched off, the sound goes past the filter untouched and its envelope does nothing, but the settings are kept.' },
      { name: 'Type', text: 'LP (low-pass) keeps the lows and cuts the highs; HP (high-pass) does the opposite; BP (band-pass) keeps only a band around the cutoff; Notch cuts just that band.' },
      { name: 'Slope', text: 'How steeply frequencies past the cutoff are cut: 12 dB per octave is gentle, 24 is steeper and more dramatic.' },
      { name: 'Cutoff', text: 'The frequency where the filter starts to act.' },
      { name: 'Reso', text: 'Resonance: boosts frequencies right at the cutoff. High values give a whistling, squelchy peak.' },
      { name: 'Env amt', text: 'How far the filter envelope moves the cutoff, in octaves. Positive values open the filter, negative values close it.' },
      { name: 'Key track', text: 'How much the cutoff follows the note you play. At 100% high notes get a proportionally higher cutoff, so the brightness stays even across the keyboard.' },
    ],
  },
  filterEnvelope: {
    summary:
      'Moves the filter\u2019s cutoff over the length of each note, for sweeps and plucks. How far it moves depends on the filter\u2019s Env amt; at 0 this envelope does nothing.',
    controls: ENVELOPE_CONTROLS('the cutoff'),
  },
  ampEnvelope: {
    summary:
      'Shapes the volume of each note from the moment you press a key until it has faded out. This is the main envelope: every note always passes through it.',
    controls: ENVELOPE_CONTROLS('the volume'),
    tip: 'Organs: fast attack, full sustain. Plucks: fast attack, no sustain. Pads: slow attack and release.',
  },
  voice: {
    summary: 'How notes are played together, how they respond to how hard you play, and the output levels.',
    controls: [
      { name: 'Mode', text: 'Poly plays chords. Mono plays one note at a time and restarts the envelopes for each one. Legato also plays one note, but slides between overlapping notes without restarting the envelopes.' },
      { name: 'Glide', text: 'How long the pitch takes to slide from one note to the next. Only in Mono and Legato.' },
      { name: 'Velocity', text: 'How much playing harder makes a note louder. At 0 every note is equally loud; at 100% soft notes are much quieter. On the on-screen keyboard, tapping lower on a key plays harder; a MIDI keyboard sends it from how hard you strike.' },
      { name: 'Level', text: 'The volume of the synth before the effects. Turning it up drives effects like Drive harder.' },
      { name: 'Master', text: 'The final output volume, after the effects.' },
    ],
  },
  lfo: {
    summary:
      'An LFO (low-frequency oscillator) is a slow, inaudible wave that moves another setting up and down by itself, for vibrato, tremolo, filter wobbles and other movement.',
    controls: [
      { name: 'On/off', text: 'The switch at the top of the card. Switched off, the LFO moves nothing but keeps its settings.' },
      { name: 'Destination', text: 'What the LFO moves. Pitch gives vibrato, Cutoff sweeps the filter, FM changes the modulation index (the timbre), Amp gives tremolo and Pan moves the sound left and right. Knob lets you tap any knob on the FM, Filter or Amp panels for the LFO to move.' },
      { name: 'Change', text: 'Shown when the destination is Knob: picks a different knob. Envelope times, glide, octave and others marked "Set once per note" take the LFO\u2019s value when each note starts, or for Release when it ends, so they don\u2019t move during a held note.' },
      { name: 'Waveform', text: 'The shape of the movement: sine and triangle sweep smoothly, square jumps between two values and saw ramps up then drops. Custom lets you draw your own.' },
      { name: 'Rate', text: 'How fast it moves, in cycles per second.' },
      { name: 'Depth', text: 'How far it moves the destination. At 0 it has no effect. With Knob, 100% is half the knob\u2019s travel each way, around where the knob is set.' },
    ],
    tip: 'For a natural vibrato, try Pitch at about 5 Hz with a small depth.',
  },
} satisfies Record<string, Explainer>

const OP3_ROLE: Record<Algorithm, { summary: string; amount: Explainer['controls'][number]; envAmt: string }> = {
  stack: {
    summary:
      'In Stack, operator 3 modulates the modulator, which then modulates the carrier. This makes the modulator\u2019s wave more complex, for harsher, denser and more evolving tones.',
    amount: { name: 'Index', text: 'How strongly operator 3 bends the modulator. Higher values make the overall sound more complex and gritty.' },
    envAmt: 'index',
  },
  parallel: {
    summary:
      'In Parallel, operator 3 and the modulator both modulate the carrier, side by side. Each adds its own set of overtones, so you can combine two different ratios in one sound.',
    amount: { name: 'Index', text: 'How strongly operator 3 bends the carrier. Higher values add more of its overtones.' },
    envAmt: 'index',
  },
  dual: {
    summary:
      'In Dual, operator 3 becomes a second carrier you hear alongside the first. The modulator modulates both, so they share the same brightness. Use it to layer a second pitch, like an octave or a fifth.',
    amount: { name: 'Level', text: 'How loud operator 3 is next to the main carrier.' },
    envAmt: 'volume',
  },
}

export function op3Explainer(algorithm: Algorithm): Explainer {
  const role = OP3_ROLE[algorithm]
  return {
    summary: `An optional third operator, switched on with the toggle. ${role.summary}`,
    controls: [
      { name: 'Algorithm', text: 'How operator 3 is connected: Stack (it modulates the modulator), Parallel (it modulates the carrier, next to the modulator) or Dual (it is a second carrier you hear).' },
      WAVEFORM('operator 3'),
      RATIO('the carrier'),
      FINE,
      role.amount,
      { name: 'Env amt', text: `How much operator 3\u2019s envelope controls its ${role.envAmt}. At 0 it stays fixed; at 100% it follows the envelope completely.` },
    ],
    tip: 'In Dual, try Ratio 2 to add an octave above the carrier, or 1.5 to add a fifth.',
  }
}

const MIX = { name: 'Mix', text: 'The balance between the original sound and the effect. At 0 you hear only the original.' }

export const FX_EXPLAINERS: Record<FxType, Explainer> = {
  drive: {
    summary: 'Saturates the sound, adding warmth at low amounts and grit and distortion at high amounts.',
    controls: [{ name: 'Amount', text: 'How hard the sound is driven. Higher values add more harmonics and distortion.' }, MIX],
  },
  crusher: {
    summary: 'Makes the sound lo-fi the digital way, like an old sampler or a game console: fewer bits add grit and fizz, a lower sample rate adds a metallic, aliased shimmer.',
    controls: [
      { name: 'Bits', text: 'How finely each sample is measured. 16-bit is clean; around 8-bit gets gritty; below 4-bit the sound breaks up into a harsh buzz, most noticeably as notes fade out.' },
      { name: 'Rate', text: 'How often the sound is sampled. Lower rates lose the highs and add harsh, inharmonic overtones (aliasing) that don\u2019t follow the pitch. 48 kHz leaves the sound untouched.' },
      MIX,
    ],
    tip: 'Put Crusher before Delay or Reverb to crush only the dry sound, or after them to crush the echoes and the room too.',
  },
  tape: {
    summary: 'Makes the sound lo-fi the analog way, like a worn cassette: the pitch wavers, the highs and the deepest lows roll off, and hiss sits underneath.',
    controls: [
      { name: 'Wow', text: 'A slow, drifting pitch wobble, like a stretched tape or a warped record.' },
      { name: 'Flutter', text: 'A fast, fine pitch shimmer, like a tape running unevenly past the head.' },
      { name: 'Tone', text: 'Where the highs roll off. Lower settings sound duller and more muffled. It also darkens the hiss.' },
      { name: 'Hiss', text: 'How loud the tape noise is. The hiss plays all the time while the effect is on, even between notes, just like a real tape.' },
    ],
    tip: 'Combine with Crusher for a sampled-from-cassette sound, and add a little Drive before it for tape saturation.',
  },
  chorus: {
    summary: 'Layers slightly delayed, slowly wavering copies of the sound to make it thicker and wider.',
    controls: [
      { name: 'Rate', text: 'How fast the copies waver.' },
      { name: 'Depth', text: 'How far they waver. More depth gives a stronger, more detuned effect.' },
      MIX,
    ],
  },
  phaser: {
    summary: 'Sweeps a series of notches up and down through the sound, for a swirling, jet-like movement.',
    controls: [
      { name: 'Rate', text: 'How fast the sweep moves.' },
      { name: 'Range', text: 'How wide the sweep is, in octaves.' },
      MIX,
    ],
  },
  delay: {
    summary: 'Repeats the sound as echoes.',
    controls: [
      { name: 'Type', text: 'Mono echoes from the centre; Ping-pong bounces the echoes between left and right.' },
      { name: 'Time', text: 'The time between echoes.' },
      { name: 'Feedback', text: 'How much of each echo is fed back to make the next one. Higher values give more, longer-lasting echoes.' },
      MIX,
    ],
  },
  reverb: {
    summary: 'Simulates the sound reflecting in a space, from a small room to a large hall.',
    controls: [{ name: 'Size', text: 'How long the reverb takes to die away. Longer times sound like bigger spaces.' }, MIX],
  },
}

export const FX_ORDER_TIP = 'Effects run from top to bottom: use the arrows to change the order, the toggle to bypass one, and \u00d7 to remove it.'
