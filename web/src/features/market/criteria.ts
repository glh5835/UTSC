import type { MarketJob, UtscBundle } from '../../data/types'

/**
 * Formal-scope inclusion and filter matching for the A2 market pages.
 *
 * Formal market statistics (frozen plan, 市场指标 + A2):
 * - role_classification_status must be "classified" AND role_id must be one
 *   of the canonical role ids. financial_analysis / risk_analysis are
 *   sub-labels of financial_risk_analyst (role_subtype), never extra
 *   categories.
 * - career_level_status must be "classified" AND career_level must be one of
 *   internship / new_grad / entry_level.
 * - needs_review, outside_scope, unknown and potential_senior NEVER enter
 *   formal role or level statistics. They are reported separately as
 *   exclusions.
 *
 * Filter semantics (frozen plan A2):
 * - within one dimension, multiple selections are OR;
 * - across dimensions, filters are AND;
 * - an empty dimension selection means "no restriction" (全部) — the UI must
 *   present it exactly that way;
 * - posted-date bounds are inclusive of both endpoints, matched on
 *   the contract's posted_date. The default rolling range can use the Toronto
 *   calendar day of first_seen_at for a posting whose publication date is unknown.
 *   Explicit date bounds only match known publication dates.
 */

export const LEGACY_ROLE_IDS = [
  'data_analyst',
  'business_analyst',
  'bi_analyst',
  'data_scientist',
  'data_engineer',
  'product_analyst',
  'operations_analyst',
  'financial_risk_analyst',
] as const

export const CANONICAL_ROLE_IDS = [
  ...LEGACY_ROLE_IDS,
  'software_developer',
  'web_developer',
  'actuarial_analyst',
  'statistical_analyst',
  'cybersecurity_analyst',
  'it_support',
] as const

export type CanonicalRoleId = (typeof CANONICAL_ROLE_IDS)[number]

/** No longer searched, because too few postings came back. Records and saved links that already use them stay valid. */
export const RETIRED_ROLE_IDS: readonly CanonicalRoleId[] = ['bi_analyst', 'product_analyst', 'operations_analyst']

export const isSearchedRole = (id: CanonicalRoleId) => !RETIRED_ROLE_IDS.includes(id)

/** The roles offered for a new choice, plus a retired one that is already chosen so it can be seen and changed. */
export function roleOptions(chosen: readonly CanonicalRoleId[] = []): CanonicalRoleId[] {
  return CANONICAL_ROLE_IDS.filter(id => isSearchedRole(id) || chosen.includes(id))
}

export const FORMAL_CAREER_LEVELS = ['internship', 'new_grad', 'entry_level'] as const
export type FormalCareerLevel = (typeof FORMAL_CAREER_LEVELS)[number]

export const MARKET_AREAS = ['toronto_gta', 'montreal_metro', 'other_canada', 'unknown'] as const
export type MarketArea = (typeof MARKET_AREAS)[number]

/** Date regex mirror of the contract date format (schema also enforces it). */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const marketDayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit',
})

export function marketCalendarDay(date: Date): string {
  const parts = marketDayFormatter.formatToParts(date)
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value).join('-')
}

export function isFormalScopeJob(job: MarketJob): boolean {
  return (
    job.role_classification_status === 'classified' &&
    job.role_id !== null &&
    (CANONICAL_ROLE_IDS as readonly string[]).includes(job.role_id) &&
    job.career_level_status === 'classified' &&
    (FORMAL_CAREER_LEVELS as readonly string[]).includes(job.career_level)
  )
}

export type ExclusionReason =
  | 'role_needs_review'
  | 'role_outside_scope'
  | 'level_needs_review'
  | 'level_not_formal'

export interface ScopeExclusions {
  roleNeedsReview: number
  roleOutsideScope: number
  levelNeedsReview: number
  levelNotFormal: number
}

/**
 * How many jobs the formal-scope rule excluded, by reason. A job can hit more
 * than one rule (e.g. role needs review AND level unknown); for the summary
 * line the primary role exclusion wins so counts never double-report a job.
 */
