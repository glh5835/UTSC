import type { Opportunity } from '../../data/types'

export const REVIEW_AFTER_DAYS = 30
export const TYPE_GROUPS = ['competition', 'talk', 'networking', 'social', 'recruitment', 'volunteering', 'research', 'other'] as const
export const TOPIC_IDS = ['data_ai', 'software', 'finance', 'business', 'arts_culture', 'community', 'other'] as const
export type OpportunityState = 'open' | 'registration_closed' | 'ended' | 'needs_review' | 'date_unknown'
export interface OpportunityFilter {
  q: string
  types: string[]
  topics: string[]
  formats: string[]
  time: 'all' | '7' | '30' | 'deadline'
  from: string
  to: string
  view: 'current' | 'history' | 'all'
}
export const EMPTY_OPPORTUNITY_FILTER: OpportunityFilter = {
  q: '', types: [], topics: [], formats: [], time: 'all', from: '', to: '', view: 'current',
}

const TORONTO = 'America/Toronto'
const dateFormatOptions = { year: 'numeric', month: '2-digit', day: '2-digit' } as const
const torontoDateFormat = new Intl.DateTimeFormat('en-CA', { ...dateFormatOptions, timeZone: TORONTO })

export function localDay(now: Date, timezone: string | null): string {
  try {
    const formatter = timezone === TORONTO ? torontoDateFormat : new Intl.DateTimeFormat('en-CA', {
      ...dateFormatOptions, timeZone: timezone ?? 'UTC',
    })
    const parts = formatter.formatToParts(now)
    return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key)?.value).join('-')
  } catch { return now.toISOString().slice(0, 10) }
}
function past(item: Opportunity, field: 'end' | 'deadline', now: Date): boolean {
  const precision = item[`${field}_precision`]
  if (precision === 'datetime') {
    const at = item[`${field}_at`]
    return at !== null && Date.parse(at) <= now.getTime()
  }
  if (precision === 'date') {
    const day = item[`${field}_date`]
    return day !== null && day < localDay(now, item.timezone)
  }
  return false
}
export function opportunityState(item: Opportunity, now = new Date()): OpportunityState {
  if (item.end_precision === 'date' || item.deadline_precision === 'date') {
    try { if (!item.timezone) return 'needs_review'; new Intl.DateTimeFormat('en', { timeZone: item.timezone }) }
    catch { return 'needs_review' }
  }
  if (item.kind === 'event' && past(item, 'end', now)) return 'ended'
  if (past(item, 'deadline', now)) return 'registration_closed'
  if (item.change_pending || (item.source_updated_at !== null && Date.parse(item.source_updated_at) > Date.parse(item.verified_at))) return 'needs_review'
  if (item.kind === 'ongoing_opportunity') {
    const verified = Date.parse(item.verified_at)
    return !Number.isFinite(verified) || now.getTime() - verified > REVIEW_AFTER_DAYS * 86400000 ? 'needs_review' : 'open'
  }
  return item.start_precision === 'unknown' ? 'date_unknown' : 'open'
}

export function typeGroup(type: string): string {
  return type === 'workshop' ? 'talk' : type
}

function knownType(type: string): boolean {
  return TYPE_GROUPS.some(group => group === type)
}

function knownTopic(topic: string): boolean {
  return TOPIC_IDS.some(id => id === topic)
}

function knownFormat(format: string): boolean {
  return format === 'in_person' || format === 'online' || format === 'hybrid'
}

function intersects(selected: readonly string[], values: readonly string[]): boolean {
  return selected.length === 0 || selected.some(value => values.includes(value))
}

function matchesType(item: Opportunity, selected: readonly string[]): boolean {
  return selected.length === 0 || item.activity_type_ids.some(type => selected.includes(typeGroup(type)))
}

/** Apply canonical tags to a single session, before combining related sessions. */
export function matchesOpportunityTags(item: Opportunity, types: readonly string[], topics: readonly string[]): boolean {
  return matchesType(item, types) && intersects(topics, item.topic_ids)
}

