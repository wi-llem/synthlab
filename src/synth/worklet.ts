// Tone's own addAudioWorkletModule only ever loads one module per context (it
// caches a single promise), so a second module would silently never load.
const loaded = new WeakMap<BaseAudioContext, Map<string, Promise<void>>>()
const urls = new Map<string, string>()

/** Registers a worklet processor in a context, once. The source is plain JS, loaded from a blob so it needs no build step. */
export function loadWorklet(ctx: BaseAudioContext, name: string, source: string): Promise<void> {
  let modules = loaded.get(ctx)
  if (!modules) loaded.set(ctx, (modules = new Map()))
  let p = modules.get(name)
  if (!p) {
    if (!ctx.audioWorklet) return Promise.reject(new Error('AudioWorklet needs a secure context (https or localhost)'))
    let url = urls.get(name)
    if (!url) urls.set(name, (url = URL.createObjectURL(new Blob([source], { type: 'application/javascript' }))))
    p = ctx.audioWorklet.addModule(url)
    modules.set(name, p)
  }
  return p
}
