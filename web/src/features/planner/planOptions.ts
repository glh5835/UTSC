import { createPlannerState, parsePlannerState, type PlannerState } from './model'
import { HISTORY_LIMIT, parseVersion, type PlanVersion } from './planHistoryModel'

export const MAX_PLANS = 6
export const MAX_NAME_LENGTH = 32

export interface NamedPlan {
  id: string
  name: string
  plan: PlannerState
}

export interface PlanSet {
  activeId: string
  plans: readonly NamedPlan[]
}

type SavedOption = NamedPlan & PlanVersion & { history: PlanVersion[] }
export interface OptionBook {
  activeId: string
  name: string
  index: number
  revision: number
  others: SavedOption[]
}

export function initialPlans(plan: PlannerState): PlanSet {
  return { activeId: 'original', plans: [{ id: 'original', name: '', plan }] }
}

export function activePlan(set: PlanSet) {
  return set.plans.find(p => p.id === set.activeId)!
}

const normalize = (s: string) => s.trim().normalize('NFKC').toLowerCase()

function validName(name: string) {
  return name.length > 0 && name.length <= MAX_NAME_LENGTH && !/[\u0000-\u001f\u007f]/.test(name)
}

export function updateActive(set: PlanSet, plan: PlannerState): PlanSet {
  return { activeId: set.activeId, plans: set.plans.map(p => p.id === set.activeId ? { ...p, plan } : p) }
}

export function createOption(set: PlanSet, label: string, copy: boolean): PlanSet | null {
  const name = label.trim()
  if (set.plans.length >= MAX_PLANS || !validName(name) || set.plans.some(p => normalize(p.name) === normalize(name))) return null
  const base = activePlan(set).plan
  const plan = copy ? parsePlannerState(base) : {
    ...createPlannerState(), startYear: base.startYear, years: base.years,
    completed: [...base.completed], showSkills: base.showSkills,
    ...(base.creditTarget && { creditTarget: base.creditTarget }),
  }
  if (!plan) return null
  const id = crypto.randomUUID()
  return { activeId: id, plans: [...set.plans, { id, name, plan }] }
}

export function renameOption(set: PlanSet, label: string): PlanSet | null {
  const name = label.trim()
  if (!validName(name) || set.plans.some(p => p.id !== set.activeId && normalize(p.name) === normalize(name))) return null
  if (activePlan(set).name === name) return null
  return { activeId: set.activeId, plans: set.plans.map(p => p.id === set.activeId ? { ...p, name } : p) }
}

export function deleteOption(set: PlanSet): PlanSet | null {
  if (set.plans.length <= 1) return null
  const index = set.plans.findIndex(p => p.id === set.activeId)
  const plans = set.plans.filter(p => p.id !== set.activeId)
  return { activeId: plans[Math.max(0, index - 1)].id, plans }
}

export function switchOption(set: PlanSet, id: string): PlanSet | null {
  return id !== set.activeId && set.plans.some(p => p.id === id) ? { activeId: id, plans: set.plans } : null
}

type Head = PlanVersion & { history?: PlanVersion[]; options?: OptionBook }

// Keep the active plan in the original v1 fields so guest handover, single-plan
// JSON backups and old drafts all work without copying the other scenarios.
export function savedOptions(head: Head): SavedOption[] {
  const { options, plan, savedAt, history = [] } = head
  const items = [...(options?.others ?? [])]
  items.splice(options?.index ?? 0, 0, {
    id: options?.activeId ?? 'original', name: options?.name ?? '',
    revision: options?.revision ?? head.revision, plan, savedAt, history,
  })
  return items
}

export function optionSet(head: Head): PlanSet {
  return {
    activeId: head.options?.activeId ?? 'original',
    plans: savedOptions(head).map(({ id, name, plan }) => ({ id, name, plan })),
  }
}

export function parseBook(value: unknown): OptionBook | null {
  if (!value || typeof value !== 'object') return null
  const book = value as Partial<OptionBook>
  const { activeId, name, index, revision, others } = book
  if (!Array.isArray(others) || others.length >= MAX_PLANS ||
      typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index > others.length ||
      typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 1) return null
  const ids = new Set<string>(), names = new Set<string>()
  function valid(id: unknown, label: unknown) {
    if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || ids.has(id) ||
        typeof label !== 'string' || (!validName(label) && !(id === 'original' && label === '')) ||
        label !== label.trim() || names.has(normalize(label))) return false
    ids.add(id)
    names.add(normalize(label))
    return true
  }
  if (typeof activeId !== 'string' || typeof name !== 'string' || !valid(activeId, name)) return null
  const parsed: SavedOption[] = []
  for (const item of others) {
    const version = parseVersion(item)
    if (!version || !valid(item.id, item.name) || !Array.isArray(item.history) || item.history.length > HISTORY_LIMIT) return null
    const history: PlanVersion[] = []
    for (const row of item.history) {
      const past = parseVersion(row)
      if (!past || past.revision >= (history.at(-1)?.revision ?? version.revision)) return null
      history.push(past)
    }
    parsed.push({ ...version, history, id: item.id, name: item.name })
  }
  return { activeId, name, index, revision, others: parsed }
}

// Build histories by stable id. Changing a name or switching the active plan
// only changes the collection revision, not the version of any plan.
export function persistOptions(previous: Head | null, set: PlanSet, timestamp: string) {
  const old = new Map(previous && savedOptions(previous).map(p => [p.id, p]))
  const updated: SavedOption[] = []
  for (const { id, name, plan: input } of set.plans) {
    const plan = parsePlannerState(input)
    if (!plan) return null
    const prior = old.get(id)
    if (prior && JSON.stringify(plan) === JSON.stringify(prior.plan)) {
      updated.push({ ...prior, name })
      continue
    }
    const history = prior ? [{ plan: prior.plan, revision: prior.revision, savedAt: prior.savedAt },
      ...prior.history].slice(0, HISTORY_LIMIT) : []
    updated.push({ id, name, plan, history, revision: (prior?.revision ?? 0) + 1, savedAt: timestamp })
  }
  const index = updated.findIndex(p => p.id === set.activeId)
  if (index < 0) return null
  const [active] = updated.splice(index, 1)
  const options = parseBook({ activeId: active.id, index, name: active.name, revision: active.revision, others: updated })
  return options && { plan: active.plan, history: active.history, savedAt: active.savedAt, options }
}