function calendarDate(item: Opportunity, field: 'start' | 'end' | 'deadline') {
  const precision = item[`${field}_precision`]
  if (precision === 'date') {
    const day = item[`${field}_date`]
    return day === null ? null : { day, instant: null }
  }
  if (precision === 'datetime') {
    const instant = Date.parse(item[`${field}_at`] ?? '')
    if (Number.isFinite(instant)) return { day: localDay(new Date(instant), TORONTO), instant }
  }
  return null
}

function lastDayOfWindow(today: string, days: number): string {
  const date = new Date(`${today}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days - 1)
  return date.toISOString().slice(0, 10)
}

function matchesUpcomingWindow(item: Opportunity, now: Date, today: string, lastDay?: string): boolean {
  const start = calendarDate(item, 'start')
  if (start === null || (lastDay && start.day > lastDay)) return false
  const end = calendarDate(item, 'end')
  const endIsCurrentOrFuture = end !== null && (end.instant === null ? end.day >= today : end.instant > now.getTime())
  if (end !== null && !endIsCurrentOrFuture) return false
  const startsInWindow = start.instant === null ? start.day >= today : start.instant >= now.getTime()
  return startsInWindow || endIsCurrentOrFuture
}

function matchesTimeWindow(item: Opportunity, time: OpportunityFilter['time'], now: Date, today: string, lastDay: string): boolean {
  if (time === 'all') return true
  if (time === 'deadline') {
    const deadline = calendarDate(item, 'deadline')
    return deadline !== null && deadline.day >= today && deadline.day <= lastDay &&
      (deadline.instant === null || deadline.instant > now.getTime())
  }
  return matchesUpcomingWindow(item, now, today, lastDay)
}

export function closestSession(sessions: readonly Opportunity[], now: Date): Opportunity | undefined {
  const dated = sessions.flatMap(item => {
    const start = calendarDate(item, 'start')
    return start ? [{ item, start }] : []
  }).sort((a, b) => a.start.day.localeCompare(b.start.day) || (a.start.instant ?? 0) - (b.start.instant ?? 0))
  const today = localDay(now, TORONTO)
  const next = dated.find(({ item }) => opportunityState(item, now) !== 'ended' &&
    matchesUpcomingWindow(item, now, today))
  return next?.item ?? dated.at(-1)?.item ?? sessions[0]
}

function matchingScope(
  items: readonly Opportunity[],
  filter: OpportunityFilter,
  now: Date,
  organizerNames?: ReadonlyMap<string, string>,
): Opportunity[] {
  const term = filter.q.trim().toLowerCase()
  const time = filter.view === 'history' ? 'all' : filter.time
  const today = localDay(now, TORONTO)
  const lastDay = time === 'all' ? today : lastDayOfWindow(today, time === 'deadline' ? 14 : Number(time))
  return items.filter(item => {
    if (item.review_status !== 'approved') return false
    const state = opportunityState(item, now)
    if (filter.view === 'current' && state === 'ended') return false
    if (filter.view === 'history' && state !== 'ended') return false
    if (term && ![item.title, item.description, item.organizer_id, organizerNames?.get(item.organizer_id)]
      .join(' ').toLowerCase().includes(term)) return false
    if (!matchesTimeWindow(item, time, now, today, lastDay)) return false
    if (time === 'all' && (filter.from || filter.to)) {
      const start = calendarDate(item, 'start')
      if (start === null) return false
      if (filter.from && start.day < filter.from) return false
      if (filter.to && start.day > filter.to) return false
    }
    return true
  })
}

export function filterOpportunities(
  items: readonly Opportunity[],
  filter: OpportunityFilter,
  now = new Date(),
  organizerNames?: ReadonlyMap<string, string>,
): Opportunity[] {
  const types = filter.types.map(typeGroup).filter(knownType)
  const topics = filter.topics.filter(knownTopic)
  const formats = filter.formats.filter(knownFormat)
  return matchingScope(items, filter, now, organizerNames)
    .filter(item => matchesOpportunityTags(item, types, topics) && intersects(formats, [item.format]))
    .sort((a, b) => (a.start_date ?? '9999').localeCompare(b.start_date ?? '9999') || a.opportunity_id.localeCompare(b.opportunity_id))
}

export function groupSessions(items: readonly Opportunity[]): Opportunity[][] {
  const groups: Opportunity[][] = []
  const sessionsByPost = new Map<string, Opportunity[]>()

  for (const item of items) {
    const postId = item.opportunity_id.startsWith('club_session_') ? item.source_post_id : null
    const existing = postId ? sessionsByPost.get(postId) : undefined
    if (existing) {
      existing.push(item)
      continue
    }
    const group = [item]
    groups.push(group)
    if (postId) sessionsByPost.set(postId, group)
  }

  return groups
}

function countByCard(groups: Opportunity[][], values: (item: Opportunity) => readonly string[]): Record<string, number> {
  const counts = new Map<string, number>()
  for (const sessions of groups) {
    for (const value of new Set(sessions.flatMap(values))) {
      counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }
  return Object.fromEntries(counts)
}

export function opportunityFacets(
  items: readonly Opportunity[],
  filter: OpportunityFilter,
  now = new Date(),
  organizerNames?: ReadonlyMap<string, string>,
): { allTypes: number; types: Record<string, number>; topics: Record<string, number>; formats: Record<string, number> } {
  const scope = matchingScope(items, filter, now, organizerNames)
  const types = filter.types.map(typeGroup).filter(knownType)
  const topics = filter.topics.filter(knownTopic)
  const formats = filter.formats.filter(knownFormat)
  const byType = (item: Opportunity) => matchesType(item, types)
  const byTopic = (item: Opportunity) => intersects(topics, item.topic_ids)
  const byFormat = (item: Opportunity) => intersects(formats, [item.format])
  const typeGroups = groupSessions(scope.filter(item => byTopic(item) && byFormat(item)))
  return {
    allTypes: typeGroups.length,
    types: countByCard(typeGroups, item => item.activity_type_ids.map(typeGroup).filter(knownType)),
    topics: countByCard(groupSessions(scope.filter(item => byType(item) && byFormat(item))), item => item.topic_ids.filter(knownTopic)),
    formats: countByCard(groupSessions(scope.filter(item => byType(item) && byTopic(item))), item => knownFormat(item.format) ? [item.format] : []),
  }
}
export function readOpportunityFilter(params: URLSearchParams): OpportunityFilter {
  const list = (key: string) => [...new Set(params.getAll(key))].filter(Boolean)
  const date = (key: string) => /^\d{4}-\d{2}-\d{2}$/.test(params.get(key) ?? '') ? params.get(key)! : ''
  const view = params.get('view')
  const preset = params.get('time')
  const time = view !== 'history' && (preset === '7' || preset === '30' || preset === 'deadline') ? preset : 'all'
  return {
    q: params.get('q') ?? '',
    types: [...new Set(list('type').map(typeGroup).filter(knownType))],
    topics: list('topic').filter(knownTopic),
    formats: list('format').filter(knownFormat),
    time,
    from: time === 'all' ? date('from') : '',
    to: time === 'all' ? date('to') : '',
    view: view === 'history' || view === 'all' ? view : 'current',
  }
}
export function writeOpportunityFilter(filter: OpportunityFilter): URLSearchParams {
  const params = new URLSearchParams()
  if (filter.q) params.set('q', filter.q)
  if (filter.view === 'history' || filter.time === 'all') {
    if (filter.from) params.set('from', filter.from)
    if (filter.to) params.set('to', filter.to)
  } else {
    params.set('time', filter.time)
  }
  if (filter.view !== 'current') params.set('view', filter.view)
  const types = new Set(filter.types.map(typeGroup).filter(knownType))
  for (const [key, values] of [['type', types], ['topic', filter.topics.filter(knownTopic)], ['format', filter.formats.filter(knownFormat)]] as const) {
    for (const value of values) params.append(key, value)
  }
  return params
}
