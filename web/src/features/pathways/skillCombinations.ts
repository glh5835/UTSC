import type { MarketJob, UtscBundle } from '../../data/types'

import {
  CANONICAL_ROLE_IDS,
  EMPTY_FILTER,
  formalJobs,
  type CanonicalRoleId,
  type MarketFilter,
} from '../market/criteria'

// B-specific statistical thresholds.
export const MIN_ROLE_SAMPLE = 20
export const MIN_COMBINATION_COUNT = 5

export type SkillCategory = 'technical' | 'soft'
export type CombinationSize = 2 | 3

export interface SkillSample {
  f: number
  d: number
  jobs: MarketJob[]
}

export interface SkillCombination {
  ids: string[]
  n: number
  d: number
  rate: number
  individualRates: number[]
  lift: number | null
}

export interface NextSkill {
  id: string
  n: number
  d: number
  rate: number
  overallRate: number
  basis: 'joint' | 'popular'
}

export interface OverlapSegment {
  matchedSkills: number
  n: number | null
  rate: number | null
}

export interface CareerDiscoveryResult {
  roleId: CanonicalRoleId
  d: number
  status: 'ready' | 'insufficient' | 'suppressed'
  fullCount: number | null
  fullRate: number | null
  anyRate: number | null
  distribution: OverlapSegment[]
  skillCounts: { id: string; n: number; rate: number }[]
  sortRate: number
}

// Shared helpers

function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids)].sort()
}

function skillSet(
  job: MarketJob,
  category: SkillCategory,
  bundle: UtscBundle,
): Set<string> {
  const allowed = new Set(
    bundle.skills
      .filter((skill) => skill.category === category)
      .map((skill) => skill.skill_id),
  )

  return new Set(
    [
      ...job.technical_skill_ids,
      ...job.soft_skill_ids,
    ].filter((id) => allowed.has(id)),
  )
}

function containsAll(
  skills: Set<string>,
  selected: readonly string[],
): boolean {
  return selected.every((id) => skills.has(id))
}

function validSelection(
  bundle: UtscBundle,
  ids: readonly string[],
  category: SkillCategory,
): boolean {
  const allowed = new Set(
    bundle.skills
      .filter((skill) => skill.category === category)
      .map((skill) => skill.skill_id),
  )

  return ids.every((id) => allowed.has(id))
}

// Shared formal market sample

export function getSkillSample(
  bundle: UtscBundle,
  roleId: CanonicalRoleId,
  filter: MarketFilter = EMPTY_FILTER,
): SkillSample {
  const formal = formalJobs(bundle, {
    ...filter,
    roles: [roleId],
  })

  const jobs = formal.filter(
    (job) => job.description_analyzable,
  )

  return {
    f: formal.length,
    d: jobs.length,
    jobs,
  }
}

// Generate unordered skill combinations

function combinations(
  ids: string[],
  size: number,
): string[][] {
  const result: string[][] = []

  function visit(
    start: number,
    current: string[],
  ) {
    if (current.length === size) {
      result.push([...current])
      return
    }

    for (
      let i = start;
      i <= ids.length - (size - current.length);
      i++
    ) {
      current.push(ids[i]!)
      visit(i + 1, current)
      current.pop()
    }
  }

  visit(0, [])

  return result
}

// B1 — Skill Combinations

export function getSkillCombinations(
  bundle: UtscBundle,
  roleId: CanonicalRoleId,
  category: SkillCategory,
  size: CombinationSize = 2,
  requiredSkills: string[] = [],
  filter: MarketFilter = EMPTY_FILTER,
  limit = 5,
): SkillCombination[] {
  const sample = getSkillSample(
    bundle,
    roleId,
    filter,
  )

  if (sample.d < MIN_ROLE_SAMPLE) return []

  const required = uniqueIds(requiredSkills)

  if (!validSelection(bundle, required, category)) {
    return []
  }

  if (required.length > size) return []

  const counts = new Map<string, number>()
  const marginal = new Map<string, number>()

  for (const job of sample.jobs) {
    const ids = uniqueIds(
      [...skillSet(job, category, bundle)],
    )

    for (const id of ids) {
      marginal.set(
        id,
        (marginal.get(id) ?? 0) + 1,
      )
    }

    for (const group of combinations(ids, size)) {
      if (!required.every((id) => group.includes(id))) {
        continue
      }

      const key = JSON.stringify(group)

      counts.set(
        key,
        (counts.get(key) ?? 0) + 1,
      )
    }
  }

  return [...counts.entries()]
    .filter(([, n]) => n >= MIN_COMBINATION_COUNT)
    .map(([key, n]) => {
      const ids = JSON.parse(key) as string[]

      const individualRates = ids.map(
        (id) => (marginal.get(id) ?? 0) / sample.d,
      )

      const rate = n / sample.d

      const expectedRate = individualRates.reduce(
        (product, value) => product * value,
        1,
      )

      return {
        ids,
        n,
        d: sample.d,
        rate,
        individualRates,
        lift:
          expectedRate > 0
            ? rate / expectedRate
            : null,
      }
    })
    .sort(
      (a, b) =>
        b.n - a.n ||
        a.ids.join('|').localeCompare(b.ids.join('|')),
    )
    .slice(0, limit)
}

