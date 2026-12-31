import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Opportunity, UtscBundle } from '../src/data/types'
import { nextHomeOpportunities } from '../src/features/overview/desktopHomeData'
import {
  EMPTY_EVENT_FILTER, eventUpdates, parseEventFilter, toggleEventTag,
} from '../src/features/weekly/eventUpdates'

const fixture = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8')) as UtscBundle
const now = new Date('2026-12-29T12:00:00Z')
const event = (id: string, patch: Partial<Opportunity> = {}): Opportunity => ({
  ...fixture.opportunities[0], opportunity_id: id, source_url: 'https://utsc.utoronto.ca/synthetic-event',
  ...patch,
})
const sample = (...opportunities: Opportunity[]): UtscBundle => ({ ...fixture, opportunities })
const groups = (...items: Opportunity[]) => eventUpdates(sample(...items), EMPTY_EVENT_FILTER, now).groups

describe('activity update filters', () => {
  it('allows multiple selections and clearing either group without mutating defaults', () => {
    const talk = toggleEventTag(EMPTY_EVENT_FILTER, 'types', 'workshop')
    const both = toggleEventTag(talk, 'types', 'social')
    const choice = toggleEventTag(toggleEventTag(both, 'topics', 'finance'), 'topics', 'data_ai')
    expect(choice).toEqual({ types: ['talk', 'social'], topics: ['finance', 'data_ai'] })
    expect(toggleEventTag(choice, 'types', 'talk')).toEqual({ ...choice, types: ['social'] })
    expect(toggleEventTag(choice, 'topics', 'invalid')).toBe(choice)
    expect(toggleEventTag(talk, 'types', 'talk')).toEqual({ types: [], topics: [] })
    expect(EMPTY_EVENT_FILTER).toEqual({ types: [], topics: [] })
  })

  it('canonicalizes workshop IDs and rejects corrupt preferences without matching everything', () => {
    expect(parseEventFilter({ types: ['workshop', 'talk'], topics: ['community', 'community'] }))
      .toEqual({ types: ['talk'], topics: ['community'] })
    for (const value of [
      null, 'invalid', {}, { types: [] }, { types: '', topics: [] }, { types: [], topics: [null] },
      { types: ['talk', 3], topics: [] }, { types: ['__proto__'], topics: [] }, { types: [], topics: ['unknown'] },
    ]) expect(parseEventFilter(value)).toBeNull()
    const result = eventUpdates(sample(event('a')), { types: ['not-a-type'], topics: [] }, now)
    expect(result).toEqual({ groups: [], total: 1, facets: { types: {}, topics: {} } })
  })

  it('matches any tag within each group and requires both groups on the same session', () => {
    const bundle = sample(
      event('club_session_a', { source_post_id: 'series', activity_type_ids: ['talk', 'workshop'], topic_ids: ['community'] }),
      event('club_session_b', { source_post_id: 'series', activity_type_ids: ['social'], topic_ids: ['finance'] }),
      event('standalone', { activity_type_ids: ['competition'], topic_ids: ['data_ai'] }),
      event('untagged', { activity_type_ids: [], topic_ids: [] }),
    )
    const result = eventUpdates(bundle, { types: ['talk', 'competition'], topics: ['finance', 'data_ai'] }, now)
    expect(result.total).toBe(3)
    expect(result.groups.flat().map(item => item.id)).toEqual(['standalone'])
    expect(result.facets).toEqual({
      types: { social: 1, competition: 1 },
      topics: { community: 1, data_ai: 1 },
    })
    const all = eventUpdates(bundle, EMPTY_EVENT_FILTER, now)
    expect(all.groups.map(group => group.map(item => item.id))).toEqual([
      ['club_session_a', 'club_session_b'], ['standalone'], ['untagged'],
    ])
    expect(all.groups[0][0].types).toEqual(['talk'])
    expect(all.facets.types.talk).toBe(1)
  })
})

