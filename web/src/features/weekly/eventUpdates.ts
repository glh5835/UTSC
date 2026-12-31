import type { DataVersionConfig } from '../../data/sources'
import type { Opportunity, UtscBundle } from '../../data/types'
import { sourceLink } from '../../lib/sourceLink'
import {
  EMPTY_OPPORTUNITY_FILTER, groupSessions, localDay, matchesOpportunityTags, opportunityFacets,
  TOPIC_IDS, TYPE_GROUPS, typeGroup,
} from '../opportunities/criteria'
import { reviewedEvents } from '../opportunities/reviewedEvents'

export { TOPIC_IDS, TYPE_GROUPS }
export { TYPE_LABELS } from '../opportunities/typeLabels'
export { TOPIC_LABELS } from '../../data/labels'

export type EventFilter = { types: string[]; topics: string[] }
export const EMPTY_EVENT_FILTER: EventFilter = { types: [], topics: [] }

const tags = { types: TYPE_GROUPS, topics: TOPIC_IDS }
function validTag(key: keyof EventFilter, id: string) {
  const tag = key === 'types' ? typeGroup(id) : id
  return tags[key].some(value => value === tag) ? tag : null
}

/** Reject damaged preferences instead of silently broadening a user's selection. */
export function parseEventFilter(value: unknown): EventFilter | null {
  if (!value || typeof value !== 'object' || !('types' in value) || !('topics' in value)) return null
  const filter: EventFilter = { types: [], topics: [] }
  for (const key of ['types', 'topics'] as const) {
    const selected = value[key]
    if (!Array.isArray(selected)) return null
    for (const id of selected) {
      const tag = typeof id === 'string' && validTag(key, id)
      if (!tag) return null
      if (!filter[key].includes(tag)) filter[key].push(tag)
    }
  }
  return filter
}

export function toggleEventTag(filter: EventFilter, key: keyof EventFilter, id: string): EventFilter {
  const tag = validTag(key, id)
  if (!tag) return filter
  const selected = filter[key]
  return { ...filter, [key]: selected.includes(tag) ? selected.filter(value => value !== tag) : [...selected, tag] }
}

export interface EventUpdate {
  seriesId?: string
  id: string
  revisionKey: string
  title: string
  start: string
  end: string | null
  deadline: string | null
  timezone: string | null
  sourceUrl: string
  registrationUrl: string | null
  types: (typeof TYPE_GROUPS)[number][]
  topics: (typeof TOPIC_IDS)[number][]
  location: string | null
  organizer: string | null
  eligibility: string | null
}

function eventDate(item: Opportunity, field: 'start' | 'end' | 'deadline') {
  const precision = item[`${field}_precision`]
  return precision === 'datetime' ? item[`${field}_at`] : precision === 'date' ? item[`${field}_date`] : null
}

/** Match groupSessions' stable series identity, including the actual Recent Practice cards. */
export function opportunitySeriesId(item: Opportunity) {
  return item.opportunity_id.startsWith('club_session_') && item.source_post_id
    ? 'post:' + item.source_post_id : 'event:' + item.opportunity_id
}

function toUpdate(item: Opportunity, organizers: ReadonlyMap<string, string>): EventUpdate {
  const types = item.activity_type_ids.map(typeGroup)
  const organizer = organizers.get(item.organizer_id)?.trim()
  return {
    id: item.opportunity_id,
    seriesId: opportunitySeriesId(item),
    // A market-only data release or routine recheck must not repeat a notice.
    revisionKey: `${item.opportunity_id}:${item.content_revision}`,
    title: item.title,
    start: eventDate(item, 'start')!,
    end: eventDate(item, 'end'),
    deadline: eventDate(item, 'deadline'),
    timezone: item.timezone,
    sourceUrl: sourceLink(item.source_url)!,
    registrationUrl: sourceLink(item.registration_url),
    types: TYPE_GROUPS.filter(type => types.includes(type)),
    topics: TOPIC_IDS.filter(topic => item.topic_ids.includes(topic)),
    location: item.location?.trim() || null,
    organizer: organizer && organizer !== item.organizer_id ? organizer : null,
    eligibility: item.eligibility_note?.trim().replace(/^Eligibility:\s*/i, '') || null,
  }
}

