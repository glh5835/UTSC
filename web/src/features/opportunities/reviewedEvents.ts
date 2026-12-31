import type { OpportunityReviewDecision } from '../../data/sources'
import type { Opportunity, UtscBundle } from '../../data/types'
import { sourceLink } from '../../lib/sourceLink'
import { localDay, opportunityState } from './criteria'

function dateKey(item: Opportunity, field: 'start' | 'end' | 'deadline'): number | null {
  const precision = item[`${field}_precision`]
  if (precision === 'datetime') {
    const at = Date.parse(item[`${field}_at`] ?? '')
    return Number.isFinite(at) ? at : null
  }
  if (precision !== 'date') return null
  const day = item[`${field}_date`]
  if (!day || !item.timezone || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const date = Date.parse(day + 'T00:00:00Z')
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === day ? date : null
}

/** Dated events with verified evidence for the homepage and activity updates.
 * Apply any tag filters before combining sessions and limiting the result. */
export function reviewedEvents(
  bundle: UtscBundle | null,
  now: Date,
  reviews?: Readonly<Record<string, OpportunityReviewDecision>>,
): Opportunity[] {
  if (!bundle || bundle.manifest.run_status === 'failed' || !Number.isFinite(now.getTime())) return []
  const events: { item: Opportunity; day: string; start: number }[] = []
  for (const item of bundle.opportunities) {
    if (item.kind !== 'event' || item.review_status !== 'approved' ||
      (reviews !== undefined && reviews[item.opportunity_id] !== 'human_approved') ||
      opportunityState(item, now) !== 'open' || !sourceLink(item.source_url)) continue
    if (item.timezone) {
      try { new Intl.DateTimeFormat('en', { timeZone: item.timezone }) } catch { continue }
    }
    // A registration deadline or end may be unpublished. Reject an invalid
    // explicit date, and drop past starts that have no known end.
    if (item.deadline_precision !== 'unknown' && dateKey(item, 'deadline') === null) continue
    const start = dateKey(item, 'start')
    if (start === null || (item.end_precision !== 'unknown' && dateKey(item, 'end') === null)) continue
    const started = item.start_precision === 'date'
      ? item.start_date! < localDay(now, item.timezone)
      : start < now.getTime()
    if (started && item.end_precision === 'unknown') continue

    // opportunityState has excluded ended sessions and closed registration.
    // Preserve the stated day for date-only starts and sort instants in Toronto.
    const day = item.start_precision === 'date' ? item.start_date! : localDay(new Date(start), 'America/Toronto')
    events.push({ item, day, start })
  }
  return events.sort((a, b) => a.day.localeCompare(b.day) ||
    a.start - b.start || a.item.opportunity_id.localeCompare(b.item.opportunity_id)).map(entry => entry.item)
}
