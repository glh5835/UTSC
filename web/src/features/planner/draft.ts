import { parsePlannerState, type PlannerState } from './model'
import { PRIMARY } from './planSync'

/** Unsaved plans survive a refresh of the same tab. sessionStorage ends with the
 * tab, and account drafts are also dropped on sign-out. */
const GUEST = 'utsc-web.planner.guest'
const ACCOUNT = 'utsc-web.planner.account.'

function read(key: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    return typeof value === 'object' && value !== null ? value as Record<string, unknown> : null
  } catch { return null }
}
function write(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value))
    return true
  } catch { return false }
}
function remove(key: string) {
  try { sessionStorage.removeItem(key) } catch { /* nothing was stored */ }
}

export const readGuestDraft = () => parsePlannerState(read(GUEST)?.plan)
export const storeGuestDraft = (plan: PlannerState) => write(GUEST, { plan })
export const clearGuestDraft = () => remove(GUEST)

type DraftRevision = number | 'local'
const ownerPrefix = (userId: string) => `${ACCOUNT}${JSON.stringify(userId)}:`
const selectionKey = (userId: string) => ownerPrefix(userId) + 'selected'
const draftKey = (userId: string, planId: string, revision: DraftRevision) =>
  ownerPrefix(userId) + JSON.stringify([planId, revision === 'local' ? 'local' : 'cloud'])

export function readSelectedAccountPlan(userId: string): string | null {
  const id = read(selectionKey(userId))?.id
  return typeof id === 'string' ? id : null
}

export const storeSelectedAccountPlan = (userId: string, id: string) => write(selectionKey(userId), { id })

/** A draft made from another saved version must not replace the newer plan. */
export function readAccountDraft(userId: string, planId: string, revision: DraftRevision): PlannerState | null {
  const stored = read(draftKey(userId, planId, revision)) ??
    (planId === PRIMARY && revision !== 'local' ? read(ACCOUNT + userId) : null)
  return stored?.revision === revision ? parsePlannerState(stored.plan) : null
}

export function storeAccountDraft(userId: string, planId: string, revision: DraftRevision, plan: PlannerState) {
  const stored = write(draftKey(userId, planId, revision), { revision, plan })
  if (stored && planId === PRIMARY && revision !== 'local') remove(ACCOUNT + userId)
}

export function clearAccountDraft(userId: string, planId: string, revision: DraftRevision) {
  const key = draftKey(userId, planId, revision)
  if (read(key)?.revision === revision) remove(key)
  const legacyKey = ACCOUNT + userId
  if (planId === PRIMARY && revision !== 'local' && read(legacyKey)?.revision === revision) remove(legacyKey)
}

/** The draft can change while an explicit save is on the wire. Rebase the
 * later edit onto the returned version. An empty slot can also indicate that
 * the account signed out before the response arrived. */
export function settleAccountSave(userId: string, planId: string, revision: number, nextRevision: number, saved: PlannerState) {
  const latest = readAccountDraft(userId, planId, revision)
  if (!latest) return
  if (JSON.stringify(latest) === JSON.stringify(parsePlannerState(saved))) {
    clearAccountDraft(userId, planId, revision)
    return null
  }
  storeAccountDraft(userId, planId, nextRevision, latest)
  return latest
}

export function clearAccountDrafts(userId?: string) {
  try {
    const prefix = userId === undefined ? ACCOUNT : ownerPrefix(userId)
    Object.keys(sessionStorage).filter(key => key.startsWith(prefix) ||
      (userId !== undefined && key === ACCOUNT + userId)).forEach(remove)
  } catch { /* nothing was stored */ }
}