export interface EventResults {
  groups: EventUpdate[][]
  total: number
  facets: { types: Record<string, number>; topics: Record<string, number> }
}

/** All upcoming and still-open events. A weekly schedule must not hide events
 * with an early registration deadline or a start beyond the next seven days. */
export function eventUpdates(
  bundle: UtscBundle | null,
  filter: EventFilter = EMPTY_EVENT_FILTER,
  now = new Date(),
  reviews?: DataVersionConfig['opportunityReviews'],
): EventResults {
  const events = reviewedEvents(bundle, now, reviews)
  const total = groupSessions(events).length
  const selected = parseEventFilter(filter)
  if (!selected || total === 0) return { groups: [], total, facets: { types: {}, topics: {} } }
  const organizers = new Map(bundle?.organizers?.map(entry => [entry.organizer_id, entry.name]))
  const { types, topics } = opportunityFacets(events, { ...EMPTY_OPPORTUNITY_FILTER, ...selected }, now)
  const matching = events.filter(item => matchesOpportunityTags(item, selected.types, selected.topics))
  const groups = groupSessions(matching).map(group => group.map(item => toUpdate(item, organizers)))
  return { groups, total, facets: { types, topics } }
}

/** The homepage omits the already-visible series only in its unfiltered preview.
 * Filter before cutting to ten; the full weekly page and login notices are unchanged. */
export function homeWeeklyGroups(groups: EventUpdate[][], filter: EventFilter, recentSeriesIds: readonly string[]) {
  if (filter.types.length || filter.topics.length) return groups
  const shown = new Set(recentSeriesIds)
  return groups.filter(group => group.length && !group.some(row => shown.has(row.seriesId ?? 'event:' + row.id))).slice(0, 10)
}

const DAY = 86_400_000
const NOTICE_URGENCY = 7 * DAY

/** A date-only deadline includes the whole day at the source. Rank by the
 * first instant after that day, not midnight UTC or the viewer's clock.
 * The accepted data only contains valid dates and IANA zones. */
function deadlineInstant(item: EventUpdate): number {
  if (!item.deadline) return NaN
  if (item.deadline.includes('T')) return Date.parse(item.deadline)
  const day = item.deadline
  const utc = Date.parse(day + 'T00:00:00Z')
  if (!Number.isFinite(utc) || !item.timezone) return NaN
  let low = utc - DAY, high = utc + 2 * DAY
  // Future advertised dates have minute-resolution civil offsets, including
  // 30/45-minute zones. This search accounts for offset changes during the day.
  while (high - low > 60_000) {
    const mid = low + Math.floor((high - low) / 120_000) * 60_000
    if (localDay(new Date(mid), item.timezone) <= day) low = mid
    else high = mid
  }
  return high
}

function urgency(item: EventUpdate, now: number): number {
  const left = deadlineInstant(item) - now
  return left > 0 && left <= NOTICE_URGENCY ? left : Infinity
}

export function isNoticeDeadlineSoon(item: EventUpdate, now = new Date()): boolean {
  return Number.isFinite(urgency(item, now.getTime()))
}

/** Only rank the already filtered, unread notice groups. Other feeds keep
 * their established start-date ordering. Stable ties retain that ordering.
 * Surface the actual deadline-bearing session rather than a different session
 * from its series, without mutating the source groups. */
export function sortNoticeGroups(groups: readonly (readonly EventUpdate[])[], now = new Date()): EventUpdate[][] {
  const at = now.getTime()
  const rank = (item: EventUpdate) => {
    const start = Date.parse(item.start)
    // Match reviewedEvents' civil-day ordering; the former head of a series
    // may already be acknowledged and must not determine its remaining rank.
    const day = item.start.includes('T') ? localDay(new Date(start), 'America/Toronto') : item.start
    return { item, urgency: urgency(item, at), day, start }
  }
  const compare = (a: ReturnType<typeof rank>, b: ReturnType<typeof rank>) =>
    (a.urgency < b.urgency ? -1 : a.urgency > b.urgency ? 1 : 0) ||
    a.day.localeCompare(b.day) || a.start - b.start
  return groups.filter(group => group.length).map(group => group.map(rank).sort(compare))
    .sort((a, b) => compare(a[0], b[0]))
    .map(group => group.map(({ item }) => item))
}