export function scopeExclusions(bundle: UtscBundle): ScopeExclusions {
  let roleNeedsReview = 0
  let roleOutsideScope = 0
  let levelNeedsReview = 0
  let levelNotFormal = 0
  for (const job of bundle.market_jobs) {
    if (isFormalScopeJob(job)) continue
    if (job.role_classification_status === 'needs_review') roleNeedsReview += 1
    else if (job.role_classification_status === 'outside_scope') roleOutsideScope += 1
    else if (job.career_level_status === 'needs_review') levelNeedsReview += 1
    else levelNotFormal += 1
  }
  return { roleNeedsReview, roleOutsideScope, levelNeedsReview, levelNotFormal }
}

export interface MarketFilter {
  /** Canonical role ids; empty = no restriction (全部). */
  roles: CanonicalRoleId[]
  /** Market areas; empty = no restriction (全部). */
  areas: MarketArea[]
  /** Formal career levels; empty = no restriction (全部). */
  levels: FormalCareerLevel[]
  /** Inclusive posted_date lower bound (YYYY-MM-DD) or null. */
  postedFrom: string | null
  /** Inclusive posted_date upper bound (YYYY-MM-DD) or null. */
  postedTo: string | null
  /** Only set for the default rolling date range. */
  useFirstSeenForUnknown?: boolean
}

export type MarketDateFilter = Pick<MarketFilter, 'postedFrom' | 'postedTo' | 'useFirstSeenForUnknown'>

export const EMPTY_FILTER: MarketFilter = {
  roles: [],
  areas: [],
  levels: [],
  postedFrom: null,
  postedTo: null,
}

export function isFilterEmpty(filter: MarketFilter): boolean {
  return (
    filter.roles.length === 0 &&
    filter.areas.length === 0 &&
    filter.levels.length === 0 &&
    filter.postedFrom === null &&
    filter.postedTo === null
  )
}

function isValidDateBound(value: string | null): boolean {
  return value === null || DATE_RE.test(value)
}

export function knownPostedDate(job: MarketJob): string | null {
  return job.posted_precision === 'unknown' ? null : job.posted_date
}

/** Match the date inside [from, to] inclusive. The collection-day fallback
 * affects eligibility only and leaves the publication date as supplied. */
export function matchesPostedDate(job: MarketJob, filter: MarketDateFilter): boolean {
  if (filter.postedFrom === null && filter.postedTo === null) return true
  let date = knownPostedDate(job)
  if (date === null && filter.useFirstSeenForUnknown) {
    const firstSeen = Date.parse(job.first_seen_at)
    if (Number.isFinite(firstSeen)) date = marketCalendarDay(new Date(firstSeen))
  }
  if (date === null || !DATE_RE.test(date)) return false
  if (filter.postedFrom !== null && !DATE_RE.test(filter.postedFrom)) return false
  if (filter.postedTo !== null && !DATE_RE.test(filter.postedTo)) return false
  // Contract dates are YYYY-MM-DD, so lexicographic order is chronological.
  if (filter.postedFrom !== null && date < filter.postedFrom) return false
  if (filter.postedTo !== null && date > filter.postedTo) return false
  return true
}

/** Throws on malformed filters: the callers build these from parsed URL state
 * and a malformed bound must fail loudly rather than silently match nothing. */
export function assertFilterBounds(filter: MarketFilter): void {
  if (!isValidDateBound(filter.postedFrom) || !isValidDateBound(filter.postedTo)) {
    throw new Error(`Invalid posted-date bound: ${String(filter.postedFrom)} … ${String(filter.postedTo)}`)
  }
  if (
    filter.postedFrom !== null &&
    filter.postedTo !== null &&
    filter.postedFrom > filter.postedTo
  ) {
    throw new Error('postedFrom is after postedTo')
  }
}

/** OR within a dimension, AND across dimensions. Callers must apply this only
 * to formal-scope jobs for formal statistics. */
export function matchesFilter(job: MarketJob, filter: MarketFilter): boolean {
  assertFilterBounds(filter)
  if (filter.roles.length > 0 && !(filter.roles as string[]).includes(job.role_id ?? '')) return false
  if (filter.areas.length > 0 && !filter.areas.includes(job.market_area)) return false
  if (filter.levels.length > 0 && !(filter.levels as string[]).includes(job.career_level)) return false
  return matchesPostedDate(job, filter)
}

/** Formal-scope jobs passing the filter — the F set (job_key uniqueness is
 * already guaranteed by the validation layer). */
export function formalJobs(bundle: UtscBundle, filter: MarketFilter): MarketJob[] {
  return bundle.market_jobs.filter((job) => isFormalScopeJob(job) && matchesFilter(job, filter))
}
