/** In-document, exact-entry focus tokens for the Home market link only. */
type Entry = { pathname: string; search: string; hash: string; key: string }
type Activation = {
  button: number
  defaultPrevented: boolean
  metaKey: boolean
  ctrlKey: boolean
  shiftKey: boolean
  altKey: boolean
}

export function createMarketReturnFocus() {
  const entries = new Map<string, number>()
  let pending: string | null = null
  function identity(entry: Entry, index: unknown) {
    return typeof index === 'number' && Number.isInteger(index)
      ? JSON.stringify([index, entry.key, entry.pathname, entry.search, entry.hash])
      : null
  }
  return {
    remember(entry: Entry, index: unknown, event: Activation, target: string) {
      if (entry.pathname !== '/' || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
          (target && target !== '_self')) return
      const id = identity(entry, index)
      if (id !== null) pending = id
    },
    // Consume intent only on the actual ordinary push; another Home departure
    // must not inherit an earlier MarketEntry click from the same history entry.
    observe(previous: Entry, previousIndex: unknown, current: Entry, index: unknown, action: string) {
      if (previous.pathname !== '/' || current.pathname === previous.pathname) return
      const id = identity(previous, previousIndex)
      if (id !== null && action === 'PUSH') {
        if (current.pathname === '/market' && pending === id && typeof index === 'number') {
          entries.set(id, index)
          if (entries.size > 60) entries.delete(entries.keys().next().value!)
        } else {
          entries.delete(id)
        }
      }
      pending = null
    },
    matches(entry: Entry, index: unknown, previous: Entry, previousIndex: unknown, action: string) {
      if (action !== 'POP' || previous.pathname !== '/market' || entry.pathname !== '/') return false
      const id = identity(entry, index)
      return id !== null && entries.has(id) && entries.get(id) === previousIndex
    },
  }
}

export const marketReturnFocus = createMarketReturnFocus()
