import { serializeFilter } from './filterParams'
import { explicitRange } from './marketHistory'
import type { MarketFilter } from './criteria'

export const marketViews = ['official', 'roles', 'technical', 'soft'] as const
export type MarketView = typeof marketViews[number]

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
  const next = filter ? explicitRange(serializeFilter(filter), filter) : new URLSearchParams(params)
  // Changing a role alone must not turn the rolling date window into fixed dates.
  if (filter && previous && usesDefaultRange(params) &&
    previous.postedFrom === filter.postedFrom && previous.postedTo === filter.postedTo) {
    next.delete('from')
    next.delete('to')
  }
  const dataset = params.get('dataset')
  if (dataset) next.set('dataset', dataset)
  next.set('view', view)
  return next
}
