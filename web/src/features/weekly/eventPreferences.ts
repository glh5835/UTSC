import { EMPTY_EVENT_FILTER, parseEventFilter, type EventFilter, type EventUpdate } from './eventUpdates'

export type EventPreferences = { filter: EventFilter; notify: boolean }
export const defaultPreferences: EventPreferences = { filter: EMPTY_EVENT_FILTER, notify: true }

// Only this browser sees the tags and the revisions already announced. A subscription
// to the old email preview has no bearing on an in-app notice.
export const eventKey = (userId: string, field: keyof EventPreferences | 'announced' | 'temporary') =>
  'utsc-web.events.v1.' + userId + '.' + field

export function readEventPreferences(userId: string): EventPreferences | null {
  try {
    const saved = localStorage.getItem(eventKey(userId, 'filter'))
    const filter = saved === null ? EMPTY_EVENT_FILTER : parseEventFilter(JSON.parse(saved))
    const notify = localStorage.getItem(eventKey(userId, 'notify'))
    if (!filter || (notify !== null && notify !== 'true' && notify !== 'false')) return null
    return { filter, notify: notify !== 'false' }
  } catch { return null }
}

// Keep these independent so a filter change in another tab cannot undo a dismissal or a mute.
export function saveEventPreference(userId: string, change: { filter: EventFilter } | { notify: boolean }) {
  try {
    if ('filter' in change) {
      const filter = parseEventFilter(change.filter)
      if (!filter) return false
      localStorage.setItem(eventKey(userId, 'filter'), JSON.stringify(filter))
    } else {
      localStorage.setItem(eventKey(userId, 'notify'), String(change.notify))
    }
    return true
  } catch { return false }
}

function announced(userId: string): string[] | null {
  try {
    const key = eventKey(userId, 'announced')
    const raw = localStorage.getItem(key)
    const revisions: unknown = raw === null ? [] : JSON.parse(raw)
    if (!Array.isArray(revisions) || revisions.some(id => typeof id !== 'string')) return null
    // A full local store can still be readable. Remember dismissals in this tab
    // across refreshes until a later write succeeds.
    try {
      const extra: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]')
      if (Array.isArray(extra) && extra.every(id => typeof id === 'string')) return [...new Set([...revisions, ...extra])]
    } catch { /* Session storage is optional. */ }
    return revisions
  } catch { return null }
}

export function pendingEvents(userId: string, groups: EventUpdate[][]): EventUpdate[][] {
  const previous = announced(userId)
  if (!previous) return []
  const known = new Set(previous)
  return groups.map(group => group.filter(item => !known.has(item.revisionKey))).filter(group => group.length > 0)
}

export function acknowledgeEvents(userId: string, groups: EventUpdate[][]) {
  const previous = announced(userId)
  if (!previous) return false
  const reported = new Set(groups.flatMap(group => group.map(item => item.revisionKey)))
  // Retain recent revisions across tag changes without growing a permanent browsing history.
  const retained = previous.filter(key => !reported.has(key)).slice(-512)
  const key = eventKey(userId, 'announced')
  const value = JSON.stringify([...retained, ...reported])
  try {
    localStorage.setItem(key, value)
    try { sessionStorage.removeItem(key) } catch { /* Already persisted. */ }
    return true
  } catch {
    try { sessionStorage.setItem(key, value); return true } catch { return false }
  }
}

export function clearEventPreferences(userId: string) {
  try { sessionStorage.removeItem(eventKey(userId, 'announced')); sessionStorage.removeItem(eventKey(userId, 'temporary')) } catch { /* Optional tab fallback. */ }
  // Account deletion also clears any local preferences left by the retired preview.
  for (const key of [
    eventKey(userId, 'filter'), eventKey(userId, 'notify'), eventKey(userId, 'announced'),
    'utsc-web.weekly.' + userId + '.enabled', 'utsc-web.weekly.' + userId + '.language',
  ]) {
    try { localStorage.removeItem(key) } catch { /* Storage must never block account deletion. */ }
  }
}
