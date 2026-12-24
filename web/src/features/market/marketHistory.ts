import type { MarketJob, UtscBundle } from '../../data/types'
import { EMPTY_FILTER, formalJobs, type MarketFilter } from './criteria.ts'
import { parseFilter } from './filterParams.ts'
import { SMALL_SAMPLE_THRESHOLD, statsFor } from './stats.ts'

const DAY = 86_400_000
const iso = (date: Date) => date.toISOString().slice(0, 10)
const midnight = (date: string) => Date.parse(date + 'T00:00:00Z')
export function marketDay(bundle: UtscBundle, demo: boolean, now = new Date()) {
  return demo ? bundle.manifest.generated_at.slice(0, 10) :
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

// Roll back three calendar months, clamping March/May month ends to the last valid day.
export function quarterEnding(end: string) {
  const from = new Date(midnight(end))
  const day = from.getUTCDate()
  from.setUTCDate(1)
  from.setUTCMonth(from.getUTCMonth() - 3)
  const last = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)).getUTCDate()
  from.setUTCDate(Math.min(day, last))
  return { postedFrom: iso(from), postedTo: end }
}

export function viewFilter(params: URLSearchParams, end: string | null): MarketFilter {
  const filter = parseFilter(params)
  return end && !params.has('from') && !params.has('to') && params.get('dates') !== 'all'
    ? { ...filter, ...quarterEnding(end) } : filter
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

// Fixed, non-overlapping UTC calendar blocks. Only issue a digest once its last day is over.
export function digestPeriod(asOf: string, previous = 0) {
  const day = Math.floor(midnight(asOf) / DAY)
  const next = Math.floor(day / 5) * 5 - previous * 5
  return { postedFrom: iso(new Date((next - 5) * DAY)), postedTo: iso(new Date((next - 1) * DAY)) }
}

export function digest(bundle: UtscBundle, asOf: string, previous = 0) {
  const period = digestPeriod(asOf, previous)
  const prior = digestPeriod(asOf, previous + 1)
  const summarize = (bounds: typeof period) => statsFor(formalJobs(bundle, { ...EMPTY_FILTER, ...bounds }), bundle.skills)
  const current = summarize(period), before = summarize(prior)
  const previousRates = new Map([...before.technical, ...before.soft].map(row => [row.skillId, row.rate]))
  const gains = [...current.technical, ...current.soft].map(row => ({
    id: row.skillId, points: 100 * ((row.rate ?? 0) - (previousRates.get(row.skillId) ?? 0)),
  })).filter(row => row.points > 0).sort((a, b) => b.points - a.points || a.id.localeCompare(b.id))
  return {
    period,
    count: current.f,
    analyzable: current.d,
    previousAnalyzable: before.d,
    comparable: current.d > 0 && before.d > 0,
    gains: gains.slice(0, 3),
  }
}

export function digestIssues(bundle: UtscBundle) {
  const asOf = bundle.manifest.generated_at.slice(0, 10)
  const first = bundle.manifest.posting_from
  const issues = []
  for (let index = 0; index < 19; index++) {
    const period = digestPeriod(asOf, index)
    if (index && (!first || period.postedTo < first)) break
    issues.push(digest(bundle, asOf, index))
  }
  return issues
}

export type MarketDigest = ReturnType<typeof digest>

/** Coverage and sample-size guidance for presenting the existing issue totals. */
export function digestPresentation(manifest: UtscBundle['manifest'], issue: MarketDigest) {
  const covers = (period: MarketDigest['period']) => manifest.run_status === 'complete' &&
    !!manifest.posting_from && manifest.posting_from <= period.postedFrom &&
    !!manifest.posting_to && manifest.posting_to >= period.postedTo
  const covered = covers(issue.period)
  const previousCovered = covers(digestPeriod(issue.period.postedFrom))
  const comparable = issue.comparable && covered && previousCovered
  const small = (size: number) => size > 0 && size < SMALL_SAMPLE_THRESHOLD
  return {
    covered,
    previousCovered,
    comparable,
    smallSample: small(issue.analyzable) || (comparable && small(issue.previousAnalyzable)),
  }
}
