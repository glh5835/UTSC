import type { MarketJob, UtscBundle } from '../../data/types'
import { formalJobs, marketCalendarDay, type MarketFilter } from './criteria.ts'
import { parseFilter } from './filterParams.ts'
import { statsFor } from './stats.ts'

const DAY = 86_400_000
const iso = (date: Date) => date.toISOString().slice(0, 10)
const midnight = (date: string) => Date.parse(date + 'T00:00:00Z')
export function marketDay(bundle: UtscBundle, demo: boolean, now = new Date()) {
  return demo ? bundle.manifest.generated_at.slice(0, 10) : marketCalendarDay(now)
}

// Roll back six calendar months, clamping to the last valid day of the start month.
export function recentMarketRange(end: string) {
  const from = new Date(midnight(end))
  const day = from.getUTCDate()
  from.setUTCDate(1)
  from.setUTCMonth(from.getUTCMonth() - 6)
  const last = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)).getUTCDate()
  from.setUTCDate(Math.min(day, last))
  return { postedFrom: iso(from), postedTo: end, useFirstSeenForUnknown: true }
}

export function usesDefaultRange(params: URLSearchParams) {
  return !params.has('from') && !params.has('to') && params.get('dates') !== 'all'
}

export function viewFilter(params: URLSearchParams, end: string | null): MarketFilter {
  const filter = parseFilter(params)
  return end && usesDefaultRange(params) ? { ...filter, ...recentMarketRange(end) } : filter
}

export function explicitRange(params: URLSearchParams, filter: MarketFilter) {
  if (!filter.postedFrom && !filter.postedTo) params.set('dates', 'all')
  return params
}

export function skillPairs(jobs: MarketJob[]) {
  const counts = new Map<string, number>()
  const analyzable = jobs.filter(job => job.description_analyzable)
  for (const job of analyzable) {
    const ids = [...new Set([...job.technical_skill_ids, ...job.soft_skill_ids])].sort()
    ids.forEach((left, i) => {
      for (const right of ids.slice(i + 1)) {
        const pair = JSON.stringify([left, right])
        counts.set(pair, (counts.get(pair) ?? 0) + 1)
      }
    })
  }
  return [...counts.entries()].sort(([a, n], [b, m]) => m - n || a.localeCompare(b)).map(([pair, n]) =>
    ({ ids: JSON.parse(pair) as [string, string], n, d: analyzable.length }))
}

export function history(bundle: UtscBundle, filter: MarketFilter) {
  const dated = formalJobs(bundle, filter).filter(job => job.posted_date && job.posted_precision !== 'unknown')
  const groups = new Map<string, MarketJob[]>()
  for (const job of dated) {
    const month = job.posted_date!.slice(0, 7)
    const rows = groups.get(month) ?? []
    rows.push(job)
    groups.set(month, rows)
  }
  const observed = [...groups.keys()].sort()
  const start = filter.postedFrom?.slice(0, 7) ?? observed[0]
  const end = filter.postedTo?.slice(0, 7) ?? observed.at(-1)
  let months = observed
  if (start && end && midnight(end + '-01') - midnight(start + '-01') < 366 * 10 * DAY) {
    months = []
    const cursor = new Date(midnight(start + '-01'))
    const lastMonth = midnight(end + '-01')
    while (cursor.getTime() <= lastMonth) {
      months.push(iso(cursor).slice(0, 7))
      cursor.setUTCMonth(cursor.getUTCMonth() + 1)
    }
  }
  return { total: statsFor(dated, bundle.skills), months: months.map(month =>
    ({ month, stats: statsFor(groups.get(month) ?? [], bundle.skills) })) }
}
