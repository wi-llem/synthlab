import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/** Emits sw.js with the list of files the build produced, so the app can start offline. */
export function serviceWorker(): Plugin {
  let publicDir = ''
  return {
    name: 'synthlab-service-worker',
    apply: 'build',
    configResolved(config) {
      publicDir = config.publicDir
    },
    generateBundle: {
      // After Vite has added index.html to the bundle.
      order: 'post',
      handler(_options, bundle) {
        const source = readFileSync(new URL('./sw.js', import.meta.url), 'utf8')
        const files = new Map<string, string | Uint8Array>()
        for (const [name, item] of Object.entries(bundle)) {
          files.set(name, item.type === 'chunk' ? item.code : item.source)
        }
        // Files in public/ are copied as they are and never appear in the bundle.
        for (const entry of readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
          if (!entry.isFile()) continue
          const path = join(entry.parentPath, entry.name)
          files.set(path.slice(publicDir.length + 1).replaceAll('\\', '/'), readFileSync(path))
        }
        if (!files.has('index.html')) this.error('index.html is missing from the bundle: the app would not start offline')

        const names = [...files.keys()].sort()
        const hash = createHash('sha256').update(source)
        for (const name of names) hash.update(name).update(files.get(name)!)
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source:
            `const VERSION = ${JSON.stringify(hash.digest('hex').slice(0, 12))}\n` +
            `const FILES = ${JSON.stringify(names)}\n${source}`,
        })
      },
    },
  }
}
