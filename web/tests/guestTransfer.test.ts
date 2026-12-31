import { describe, expect, it } from 'vitest'
import { createPlannerState, type PlannerState } from '../src/features/planner/model'
import { guestOffer, prepareGuestImport, removedCourses } from '../src/features/planner/guestTransfer'

const guestPlan: PlannerState = {
  ...createPlannerState(), completed: ['STAB52H3'],
  terms: { '1-fall': ['CSCA08H3', 'MATA31H3'], '2-fall': ['CSCB20H3'] },
}
const local = (autoSave = true) => ({
  kind: 'ok' as const, raw: 'saved',
  record: { version: 1 as const, revision: 1, savedAt: '2026-12-25T00:00:00Z', autoSave, plan: guestPlan },
})

describe('guest handover into an account', () => {
  it('prefers the explicit owner-bound draft without silently substituting a browser plan', () => {
    const route = { planOwner: 'a', plannerDraft: guestPlan }
    expect(guestOffer('a', route, local)).toEqual({ plan: route.plannerDraft, raw: null })
    expect(guestOffer('b', route, local)).toBeNull()
    expect(guestOffer('a', { ...route, plannerDraft: {} }, local)).toBeNull()
  })

  it('does not hand over empty drafts or a copy changed or cleared during sign-in', () => {
    const route = { planOwner: 'a', plannerDraft: guestPlan, guestRevision: 1 }
    expect(guestOffer('a', route, local)?.raw).toBe('saved')
    expect(guestOffer('a', { ...route, guestRevision: 2 }, local)).toBeNull()
    expect(guestOffer('a', route, () => ({ kind: 'ok', raw: null, record: null }))).toBeNull()
    expect(guestOffer('a', { ...route, plannerDraft: createPlannerState() }, local)).toBeNull()
  })

  it('protects a saved schedule against blank, settings-only, and fully completed imports', () => {
    const account = { ...createPlannerState(), terms: { '1-fall': ['MATA22H3'] } }
    expect(prepareGuestImport({ ...createPlannerState(), showSkills: true }, account, [])).toBeNull()
    expect(prepareGuestImport(guestPlan, account, ['CSCA08', 'MATA31', 'CSCB20'])).toBeNull()
    expect(prepareGuestImport({ ...guestPlan, terms: {} }, account, [])).toBeNull()
    expect(account.terms['1-fall']).toEqual(['MATA22H3'])
  })

  it('reports removals across all terms without counting moves as deletions', () => {
    const next = { ...guestPlan, terms: { '1-summer': ['MATA31H3'] } }
    expect(removedCourses(guestPlan, next)).toEqual(['CSCA08H3', 'CSCB20H3'])
    expect(removedCourses(guestPlan, guestPlan)).toEqual([])
  })

  it('offers only active, readable local drafts when login did not originate from the planner', () => {
    expect(guestOffer('a', null, local)).toEqual({ plan: guestPlan, raw: 'saved' })
    expect(guestOffer('a', null, () => local(false))).toBeNull()
    expect(guestOffer('a', null, () => ({ kind: 'unavailable', raw: null }))).toBeNull()
    expect(guestOffer('a', null, () => ({ kind: 'invalid', raw: 'corrupted' }))).toBeNull()
  })

  it('keeps account and guest completions without re-planning them or copying profile-only courses', () => {
    const account = { ...createPlannerState(), completed: ['CSCA08H3'] }
    const draft = prepareGuestImport(guestPlan, account, ['mata31'])
    expect(draft?.completed).toEqual(['CSCA08H3', 'STAB52H3'])
    expect(draft?.terms).toEqual({ '2-fall': ['CSCB20H3'] })
    expect(guestPlan.terms['1-fall']).toEqual(['CSCA08H3', 'MATA31H3'])
    expect(account.completed).toEqual(['CSCA08H3'])
  })
})
