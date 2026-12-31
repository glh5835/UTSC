import { defaultPreferences, eventKey, readEventPreferences, type EventPreferences } from './eventPreferences'
import { parseEventFilter, type EventFilter } from './eventUpdates'

export type CloudEvents = EventPreferences & { initialized: boolean; seen: string[] }
export type EventChange = { filter: EventFilter } | { notify: boolean }
export type EventPatch = Partial<EventPreferences> & { seen?: string[]; initializeOnly?: boolean }
export type EventStore = (owner: string, patch: EventPatch) => Promise<CloudEvents>
type LocalChoice = EventPreferences & { seen: string[] }

export function parseCloudEvents(value: unknown): CloudEvents {
  if (!value || typeof value !== 'object' || !('filter' in value) || !('notify' in value) ||
    typeof value.notify !== 'boolean' || !('initialized' in value) || typeof value.initialized !== 'boolean' ||
    !('seen' in value) || !Array.isArray(value.seen) || value.seen.length > 2048 ||
    value.seen.some(item => typeof item !== 'string')) throw new Error('Invalid event settings')
  const filter = parseEventFilter(value.filter)
  if (!filter) throw new Error('Invalid event filter')
  return { filter, notify: value.notify, initialized: value.initialized, seen: value.seen }
}

// Only inspect the exact, authenticated account's former browser keys. Never scan
// other accounts, read credentials, or migrate guest choices implicitly.
export function readLegacyChoice(owner: string): LocalChoice | null {
  try {
    const key = eventKey(owner, 'announced')
    const raw = localStorage.getItem(key), extra = sessionStorage.getItem(key)
    if ([raw, extra, localStorage.getItem(eventKey(owner, 'filter')),
      localStorage.getItem(eventKey(owner, 'notify'))].every(x => x === null)) return null
    const prefs = readEventPreferences(owner)
    if (!prefs) return null
    const seen = [raw, extra].flatMap(value => {
      const list: unknown = JSON.parse(value ?? '[]')
      return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' &&
        /^.+:.+$/u.test(x) && !/[\x00-\x1f\x7f]/u.test(x) && new TextEncoder().encode(x).length <= 512) : []
    })
    return { ...prefs, seen: [...new Set(seen)].slice(-512) }
  } catch { return null }
}

function clearLegacyChoice(owner: string) {
  try {
    for (const field of ['filter', 'notify', 'announced'] as const) localStorage.removeItem(eventKey(owner, field))
    sessionStorage.removeItem(eventKey(owner, 'announced'))
  } catch { /* Already-synchronized server state remains authoritative. */ }
}

// Temporary choices are scoped to the exact account in this browser tab.
// They survive reload but are never uploaded before an explicit decision.
function readTemporary(owner: string): EventFilter | null {
  try { return parseEventFilter(JSON.parse(sessionStorage.getItem(eventKey(owner, 'temporary')) ?? 'null')) }
  catch { return null }
}
function writeTemporary(owner: string, filter: EventFilter | null) {
  try {
    if (filter) sessionStorage.setItem(eventKey(owner, 'temporary'), JSON.stringify(filter))
    else sessionStorage.removeItem(eventKey(owner, 'temporary'))
  } catch { /* Memory remains usable if tab storage is unavailable. */ }
}
export function scopeTemporaryEventFilter(owner: string | null) {
  try {
    const scopeKey = 'utsc-web.events.temporaryOwner'
    const previous = sessionStorage.getItem(scopeKey)
    if (previous && previous !== owner) writeTemporary(previous, null)
    if (owner) sessionStorage.setItem(scopeKey, owner)
    else sessionStorage.removeItem(scopeKey)
  } catch { /* Keyed controllers still isolate identities. */ }
}
type View = {
  phase: 'loading' | 'ready' | 'unavailable'; remote: CloudEvents | null;
  draft: Partial<EventPreferences>; temporary: EventFilter | null;
  saving: boolean; failed: boolean; legacy: LocalChoice | null; importSuperseded: boolean
}

