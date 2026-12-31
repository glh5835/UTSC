import { isSearchedRole, type CanonicalRoleId } from './criteria'
import type { MarketOverview, RoleComparisonRow } from './stats'

export type SkillCategory = 'technical' | 'soft'

/** Roles compared before the student picks any: those with the most usable descriptions. */
export const DEFAULT_ROLE_COUNT = 3
/** Radar and rings hold this many roles. Four or more switch to the bubble table. */
export const SHAPE_LIMIT = 3
/** Radar axes, and the skills shown before "Show all": six keep the shape and its labels readable. */
export const VISIBLE_SKILLS = 6

export function defaultRoles(overview: Pick<MarketOverview, 'roleDistribution'>): CanonicalRoleId[] {
  const picked = overview.roleDistribution
    .filter(row => row.d > 0 && isSearchedRole(row.roleId))
    .sort((a, b) => b.d - a.d || b.count - a.count)
    .slice(0, DEFAULT_ROLE_COUNT)
    .map(row => row.roleId)
  return picked.length < 2 ? [] : picked
}

export interface SkillBars {
  skillId: string
  bars: { roleId: CanonicalRoleId; n: number; d: number; rate: number | null }[]
}

/**
 * Skills that at least one selected role mentions, by highest mention count
 * (ties by canonical id). The chart and the table share this order.
 */
export function skillBars(rows: readonly RoleComparisonRow[], category: SkillCategory): SkillBars[] {
  const byRole = rows.map(row => ({
    roleId: row.roleId,
    d: row.stats.d,
    stats: new Map(row.stats[category].map(stat => [stat.skillId, stat])),
  }))
  const ids = new Set(rows.flatMap(row => row.stats[category].filter(stat => stat.n > 0).map(stat => stat.skillId)))
  return [...ids]
    .map(skillId => ({
      skillId,
      bars: byRole.map(({ roleId, d, stats }) => ({
        roleId, d, n: stats.get(skillId)?.n ?? 0, rate: stats.get(skillId)?.rate ?? null,
      })),
    }))
    .sort((a, b) => Math.max(...b.bars.map(bar => bar.n)) - Math.max(...a.bars.map(bar => bar.n))
      || a.skillId.localeCompare(b.skillId))
}

/** Keeps each role's colour while other roles are added or removed. */
export function assignColors(
  previous: ReadonlyMap<CanonicalRoleId, number>,
  roles: readonly CanonicalRoleId[],
): Map<CanonicalRoleId, number> {
  if (roles.length > SHAPE_LIMIT) return new Map()
  const next = new Map<CanonicalRoleId, number>()
  for (const role of roles) {
    const slot = previous.get(role)
    if (slot) next.set(role, slot)
  }
  for (const role of roles) {
    if (next.has(role)) continue
    let slot = 1
    while ([...next.values()].includes(slot)) slot += 1
    next.set(role, slot)
  }
  return next
}
