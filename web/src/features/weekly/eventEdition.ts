import type { EventUpdate } from './eventUpdates'
import { localDay } from '../opportunities/criteria'

const TORONTO = 'America/Toronto'
const DAY = 86_400_000

/** Convert a Toronto civil midnight to UTC; independent of viewer's time zone, DST safe. */
function midnight(date: Date): Date {
  const day = date.toISOString().slice(0, 10)
  let low = date.getTime() - DAY, high = date.getTime() + DAY
  while (high - low > 1000) {
    const mid = Math.floor((low + high) / 2000) * 1000
    if (localDay(new Date(mid), TORONTO) < day) low = mid
    else high = mid
  }
  return new Date(high)
}
export function editionBoundary(now: Date) {
  const date = new Date(localDay(now, TORONTO) + 'T00:00:00Z')
  const dow = date.getUTCDay()
  const daysSinceMonday = (dow + 6) % 7
  const since = daysSinceMonday < 3 ? daysSinceMonday : daysSinceMonday - 3
  const start = new Date(date.getTime() - since * DAY)
  const monday = start.getUTCDay() === 1
  return {
    start: midnight(start),
    previous: midnight(new Date(start.getTime() - (monday ? 4 : 3) * DAY)),
    next: midnight(new Date(start.getTime() + (monday ? 3 : 4) * DAY)),
  }
}
function publication(value: string | null | undefined): number {
  if (!value || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(value)) return NaN
  const instant = Date.parse(value)
  // Reject normalized invalid dates rather than treating them as history.
  const subMillisecond = value.match(/\.(\d{3})(\d+)Z$/)?.[2]
  return Number.isFinite(instant) && new Date(instant).toISOString().slice(0,19) === value.slice(0,19)
    ? instant + (subMillisecond && /[1-9]/.test(subMillisecond) ? 1 : 0) : NaN
}
function groupKey(group: readonly EventUpdate[]) { return group[0]?.seriesId ?? 'event:' + group[0]?.id }
function hash(value: string) {
  let n = 2166136261
  for (let i = 0; i < value.length; i++) n = Math.imul(n ^ value.charCodeAt(i), 16777619)
  return n >>> 0
}

/**
 * Stable issue membership based only on evidenced first public dates and the issue cutoff.
 * Use current reviewed records, not stale copies, so cancellation, expiry and revisions
 * apply immediately. Without evidence, fail closed and leave the activity in opportunities.
 * Boundary inclusivity: publications exactly at cutoff are eligible in that issue.
 */
export function eventEditions(groups: readonly (readonly EventUpdate[])[], now: Date, options: {
  selected: boolean; recentGroups?: readonly (readonly EventUpdate[])[]
}) {
  const edition = editionBoundary(now)
  const cutoff = edition.start.getTime()
  const previous = edition.previous.getTime()
  let unknownCount = 0
  const eligible = groups.map(group => group.filter(event => {
    const first = publication(event.firstPublishedAt)
    if (!Number.isFinite(first)) { unknownCount++; return false }
    return first <= cutoff
  })).filter(group => group.length)
  const isNew = (group: readonly EventUpdate[]) => group.some(e => publication(e.firstPublishedAt) > previous)
  if (options.selected) return { edition, unknownCount, groups: eligible, newGroups: eligible.filter(isNew) }
  const excluded = new Set((options.recentGroups ?? []).map(groupKey))
  const remaining = eligible.filter(group => !excluded.has(groupKey(group)))
  const seed = edition.start.toISOString()
  remaining.sort((a,b) => Number(isNew(b)) - Number(isNew(a)) ||
    hash(seed + ':' + groupKey(a)) - hash(seed + ':' + groupKey(b)) ||
    groupKey(a).localeCompare(groupKey(b)))
  const visible = remaining.slice(0,10)
  return { edition, unknownCount, groups: visible, newGroups: visible.filter(isNew) }
}

/** Notices represent this issue's newly published sessions, not content revisions.
 * Any historical numeric revision acknowledged under the old protocol suppresses
 * the same stable ID, while new keys remain merge-safe across devices.
 */
export function editionNoticeGroups(groups: readonly (readonly EventUpdate[])[], now: Date, seen: readonly string[]) {
  const { edition, groups: eligible } = eventEditions(groups, now, { selected: true })
  const confirmed = new Set(seen)
  const oldSeen = new Set(seen.filter(key => /:\d+$/.test(key)).map(key => key.replace(/:\d+$/, '')))
  const suffix = ':edition-' + edition.start.toISOString().slice(0, 10)
  return eligible.map(group => group.filter(item => publication(item.firstPublishedAt) > edition.previous.getTime()
      && !oldSeen.has(item.id) && !confirmed.has(item.id + suffix))
    .map(item => ({ ...item, revisionKey: item.id + suffix })))
    .filter(group => group.length)
}
