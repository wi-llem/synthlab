import * as Tone from 'tone'
import type { Fx, FxOf, FxType } from './patch'
import { Crusher, Tape } from './lofi'

/**
 * The audio nodes of one effect in the chain. A unit lives as long as its
 * effect is in the patch, so moving a knob only updates parameters. Units
 * whose `shape` changes (a delay switched between mono and ping-pong) are
 * rebuilt, since that swaps the node itself.
 */
export interface FxUnit {
  readonly type: FxType
  readonly shape: string
  /** In series, input first. */
  readonly nodes: Tone.ToneAudioNode[]
  update(f: Fx): void
  ready(): Promise<void>
  dispose(): void
}

export const fxShape = (f: Fx) => (f.type === 'delay' ? (f.pingPong ? 'pingpong' : 'delay') : f.type)

export function createFxUnit(f: Fx): FxUnit {
  const unit = build(f)
  unit.update(f)
  return unit
}

function build(f: Fx): FxUnit {
  const base = { type: f.type, shape: fxShape(f), ready: () => Promise.resolve() }
  switch (f.type) {
    case 'drive': {
      const drive = new Tone.Distortion({ distortion: f.amount, oversample: '2x' })
      const trim = new Tone.Gain(1)
      return {
        ...base,
        nodes: [drive, trim],
        update(next) {
          const d = next as FxOf<'drive'>
          // This setter rebuilds the waveshaper curve: only when the value changes.
          if (drive.distortion !== d.amount) drive.distortion = d.amount
          drive.wet.rampTo(d.mix, 0.03)
          // Distortion adds a lot of level: trim it so switching drive on doesn't jump in loudness.
          trim.gain.rampTo(1 - 0.55 * d.amount * d.mix, 0.03)
        },
        dispose: () => void [drive, trim].forEach((n) => n.dispose()),
      }
    }
    case 'crusher': {
      const crusher = new Crusher(f.bits, f.rate)
      return {
        ...base,
        nodes: [crusher],
        update(next) {
          const c = next as FxOf<'crusher'>
          crusher.setParams(c.bits, c.rate)
          crusher.wet.rampTo(c.mix, 0.03)
        },
        ready: () => crusher.ready,
        dispose: () => void crusher.dispose(),
      }
    }
    case 'tape': {
      const tape = new Tape()
      return {
        ...base,
        nodes: [tape],
        update(next) {
          const t = next as FxOf<'tape'>
          tape.setParams(t.wow, t.flutter, t.tone, t.hiss)
        },
        dispose: () => void tape.dispose(),
      }
    }
    case 'chorus': {
      const chorus = new Tone.Chorus({ frequency: f.rate, delayTime: 3.5, depth: f.depth, spread: 180 }).start()
      return {
        ...base,
        nodes: [chorus],
        update(next) {
          const c = next as FxOf<'chorus'>
          chorus.frequency.rampTo(c.rate, 0.05)
          if (chorus.depth !== c.depth) chorus.depth = c.depth
          chorus.wet.rampTo(c.mix, 0.03)
        },
        dispose: () => void chorus.dispose(),
      }
    }
    case 'phaser': {
      const phaser = new Tone.Phaser({ frequency: f.rate, octaves: f.octaves, baseFrequency: 350, Q: 6 })
      return {
        ...base,
        nodes: [phaser],
        update(next) {
          const ph = next as FxOf<'phaser'>
          phaser.frequency.rampTo(ph.rate, 0.05)
          // Rebuilds the filters: only when the value changes.
          if (phaser.octaves !== ph.octaves) phaser.octaves = ph.octaves
          phaser.wet.rampTo(ph.mix, 0.03)
        },
        dispose: () => void phaser.dispose(),
      }
    }
    case 'delay': {
      const opts = { delayTime: f.time, feedback: f.feedback, maxDelay: 2 }
      const delay = f.pingPong ? new Tone.PingPongDelay(opts) : new Tone.FeedbackDelay(opts)
      return {
        ...base,
        nodes: [delay],
        update(next) {
          const d = next as FxOf<'delay'>
          delay.delayTime.rampTo(d.time, 0.08)
          delay.feedback.rampTo(d.feedback, 0.03)
          delay.wet.rampTo(d.mix, 0.03)
        },
        dispose: () => void delay.dispose(),
      }
    }
    case 'reverb': {
      const reverb = new Tone.Reverb({ decay: f.decay, preDelay: 0.02 })
      let decay = f.decay
      let timer: ReturnType<typeof setTimeout> | undefined
      return {
        ...base,
        nodes: [reverb],
        update(next) {
          const r = next as FxOf<'reverb'>
          reverb.wet.rampTo(r.mix, 0.03)
          if (r.decay !== decay) {
            // Regenerating the impulse response is expensive: wait until the knob rests.
            decay = r.decay
            clearTimeout(timer)
            timer = setTimeout(() => (reverb.decay = decay), 250)
          }
        },
        ready: () => reverb.ready,
        dispose() {
          clearTimeout(timer)
          reverb.dispose()
        },
      }
    }
  }
}