// One controller per mounted identity; no shared cache or offline replay queue.
// Writes from one device are serialized; the RPC patches individual fields and
// unions event revisions atomically. An identity change invalidates late responses.
export class AccountEventSession {
  private epoch = 0
  private active = false
  private seq = 0
  private writeCount = 0
  private tail: Promise<unknown> = Promise.resolve()
  private listeners = new Set<() => void>()
  private revisions = { filter: 0, notify: 0 }
  private view: View
  constructor(readonly owner: string | null, private store: EventStore = async () => { throw new Error('Account store not configured') }) {
    this.view = { phase: owner ? 'loading' : 'ready', remote: null, draft: {}, temporary: owner ? readTemporary(owner) : null,
      saving: false, failed: false, legacy: null, importSuperseded: false }
  }
  snapshot = () => this.view
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn) } }
  private set(patch: Partial<View>) { this.view = { ...this.view, ...patch }; this.listeners.forEach(fn => fn()) }
  start = () => { this.active = true; void this.refresh() }
  stop = () => { this.active = false; this.epoch++; this.seq++ }
  private live(epoch: number) { return this.active && this.epoch === epoch }
  refresh = async () => {
    if (!this.owner || !this.active || this.writeCount || this.view.failed) return
    const epoch = this.epoch, seq = ++this.seq
    try {
      const remote = await this.store(this.owner, {})
      if (this.live(epoch) && seq === this.seq) this.set({ phase: 'ready', remote,
        legacy: remote.initialized ? null : readLegacyChoice(this.owner) })
    } catch {
      if (this.live(epoch) && seq === this.seq) this.set({ phase: 'unavailable', remote: null, legacy: null })
    }
  }
  private write(patch: EventPatch, onSuccess?: (remote: CloudEvents) => void) {
    const owner = this.owner, epoch = this.epoch
    if (!owner || !this.active || !this.view.remote) return Promise.resolve(false)
    this.seq++ // retire an older in-flight read
    this.writeCount++
    this.set({ saving: true })
    const task = async () => {
      try {
        if (!this.live(epoch)) return false
        const remote = await this.store(owner, patch)
        if (!this.live(epoch)) return false
        this.set({ remote, phase: 'ready', legacy: remote.initialized ? null : this.view.legacy })
        onSuccess?.(remote)
        return true
      } catch { return false }
      finally {
        this.writeCount--
        if (this.live(epoch)) this.set({ saving: this.writeCount > 0 })
      }
    }
    const result = this.tail.then(task, task)
    this.tail = result
    return result
  }
  private temporary(filter: EventFilter | null) {
    if (this.owner) writeTemporary(this.owner, filter)
    this.set({ temporary: filter })
  }

  resolveTemporary = async (adopt: boolean) => {
    const filter = this.view.temporary
    if (!filter || !this.view.remote || this.view.legacy || this.view.saving) return false
    if (!adopt) { this.temporary(null); this.set({ importSuperseded: false }); return true }
    return this.write({ filter }, () => {
      if (this.view.temporary === filter) this.temporary(null)
      this.set({ importSuperseded: false })
    })
  }

  change = async (change: EventChange) => {
    if (!this.active) return
    if (!this.owner || !this.view.remote || this.view.legacy || this.view.temporary) {
      if ('filter' in change) this.temporary(change.filter)
      return
    }
    const field = 'filter' in change ? 'filter' : 'notify', rev = ++this.revisions[field], epoch = this.epoch
    this.set({ draft: { ...this.view.draft, ...change }, temporary: null })
    const ok = await this.write(change, () => {
      if (rev !== this.revisions[field]) return
      const draft = { ...this.view.draft }; delete draft[field]
      this.set({ draft, failed: Object.keys(draft).length === 0 ? false : this.view.failed })
    })
    if (!ok && this.live(epoch) && rev === this.revisions[field]) this.set({ failed: true })
  }
  retry = () => {
    if (this.view.failed) {
      const { filter, notify } = this.view.draft
      if (filter) void this.change({ filter })
      if (notify !== undefined) void this.change({ notify })
    } else void this.refresh()
  }
  initialize = async (useLegacy: boolean) => {
    const legacy = this.view.legacy
    if (!legacy || !this.owner || this.view.saving) return false
    const temporary = this.view.temporary
    const desired = useLegacy ? legacy : { ...defaultPreferences, filter: temporary ?? defaultPreferences.filter, seen: [] }
    return this.write({ ...desired, initializeOnly: true }, remote => {
      // A different device may have initialized this account after we offered
      // an import. Never claim that older choices were applied or erase the
      // old copy if the server retained different settings.
      const sameTags = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x))
      const applied = remote.notify === desired.notify && sameTags(remote.filter.types, desired.filter.types) &&
        sameTags(remote.filter.topics, desired.filter.topics) && desired.seen.every(key => remote.seen.includes(key))
      if (applied) clearLegacyChoice(this.owner!)
      if (applied && this.view.temporary === temporary) this.temporary(null)
      this.set({ importSuperseded: !applied })
    })
  }
  acknowledge = async (keys: string[]) => {
    if (!this.view.remote || this.view.legacy || this.view.temporary || this.view.failed) return false
    const seen = [...new Set(keys)]
    for (let i = 0; i < seen.length; i += 512) {
      if (!await this.write({ seen: seen.slice(i, i + 512) })) return false
    }
    return true
  }
}
