import { localDay } from '../opportunities/criteria'
import type { EventUpdate } from './eventUpdates'

const TORONTO = 'America/Toronto'
const DAY = 86_400_000
export type EditionTarget = 'staging' | 'production'
export type PublicationTimes = Readonly<Record<string, string | null>>
/** Convert a Toronto civil midnight to UTC, DST safe. */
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
    id: start.toISOString().slice(0, 10),
    start: midnight(start),
    previous: midnight(new Date(start.getTime() - (monday ? 4 : 3) * DAY)),
    next: midnight(new Date(start.getTime() + (monday ? 3 : 4) * DAY)),
  }
}
/** Decode a small trusted-route JSON response without first allocating an
 * unbounded body; content-length may be absent. */
export async function parseBoundedJSON(response: Response, maxBytes: number): Promise<unknown> {
  const reader = response.body?.getReader()
  if (!reader) return null
  try {
    const decode = new TextDecoder('utf-8', { fatal: true })
    let body = '', size = 0
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBytes) { await reader.cancel(); return null }
      body += decode.decode(value, { stream: true })
    }
    body += decode.decode()
    return JSON.parse(body)
  } catch {
    await reader.cancel().catch(() => {})
    return null
  } finally { reader.releaseLock() }
}

function groupKey(group: readonly EventUpdate[]) { return group[0]?.seriesId ?? 'event:' + group[0]?.id }
function hash(value: string) {
  let n = 2166136261
  for (let i = 0; i < value.length; i++) n = Math.imul(n ^ value.charCodeAt(i), 16777619)
  return n >>> 0
}
/** Historical events without a field remain visible but never new.
 * Invalid/null/future records do not enter this issue. Exact cutoffs belong
 * to the next issue. Current approved live content remains authoritative. */
function admission(id: string, times: PublicationTimes, start: number, previous: number) {
  if (!Object.hasOwn(times, id)) return 'historical'
  const raw = times[id]
  if (typeof raw !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(raw)) return 'excluded'
  const time = Date.parse(raw)
  return !Number.isFinite(time) || time >= start ? 'excluded' : time >= previous ? 'new' : 'historical'
}
export function eventEditions(groups: readonly (readonly EventUpdate[])[], now: Date, times: PublicationTimes | undefined, options: {
  selected: boolean; recentSeriesIds?: readonly string[]
}) {
  const edition = editionBoundary(now)
  const state = (id: string) => times ? admission(id,times,edition.start.getTime(),edition.previous.getTime()) : 'excluded'
  let excludedCount = 0
  const eligible = groups.map(group => group.filter(event => {
    if (state(event.id) === 'excluded') { excludedCount++; return false }
    return true
  })).filter(group => group.length)
  const isNew = (group: readonly EventUpdate[]) => group.some(e => state(e.id) === 'new')
  if (options.selected) return { edition, excludedCount, groups: eligible, newGroups: eligible.filter(isNew) }
  const excluded = new Set(options.recentSeriesIds ?? [])
  const remaining = eligible.filter(group => !excluded.has(groupKey(group)))
  remaining.sort((a,b) => Number(isNew(b)) - Number(isNew(a)) ||
    hash(edition.id + ':' + groupKey(a)) - hash(edition.id + ':' + groupKey(b)) ||
    groupKey(a).localeCompare(groupKey(b)))
  // Sample once per edition, then order the cards by their displayed dates.
  // A series card shows its first remaining eligible session.
  const visible = remaining.slice(0, 10).map(group => {
    const { start, timezone } = group[0]
    const time = Date.parse(start)
    const day = start.includes('T') ? localDay(new Date(time), timezone) : start
    return { group, day, time, isNew: isNew(group) }
  }).sort((a, b) => Number(b.isNew) - Number(a.isNew) || a.day.localeCompare(b.day) || a.time - b.time)
    .map(({ group }) => group)
  return { edition, excludedCount, groups: visible, newGroups: visible.filter(isNew) }
}
/** Notify only at the applicable approval-time edition; no timestamp means no notification. */
export function editionNoticeGroups(groups: readonly (readonly EventUpdate[])[], now: Date, times: PublicationTimes | undefined, seen: readonly string[]) {
  const { edition, groups: eligible } = eventEditions(groups, now, times, { selected: true })
  const confirmed = new Set(seen)
  const oldSeen = new Set(seen.filter(key => /:\d+$/.test(key)).map(key => key.replace(/:\d+$/, '')))
  const suffix = ':edition-' + edition.id
  return eligible.map(group => group.filter(item => times && admission(item.id,times,edition.start.getTime(),edition.previous.getTime()) === 'new' &&
    !oldSeen.has(item.id) && !confirmed.has(item.id + suffix))
    .map(item => ({ ...item, revisionKey: item.id + suffix }))).filter(group => group.length)
}