// B2 — What to Learn Next

export function getNextSkills(
  bundle: UtscBundle,
  roleId: CanonicalRoleId,
  category: SkillCategory,
  selectedSkills: string[],
  filter: MarketFilter = EMPTY_FILTER,
  limit = 5,
): NextSkill[] {
  const selected = uniqueIds(selectedSkills)

  if (selected.length === 0) return []

  if (!validSelection(bundle, selected, category)) {
    return []
  }

  const sample = getSkillSample(
    bundle,
    roleId,
    filter,
  )

  if (sample.d < MIN_ROLE_SAMPLE) return []

  const overall = new Map<string, number>()
  const conditional = new Map<string, number>()


  for (const job of sample.jobs) {
    const skills = skillSet(job, category, bundle)

    for (const id of skills) {
      overall.set(
        id,
        (overall.get(id) ?? 0) + 1,
      )
    }

    if (!containsAll(skills, selected)) continue


    for (const id of skills) {
      if (selected.includes(id)) continue

      conditional.set(
        id,
        (conditional.get(id) ?? 0) + 1,
      )
    }
  }

  const joint = [...conditional.entries()].filter(([, n]) => n >= MIN_COMBINATION_COUNT)
  const basis = joint.length ? 'joint' : 'popular'
  const candidates = joint.length ? joint : [...overall.entries()].filter(([id, n]) => !selected.includes(id) && n >= MIN_COMBINATION_COUNT)
  return candidates.map(([id, n]) => ({
    id, n, d: sample.d, rate: n / sample.d,
    overallRate: (overall.get(id) ?? 0) / sample.d, basis: basis as NextSkill['basis'],
  })).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id)).slice(0, limit)
}

// B3 — Skill overlap distribution

export function getOverlapDistribution(
  jobs: MarketJob[],
  selectedSkills: string[],
  category: SkillCategory,
  bundle: UtscBundle,
): OverlapSegment[] {
  const selected = uniqueIds(selectedSkills)

  if (
    selected.length === 0 ||
    jobs.length < MIN_ROLE_SAMPLE
  ) {
    return []
  }

  const counts = Array<number>(
    selected.length + 1,
  ).fill(0)

  for (const job of jobs) {
    const skills = skillSet(job, category, bundle)
    const matched = selected.filter(
      (id) => skills.has(id),
    ).length

    counts[matched] = (counts[matched] ?? 0) + 1
  }

  // Suppress the entire distribution if a non-zero
  // segment is below the disclosure threshold.
  // This prevents reconstruction from other segments.

  const suppressed = counts.some(
    (n) => n > 0 && n < MIN_COMBINATION_COUNT,
  )

  return counts.map((n, matchedSkills) => ({
    matchedSkills,
    n: suppressed ? null : n,
    rate: suppressed ? null : n / jobs.length,
  }))
}

// B3 — Discover Careers

export function discoverCareers(
  bundle: UtscBundle,
  category: SkillCategory,
  selectedSkills: string[],
  filter: MarketFilter = EMPTY_FILTER,
): CareerDiscoveryResult[] {
  const selected = uniqueIds(selectedSkills)

  if (selected.length === 0) return []

  if (!validSelection(bundle, selected, category)) {
    return []
  }

  const results: CareerDiscoveryResult[] =
    CANONICAL_ROLE_IDS.map((roleId) => {
      const sample = getSkillSample(
        bundle,
        roleId,
        filter,
      )

      if (sample.d < MIN_ROLE_SAMPLE) {
        return {
          roleId,
          d: sample.d,
          status: 'insufficient',
          fullCount: null,
          fullRate: null,
          anyRate: null,
          distribution: [],
          skillCounts: [], sortRate: -1,
        }
      }

      const distribution = getOverlapDistribution(
        sample.jobs,
        selected,
        category,
        bundle,
      )

      const full = distribution[selected.length]
      const zero = distribution[0]

      const skillCounts = selected.map(id => {
        const n = sample.jobs.filter(job => skillSet(job, category, bundle).has(id)).length
        return { id, n, rate: n / sample.d }
      })

      return {
        roleId,
        d: sample.d,
        status: 'ready',
        fullCount: full?.n ?? null,
        fullRate: full?.rate ?? null,
        anyRate:
          zero?.rate == null
            ? null
            : 1 - zero.rate,
        distribution,
        skillCounts, sortRate: skillCounts.reduce((sum, skill) => sum + skill.rate, 0) / selected.length,
      }
    })

  return results.sort(
    (a, b) =>
      b.sortRate - a.sortRate ||
      a.roleId.localeCompare(b.roleId),
  )
}