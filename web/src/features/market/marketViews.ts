import { serializeFilter } from './filterParams'
import { explicitRange } from './marketHistory'
import { CANONICAL_ROLE_IDS, type CanonicalRoleId, type MarketFilter } from './criteria'

export const marketViews = ['official', 'compare', 'technical', 'soft'] as const
export type MarketView = typeof marketViews[number] | 'roles'

export function currentMarketView(params: URLSearchParams, filter: MarketFilter): MarketView {
  const view = params.get('view')
  // A legacy role link should show something specific to the selected role.
  if ((!view || view === 'pairs' || view === 'monthly') && filter.roles.length) return 'technical'
  // Only the bare market entry defaults to official data; legacy sample URLs retain their meaning.
  return marketViews.find(item => item === view) ?? (params.size === 0 ? 'official' : 'roles')
}

export function usesDefaultRange(params: URLSearchParams) {
  return !params.has('from') && !params.has('to') && params.get('dates') !== 'all'
}

export function marketParams(params: URLSearchParams, view: MarketView, filter?: MarketFilter, previous?: MarketFilter) {
  const next = new URLSearchParams(params)
  if (filter) {
    for (const key of ['role', 'area', 'level', 'from', 'to', 'dates']) next.delete(key)
    explicitRange(serializeFilter(filter), filter).forEach((value, key) => next.set(key, value))
  }
  // Changing a role alone must not turn the rolling date window into fixed dates.
  if (filter && previous && usesDefaultRange(params) &&
    previous.postedFrom === filter.postedFrom && previous.postedTo === filter.postedTo) {
    next.delete('from')
    next.delete('to')
  }
  next.set('view', view)
  return next
}

export function isComparisonView(view: MarketView) {
  return view === 'compare' || view === 'roles'
}

/** A missing selection uses the supplied default; an explicit empty selection stays empty. */
export function comparisonSelection(params: URLSearchParams, fallback: CanonicalRoleId[]) {
  const value = params.get('compare')
  const picked = value === null ? fallback : value.split(',')
  return CANONICAL_ROLE_IDS.filter(role => (picked as string[]).includes(role))
}

export function comparisonParams(params: URLSearchParams, view: MarketView, roles: CanonicalRoleId[],
  filter?: MarketFilter, previous?: MarketFilter) {
  // A role filter belongs to the skill tabs, not to comparison.
  const next = marketParams(params, view, filter && { ...filter, roles: [] }, previous)
  if (params.has('role')) next.set('role', params.get('role')!)
  next.set('compare', CANONICAL_ROLE_IDS.filter(id => roles.includes(id)).join(','))
  return next
}

export function legacyMarketDestination(search: string, view: 'compare' | 'roles') {
  const params = new URLSearchParams(search)
  params.set('view', view)
  return '/market?' + params.toString()
}
