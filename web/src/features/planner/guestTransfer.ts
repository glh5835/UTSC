import type { GuestRead } from './guestPlanStorage'
import { completedCourseCodes, parsePlannerState, type PlannerState } from './model'

type Offer = { plan: PlannerState; raw: string | null }

export function plannedCodes(plan: PlannerState) {
  return Object.values(plan.terms).flat().filter((id): id is string => !!id)
}

export function removedCourses(account: PlannerState, next: PlannerState) {
  const retained = new Set(plannedCodes(next))
  return plannedCodes(account).filter(id => !retained.has(id))
}

function hasContent(plan: PlannerState) {
  return plan.completed.length > 0 || plannedCodes(plan).length > 0
}

/** A direct handover belongs only to the account that just signed in. */
export function guestOffer(userId: string, route: unknown, read: () => GuestRead): Offer | null {
  if (route && typeof route === 'object' && 'planOwner' in route) {
    if (route.planOwner !== userId || !('plannerDraft' in route)) return null
    const plan = parsePlannerState(route.plannerDraft)
    if (!plan || !hasContent(plan)) return null
    if ('guestRevision' in route && route.guestRevision != null) {
      const current = read()
      if (current.kind !== 'ok' || route.guestRevision !== (current.record?.revision ?? 0)) return null
      return { plan, raw: current.raw }
    }
    return { plan, raw: null }
  }
  const stored = read()
  if (stored.kind !== 'ok' || !stored.record?.autoSave || !stored.record.plan || !stored.raw || !hasContent(stored.record.plan)) return null
  return { plan: stored.record.plan, raw: stored.raw }
}

/** Retain account completions, without copying profile-only entries into the editable plan. */
export function mergeCompletions(guest: PlannerState, account: PlannerState, profile: readonly string[]) {
  const profileCodes = new Set(completedCourseCodes({ ...account, completed: [] }, profile))
  const completed = [...new Set([...account.completed, ...guest.completed])].filter(id => !profileCodes.has(id))
  const terms: PlannerState['terms'] = {}
  for (const [term, courses] of Object.entries(guest.terms)) {
    if (courses) terms[term as keyof PlannerState['terms']] = courses.filter(id => !profileCodes.has(id))
  }
  return parsePlannerState({ ...guest, completed, terms })
}

export function prepareGuestImport(guest: PlannerState, account: PlannerState, profile: readonly string[]) {
  const result = mergeCompletions(guest, account, profile)
  // An empty or completed-only guest schedule must never erase existing placements.
  if (!result || !hasContent(guest)) return null
  if (!plannedCodes(result).length && (plannedCodes(account).length || !result.completed.some(code => !account.completed.includes(code)))) return null
  return result
}