describe('upcoming activity feed', () => {
  it('deduplicates a whole displayed series before taking ten; a tag keeps every match', async () => {
    const { homeWeeklyGroups, opportunitySeriesId } = await import('../src/features/weekly/eventUpdates')
    const a = event('club_session_a', { source_post_id: 'A' }), a2 = event('club_session_b', { source_post_id: 'A' })
    const others = Array.from({ length: 14 }, (_, i) => event('event_' + String(i).padStart(2, '0')))
    const input = groups(a, a2, ...others)
    const recent = [a2, ...others.slice(0, 2)].map(opportunitySeriesId)
    const visible = homeWeeklyGroups(input, EMPTY_EVENT_FILTER, recent)
    expect(visible.map(row => row[0].id)).toEqual(others.slice(2, 12).map(item => item.opportunity_id))
    expect(homeWeeklyGroups(input, { types: ['talk'], topics: [] }, recent)).toBe(input)
    expect(homeWeeklyGroups(input, { types: [], topics: ['data_ai'] }, recent)).toBe(input)
    expect(homeWeeklyGroups(input.slice(0, 1), EMPTY_EVENT_FILTER, recent)).toEqual([])
  })

  it('never reads job data and preserves verified events beyond a seven-day window', () => {
    const bundle = sample(event('a'), event('b'), event('c'), event('d'))
    Object.defineProperty(bundle, 'market_jobs', { get() { throw new Error('unrelated market records') } })
    const result = eventUpdates(bundle, EMPTY_EVENT_FILTER, now)
    expect(result.groups).toHaveLength(4)
    expect(result.groups.slice(0, 3).map(group => group[0].id))
      .toEqual(nextHomeOpportunities(bundle, now).map(item => item.opportunity_id))
    expect(result.groups[0][0]).toMatchObject({
      id: 'a', start: '2027-03-14T16:00:00Z', end: '2027-03-14T18:00:00Z', deadline: '2027-03-13T23:00:00Z',
      timezone: 'America/Toronto', types: ['talk'], topics: ['data_ai'],
      sourceUrl: 'https://utsc.utoronto.ca/synthetic-event', registrationUrl: null,
    })
  })

  it('excludes unverified, changed, closed, ended, undated and ongoing records', () => {
    const invalid: Partial<Opportunity>[] = [
      { kind: 'ongoing_opportunity' }, { review_status: 'draft' }, { change_pending: true },
      { source_updated_at: '2026-12-01T12:00:00Z' }, { deadline_at: now.toISOString() },
      { end_at: now.toISOString() }, { start_precision: 'unknown' }, { deadline_at: null },
      { start_at: '2026-12-28T18:00:00Z', end_precision: 'unknown', end_at: null },
      { start_precision: 'date', start_date: '2027-02-30' }, { timezone: 'bad-zone' },
      { source_url: 'javascript:alert(1)' }, { source_url: 'https://name:secret@utsc.utoronto.ca/' },
    ]
    expect(groups(...invalid.map((patch, i) => event(String(i), patch)))).toEqual([])
    expect(eventUpdates(fixture, EMPTY_EVENT_FILTER, now).groups).toEqual([])
  })

  it('requires explicit human approval when review metadata exists and rejects failed bundles', () => {
    const bundle = sample(event('missing'), event('auto'), event('ok'))
    const result = eventUpdates(bundle, EMPTY_EVENT_FILTER, now, { auto: 'auto_candidate', ok: 'human_approved' })
    expect(result.groups.flat().map(item => item.id)).toEqual(['ok'])
    expect(eventUpdates(null, EMPTY_EVENT_FILTER, now).groups).toEqual([])
    const failed = { ...bundle, manifest: { ...bundle.manifest, run_status: 'failed' as const } }
    expect(eventUpdates(failed, EMPTY_EVENT_FILTER, now).groups).toEqual([])
  })

  it('keeps date-only registration open through the stated local day', () => {
    const bundle = sample(event('day', {
      start_precision: 'date', start_date: '2027-01-09', start_at: null, end_precision: 'unknown', end_at: null,
      deadline_precision: 'date', deadline_date: '2027-01-04', deadline_at: null,
    }))
    const before = eventUpdates(bundle, EMPTY_EVENT_FILTER, new Date('2027-01-05T04:59:59Z'))
    expect(before.groups[0][0]).toMatchObject({ start: '2027-01-09', end: null, deadline: '2027-01-04' })
    expect(eventUpdates(bundle, EMPTY_EVENT_FILTER, new Date('2027-01-05T05:00:00Z')).groups).toEqual([])
  })

  it('orders eligible sessions by actual timestamp and counts the shared card once', () => {
    const series = { source_post_id: 'series', activity_type_ids: ['workshop'] }
    const result = eventUpdates(sample(
      event('club_session_a', { ...series, start_at: '2027-03-14T17:00:00Z' }),
      event('club_session_z', series),
      event('club_session_closed', { ...series, deadline_at: now.toISOString() }),
    ), EMPTY_EVENT_FILTER, now)
    expect(result.groups[0].map(item => item.id)).toEqual(['club_session_z', 'club_session_a'])
    expect(result.groups[0][0].revisionKey).not.toEqual(result.groups[0][1].revisionKey)
    expect(result.facets).toEqual({ types: { talk: 1 }, topics: { data_ai: 1 } })
    expect(result.total).toBe(1)
  })

  it('drops unsafe registration links and keys updates by session content revision', () => {
    const original = groups(event('a', { registration_url: 'javascript:alert(1)' }))[0][0]
    expect(original.registrationUrl).toBeNull()
    const rechecked = groups(event('a', { verified_at: '2026-12-01T00:00:00Z' }))[0][0]
    expect(rechecked.revisionKey).toBe(original.revisionKey)
    const revised = groups(event('a', { content_revision: 2, registration_url: 'https://utsc.utoronto.ca/register' }))[0][0]
    expect(revised.registrationUrl).toBe('https://utsc.utoronto.ca/register')
    expect(revised.revisionKey).not.toBe(original.revisionKey)
  })
})
