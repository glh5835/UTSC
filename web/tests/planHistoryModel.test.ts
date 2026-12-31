import { describe, expect, it } from 'vitest'
import { createPlannerState, type PlannerState } from '../src/features/planner/model'
import { comparePlans, parseVersion } from '../src/features/planner/planHistoryModel'

const plan: PlannerState = {
  ...createPlannerState(), startYear: 2026, completed: ['STA100H3'],
  terms: { '1-winter': ['MATB41H3', 'MATA22H3'] },
}

describe('historical plan preview', () => {
  it('distinguishes a hand-placed course from a template placement in the same term', () => {
    const manual = { ...plan, program: 'math-major' as const }
    const automatic = { ...manual, prefilled: ['MATA22H3'] }
    expect(comparePlans(manual, automatic).settingsChanged).toBe(true)
    expect(comparePlans(manual, { ...manual, prefilled: [] }).settingsChanged).toBe(false)
  })

  it('treats a double-degree credit target as a changed setting', () => {
    expect(comparePlans(plan, { ...plan, creditTarget: 25 }).settingsChanged).toBe(true)
  })

  it('compares old to target with explicit additions, removals, moves and completion changes', () => {
    const target: PlannerState = { ...plan, completed: ['MATA22H3'], terms: { '3-fall': ['MATB41H3', 'CSCA08H3'] } }
    expect(comparePlans(plan, target)).toEqual({
      added: ['CSCA08H3'], removed: ['MATA22H3'], moved: [{ code: 'MATB41H3', from: '1-winter', to: '3-fall' }],
      completedAdded: ['MATA22H3'], completedRemoved: ['STA100H3'], settingsChanged: false,
    })
  })

  it('accounts for a change of calendar year even if the relative term is unchanged', () => {
    const diff = comparePlans(plan, { ...plan, startYear: 2027 })
    expect(diff.moved).toHaveLength(2)
    expect(diff.settingsChanged).toBe(true)
  })

  it('supports missing historical timestamps, rejects unknown formats and keeps unlisted courses', () => {
    expect(parseVersion({ revision: 5, plan, savedAt: null })?.plan).toEqual(plan)
    expect(parseVersion({ revision: 5, plan, savedAt: 'bad' })).toBeNull()
    expect(parseVersion({ revision: 0, plan, savedAt: null })).toBeNull()
    expect(parseVersion({ revision: 5, plan: { ...plan, version: 4 }, savedAt: null })).toBeNull()
  })
})
