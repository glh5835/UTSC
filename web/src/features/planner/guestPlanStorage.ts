import { parsePlannerState, type PlannerState } from './model'
import { HISTORY_LIMIT, parseVersion, type PlanVersion } from './planHistoryModel'
import { initialPlans, optionSet, parseBook, persistOptions, updateActive, type OptionBook, type PlanSet } from './planOptions'

export type GuestRecord = {
  version: 1
  revision: number
  savedAt: string | null
  autoSave: boolean
  plan: PlannerState | null
  history?: PlanVersion[]
  options?: OptionBook
}

export type GuestRead =
  | { kind: 'ok'; raw: string | null; record: GuestRecord | null }
  | { kind: 'invalid'; raw: string }
  | { kind: 'unavailable'; raw: null }

export type GuestChange = Pick<GuestRecord, 'autoSave' | 'plan' | 'savedAt'> & { set?: PlanSet }
type GuestResult = GuestRead | { kind: 'conflict' }

export const MAX_BACKUP_BYTES = 256 * 1024

export function guestKey(mode: string): string {
  return `utsc.planner.guest.v1.${mode}`
}

const MAX_RECORD_BYTES = MAX_BACKUP_BYTES * (HISTORY_LIMIT + 1)
function parseJson(raw: string, limit = MAX_BACKUP_BYTES): unknown {
  if (raw.length > limit || new TextEncoder().encode(raw).length > limit) return null
  try {
    return JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch {
    return null
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// A portable backup carries only the plan. Storage preferences and revisions
// belong to this browser and must never be imported from someone else's file.
export function encodeBackup(plan: PlannerState): string {
  const normalized = parsePlannerState(plan)
  if (!normalized) throw new TypeError('Invalid planner state')
  return JSON.stringify({ version: 1, plan: normalized })
}

export function decodeBackup(json: string): PlannerState | null {
  const value = parseJson(json)
  if (isObject(value) && Object.hasOwn(value, 'plan')) {
    return value.version === 1 ? parsePlannerState(value.plan) : null
  }
  return parsePlannerState(value)
}

function validTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value
}

function unpack(raw: string): GuestRecord | null {
  const value = parseJson(raw, MAX_RECORD_BYTES)
  if (!isObject(value) || value.version !== 1) return null
  const { revision, autoSave, savedAt } = value
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1 ||
      typeof autoSave !== 'boolean') return null
  if (value.plan === null && savedAt === null && value.options === undefined) return { version: 1, revision, autoSave, savedAt, plan: null }
  const plan = parsePlannerState(value.plan)
  if (!plan || !validTimestamp(savedAt)) return null
  // Existing v1 drafts have no history. A broken historical entry must never
  // make the current plan unreadable or become eligible for restoration.
  const options = parseBook(value.options)
  if (value.options !== undefined && !options) return null
  const history: PlanVersion[] = []
  if (Array.isArray(value.history)) {
    for (const entry of value.history.slice(0, HISTORY_LIMIT)) {
      const old = parseVersion(entry)
      if (old && old.revision < (history.at(-1)?.revision ?? options?.revision ?? revision)) history.push(old)
    }
  }
  return { version: 1, revision, autoSave, savedAt, plan, history, ...(options && { options }) }
}

export function readGuest(key: string): GuestRead {
  try {
    // Even obtaining localStorage can throw when the browser blocks storage.
    const raw = window.localStorage.getItem(key)
    if (raw === null) return { kind: 'ok', raw, record: null }
    const record = unpack(raw)
    return record ? { kind: 'ok', raw, record } : { kind: 'invalid', raw }
  } catch {
    return { kind: 'unavailable', raw: null }
  }
}

export async function commitGuest(key: string, expectedRaw: string | null, next: GuestChange): Promise<GuestResult> {
  function write(): GuestResult {
    const current = readGuest(key)
    if (current.kind === 'unavailable') return current
    if (current.raw !== expectedRaw) return { kind: 'conflict' }
    const previous = current.kind === 'ok' ? current.record : null
    const revision = (previous?.revision ?? 0) + 1
    if (!Number.isSafeInteger(revision)) return { kind: 'unavailable', raw: null }

    // When the user keeps a saved copy while switching off autosave, never
    // replace it with changes from a shared computer's in-memory session.
    const record: GuestRecord = { version: 1, revision, savedAt: null, autoSave: next.autoSave, plan: null }
    if (next.plan && next.autoSave) {
      const head = previous?.plan ? { ...previous, plan: previous.plan } : null
      const set = next.set ?? (head ? optionSet(head) : initialPlans(next.plan))
      const saved = persistOptions(head, updateActive(set, next.plan),
        validTimestamp(next.savedAt) ? next.savedAt : new Date().toISOString())
      if (!saved) return { kind: 'unavailable', raw: null }
      Object.assign(record, saved)
    } else if (next.plan && previous?.plan) {
      Object.assign(record, previous, { revision, autoSave: false })
    }

    // Keep a revision even when clearing so stale tabs cannot recreate a plan.
    // Every option and its history is committed in the same compare-and-swap.
    const raw = JSON.stringify(record)
    if (raw.length > MAX_RECORD_BYTES) return { kind: 'unavailable', raw: null }
    window.localStorage.setItem(key, raw)
    return { kind: 'ok', raw, record }
  }

  try {
    // Without Web Locks the synchronous compare/write is best effort only.
    const locks = globalThis.navigator?.locks
    return locks ? await locks.request(key, write) : write()
  } catch {
    return { kind: 'unavailable', raw: null }
  }
}
