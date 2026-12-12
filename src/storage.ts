import { normalizePatch, type Patch } from './synth/patch'

const USER_KEY = 'synthlab.userPatches'
const CURRENT_KEY = 'synthlab.current'

function read(key: string): unknown {
  try {
    const s = localStorage.getItem(key)
    return s ? JSON.parse(s) : undefined
  } catch {
    return undefined
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage full or unavailable (private mode): nothing to do
  }
}

export function loadUserPatches(): Patch[] {
  const list = read(USER_KEY)
  return Array.isArray(list) ? list.map(normalizePatch) : []
}

export function saveUserPatches(patches: Patch[]) {
  write(USER_KEY, patches)
}

export interface CurrentState {
  patch: Patch
  /** The preset or saved patch it started from, to show "edited" and to save over. */
  source: { kind: 'factory' | 'user'; name: string } | null
}

export function loadCurrent(): CurrentState | null {
  const s = read(CURRENT_KEY) as { patch?: unknown; source?: CurrentState['source'] } | undefined
  if (!s?.patch) return null
  const src = s.source
  const source =
    src && (src.kind === 'factory' || src.kind === 'user') && typeof src.name === 'string' ? src : null
  return { patch: normalizePatch(s.patch), source }
}

export function saveCurrent(state: CurrentState) {
  write(CURRENT_KEY, state)
}

// Share links carry the patch in the URL hash: #p=<base64url JSON>

function toBase64Url(s: string) {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(s: string) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

export function shareUrl(patch: Patch): string {
  const url = new URL(window.location.href)
  url.hash = 'p=' + toBase64Url(JSON.stringify(patch))
  return url.toString()
}

export function patchFromHash(hash: string): Patch | null {
  const m = /^#?p=([A-Za-z0-9_-]+)$/.exec(hash)
  if (!m) return null
  try {
    return normalizePatch(JSON.parse(fromBase64Url(m[1])))
  } catch {
    return null
  }
}
