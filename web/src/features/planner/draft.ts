import { parsePlannerState, type PlannerState } from './model'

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
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch { /* the draft still works in memory */ }
}
function remove(key: string) {
  try { sessionStorage.removeItem(key) } catch { /* nothing was stored */ }
}

export const readGuestDraft = () => parsePlannerState(read(GUEST)?.plan)
export const storeGuestDraft = (plan: PlannerState) => write(GUEST, { plan })
export const clearGuestDraft = () => remove(GUEST)

/** A draft made from another saved version must not replace the newer plan. */
export function readAccountDraft(userId: string, revision: number): PlannerState | null {
  const stored = read(ACCOUNT + userId)
  return stored?.revision === revision ? parsePlannerState(stored.plan) : null
}
export const storeAccountDraft = (userId: string, revision: number, plan: PlannerState) =>
  write(ACCOUNT + userId, { revision, plan })
export const clearAccountDraft = (userId: string) => remove(ACCOUNT + userId)

export function clearAccountDrafts() {
  try {
    Object.keys(sessionStorage).filter(key => key.startsWith(ACCOUNT)).forEach(remove)
  } catch { /* nothing was stored */ }
}
