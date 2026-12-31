import { parsePlannerState, planTerms, type PlannerState, type PlannerTermId } from './model'

export const HISTORY_LIMIT = 20

export interface PlanVersion {
  revision: number
  savedAt: string | null
  plan: PlannerState
}

export function parseVersion(value: unknown): PlanVersion | null {
  if (!value || typeof value !== 'object' || !('revision' in value) || !('savedAt' in value) || !('plan' in value)) return null
  const { revision, savedAt } = value
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1) return null
  if (savedAt !== null && (typeof savedAt !== 'string' || !Number.isFinite(Date.parse(savedAt)))) return null
  const plan = parsePlannerState(value.plan)
  return plan ? { plan, revision, savedAt } : null
}

function placements(plan: PlannerState) {
  const result = new Map<string, PlannerTermId>()
  for (const { id } of planTerms(plan)) {
    for (const code of plan.terms[id] ?? []) result.set(code, id)
  }
  return result
}

export function comparePlans(current: PlannerState, target: PlannerState) {
  const before = placements(current)
  const after = placements(target)
  const moved: { code: string; from: PlannerTermId; to: PlannerTermId }[] = []
  for (const [code, to] of after) {
    const from = before.get(code)
    if (from && (from !== to || current.startYear !== target.startYear)) moved.push({ code, from, to })
  }
  const oldCompleted = new Set(current.completed)
  const newCompleted = new Set(target.completed)
  return {
    added: [...after.keys()].filter(code => !before.has(code)),
    removed: [...before.keys()].filter(code => !after.has(code)),
    moved,
    completedAdded: target.completed.filter(code => !oldCompleted.has(code)),
    completedRemoved: current.completed.filter(code => !newCompleted.has(code)),
    settingsChanged: current.years !== target.years || current.startYear !== target.startYear ||
      current.program !== target.program || current.showSkills !== target.showSkills ||
      current.creditTarget !== target.creditTarget ||
      [...(current.prefilled ?? [])].sort().join() !== [...(target.prefilled ?? [])].sort().join(),
  }
}
