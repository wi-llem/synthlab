/**
 * Which cards are folded, by title. It belongs to the player's screen, not to
 * a sound, so it's kept across patches in localStorage.
 */
const KEY = 'synthlab.collapsed'

function load(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((t) => typeof t === 'string') : []
  } catch {
    return []
  }
}

export const isCollapsed = (title: string) => load().includes(title)

export function saveCollapsed(title: string, collapsed: boolean) {
  const rest = load().filter((t) => t !== title)
  try {
    localStorage.setItem(KEY, JSON.stringify(collapsed ? [...rest, title] : rest))
  } catch {
    // no storage
  }
}
