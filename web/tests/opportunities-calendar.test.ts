import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Opportunity, UtscBundle } from '../src/data/types'
import {
  EMPTY_OPPORTUNITY_FILTER, TYPE_GROUPS, filterOpportunities, localDay, opportunityFacets,
  opportunityState, readOpportunityFilter, writeOpportunityFilter,
} from '../src/features/opportunities/criteria'
import { createCalendar, calendarIssue, foldCalendarLine, safeExternalUrl } from '../src/lib/calendar'

const bundle = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8')) as UtscBundle
const now = new Date('2026-11-02T12:00:00Z')
const item = bundle.opportunities[0]
const event = (overrides: Partial<Opportunity> = {}): Opportunity => ({ ...item, ...overrides })

describe('reviewed opportunities and filter semantics', () => {
  it('never reveals unapproved records', () => {
    expect(filterOpportunities([event({ review_status: 'draft' }), event({ review_status: 'rejected' })], { ...EMPTY_OPPORTUNITY_FILTER, view: 'all' }, now)).toEqual([])
  })
  it('uses OR within a dimension and AND across dimensions', () => {
    const filtered = filterOpportunities(bundle.opportunities, { ...EMPTY_OPPORTUNITY_FILTER, types: ['networking', 'talk'], topics: ['finance'] }, now)
    expect(filtered.map(x => x.opportunity_id)).toEqual(['synthetic_opportunity_2'])
  })
  it('matches keyword, topic and format', () => {
    expect(filterOpportunities(bundle.opportunities, { ...EMPTY_OPPORTUNITY_FILTER, q: 'PYTHON DATA', topics: ['data_ai'], formats: ['in_person'] }, now).map(x => x.opportunity_id)).toEqual(['synthetic_opportunity_1'])
  })
  it('has inclusive date bounds and excludes unknown dates only when dates are active', () => {
    const unknown = event({ start_precision: 'unknown', start_date: null, start_at: null })
    expect(filterOpportunities([item, unknown], { ...EMPTY_OPPORTUNITY_FILTER, from: '2027-03-14', to: '2027-03-14' }, now)).toEqual([item])
    expect(filterOpportunities([unknown], EMPTY_OPPORTUNITY_FILTER, now)).toEqual([unknown])
  })
  it('separates history from a closed registration', () => {
    const closed = event({ deadline_at: '2026-11-01T14:00:00Z' })
    expect(opportunityState(closed, now)).toBe('registration_closed')
    expect(filterOpportunities([closed], EMPTY_OPPORTUNITY_FILTER, now)).toHaveLength(1)
    expect(filterOpportunities(bundle.opportunities, { ...EMPTY_OPPORTUNITY_FILTER, view: 'history' }, now).map(x => x.opportunity_id)).toEqual(['synthetic_opportunity_4'])
  })
  it('keeps date-only deadlines open through their local calendar day', () => {
    const dateOnly = event({ deadline_precision: 'date', deadline_at: null, deadline_date: '2026-11-01' })
    expect(opportunityState(dateOnly, new Date('2026-11-02T04:30:00Z'))).toBe('open')
    expect(opportunityState(dateOnly, new Date('2026-11-02T05:30:00Z'))).toBe('registration_closed')
    expect(localDay(new Date('2026-11-01T06:30:00Z'), 'America/Toronto')).toBe('2026-11-01')
  })
  it('requires reconfirmation for stale ongoing opportunities and pending changes', () => {
    expect(opportunityState(bundle.opportunities[5], now)).toBe('needs_review')
    expect(opportunityState(event({ change_pending: true }), now)).toBe('needs_review')
    expect(opportunityState(bundle.opportunities[4], now)).toBe('open')
    expect(opportunityState(event({ deadline_precision: 'date', deadline_at: null, timezone: null }), now)).toBe('needs_review')
  })
  it('round-trips the shareable URL without translating IDs', () => {
    const filter = { ...EMPTY_OPPORTUNITY_FILTER, q: '数据 Python', types: ['talk', 'social'], topics: ['community'], formats: ['hybrid'], from: '2027-03-01' }
    expect(readOpportunityFilter(writeOpportunityFilter(filter))).toEqual(filter)
  })
  it('ignores removed URL filters and canonicalizes the previous workshop URL', () => {
    const legacy = 'kind=unmatched&skill=unmatched&level=unmatched&format=unknown&topic=unknown&topic=unmatched'
    const all = readOpportunityFilter(new URLSearchParams(legacy))
    expect(filterOpportunities(bundle.opportunities, all, now)).toEqual(filterOpportunities(bundle.opportunities, EMPTY_OPPORTUNITY_FILTER, now))
    const talks = readOpportunityFilter(new URLSearchParams(`${legacy}&type=workshop&type=talk`))
    expect(writeOpportunityFilter(talks).toString()).toBe('type=talk')
    expect(filterOpportunities(bundle.opportunities, talks, now).map(x => x.opportunity_id)).toEqual(['synthetic_opportunity_1', 'synthetic_opportunity_3'])
  })
  it('ignores future presets in history and preserves custom dates there', () => {
    const filter = readOpportunityFilter(new URLSearchParams('view=history&time=7&from=2026-01-10'))
    expect(filter.time).toBe('all')
    expect(writeOpportunityFilter(filter).toString()).toBe('from=2026-01-10&view=history')
    expect(filterOpportunities(bundle.opportunities, { ...filter, time: '7' }, now).map(x => x.opportunity_id)).toEqual(['synthetic_opportunity_4'])
  })
  it('covers each contract type and leaves untagged records out of type and topic facets', () => {
    const groups = ['competition', 'talk', 'networking', 'social', 'recruitment', 'volunteering', 'research', 'other']
    expect(TYPE_GROUPS).toEqual(groups)
    const allTypes = [...groups, 'workshop'].map(type => event({ opportunity_id: type, activity_type_ids: [type] }))
    const untagged = event({ opportunity_id: 'untagged', activity_type_ids: [], topic_ids: [], format: 'unknown' })
    const items = [...allTypes, untagged]
    expect(filterOpportunities(items, EMPTY_OPPORTUNITY_FILTER, now)).toContain(untagged)
    expect(filterOpportunities(items, { ...EMPTY_OPPORTUNITY_FILTER, topics: ['data_ai'] }, now)).not.toContain(untagged)
    for (const type of groups) {
      const matches = filterOpportunities(items, { ...EMPTY_OPPORTUNITY_FILTER, types: [type] }, now)
      expect(matches.map(x => x.opportunity_id)).toEqual(type === 'talk' ? ['talk', 'workshop'] : [type])
    }
    expect(opportunityFacets(items, EMPTY_OPPORTUNITY_FILTER, now)).toEqual({
      allTypes: 10,
      types: { competition: 1, talk: 2, networking: 1, social: 1, recruitment: 1, volunteering: 1, research: 1, other: 1 },
      topics: { data_ai: 9 }, formats: { in_person: 9 },
    })
  })
  it('counts each matching card once and ignores only the counted dimension', () => {
    const first = event({ opportunity_id: 'club_session_1', source_post_id: 'post-a', activity_type_ids: ['talk', 'workshop', 'competition'] })
    const second = { ...first, opportunity_id: 'club_session_2', activity_type_ids: ['workshop', 'social'] }
    const standalone = { ...first, opportunity_id: 'standalone', activity_type_ids: ['talk'] }
    const remote = { ...first, opportunity_id: 'remote', format: 'online' as const, activity_type_ids: ['talk'] }
    const differentTopic = { ...first, opportunity_id: 'different-topic', topic_ids: ['software'], activity_type_ids: ['talk'] }
    const draft = { ...first, opportunity_id: 'draft', review_status: 'draft' }
    const differentHost = { ...first, opportunity_id: 'other-host', organizer_id: 'another_organizer' }
    const outsideRange = { ...first, opportunity_id: 'outside-range', start_at: '2027-04-15T16:00:00Z', end_at: '2027-04-15T18:00:00Z' }
    const names = new Map([[first.organizer_id, 'Campus association']])
    const filter = { ...EMPTY_OPPORTUNITY_FILTER, q: 'campus association', time: '7' as const, types: ['talk'], topics: ['data_ai'], formats: ['in_person'] }
    expect(opportunityFacets([first, second, standalone, remote, differentTopic, draft, differentHost, outsideRange], filter, new Date('2027-03-10T12:00:00Z'), names)).toEqual({
      allTypes: 2,
      types: { talk: 2, competition: 1, social: 1 },
      topics: { data_ai: 2, software: 1 },
      formats: { in_person: 2, online: 1 },
    })
  })
})

describe('Toronto time filters', () => {
  const currentTime = new Date('2027-03-14T02:00:00Z') // March 13 in Toronto, before the daylight saving change.
  const dateOnly = (id: string, start: string, end: string | null = null) => event({
    opportunity_id: id, start_precision: 'date', start_date: start, start_at: null,
    end_precision: end === null ? 'unknown' : 'date', end_at: null, end_date: end,
  })

  it('includes today and the final calendar day in the seven- and thirty-day windows', () => {
    const today = dateOnly('today', '2027-03-13')
    const seventh = dateOnly('seventh', '2027-03-19')
    const eighth = dateOnly('eighth', '2027-03-20')
    const thirtieth = dateOnly('thirtieth', '2027-04-11')
    const thirtyFirst = dateOnly('thirty-first', '2027-04-12')
    const items = [today, seventh, eighth, thirtieth, thirtyFirst]
    expect(filterOpportunities(items, { ...EMPTY_OPPORTUNITY_FILTER, time: '7' }, currentTime)).toEqual([today, seventh])
    expect(filterOpportunities(items, { ...EMPTY_OPPORTUNITY_FILTER, time: '30' }, currentTime)).toEqual([today, seventh, eighth, thirtieth])
  })

  it('uses exact timestamps at Toronto day boundaries and includes an active multi-day event', () => {
    const running = dateOnly('running', '2027-03-11', '2027-03-13')
    const expired = event({ opportunity_id: 'expired', start_at: '2027-03-14T00:00:00Z', end_at: '2027-03-14T01:59:59Z' })
    const endingNow = event({ opportunity_id: 'ending-now', start_at: '2027-03-14T00:00:00Z', end_at: currentTime.toISOString() })
    const startedWithoutEnd = event({ opportunity_id: 'started-without-end', start_at: '2027-03-14T00:00:00Z', end_at: null, end_precision: 'unknown' })
    const lastMinute = event({ opportunity_id: 'last-minute', start_at: '2027-03-20T03:59:00Z', end_at: '2027-03-20T04:30:00Z' })
    const tooLate = event({ opportunity_id: 'too-late', start_at: '2027-03-20T04:00:00Z', end_at: '2027-03-20T04:30:00Z' })
    const items = [running, expired, endingNow, startedWithoutEnd, lastMinute, tooLate]
    expect(filterOpportunities(items, { ...EMPTY_OPPORTUNITY_FILTER, view: 'all', time: '7' }, currentTime)).toEqual([running, lastMinute])
    expect(filterOpportunities([lastMinute, tooLate], { ...EMPTY_OPPORTUNITY_FILTER, from: '2027-03-19', to: '2027-03-19' }, currentTime)).toEqual([lastMinute])
  })

  it('finds deadline-only opportunities up to day fourteen and excludes elapsed deadlines', () => {
    const deadlineOnly = (id: string, day: string): Opportunity => event({
      opportunity_id: id, kind: 'ongoing_opportunity', activity_type_ids: ['recruitment'],
      start_precision: 'unknown', start_date: null, start_at: null,
      deadline_precision: 'date', deadline_date: day, deadline_at: null,
    })
    const today = deadlineOnly('today', '2027-03-13')
    const fourteenth = deadlineOnly('fourteenth', '2027-03-26')
    const fifteenth = deadlineOnly('fifteenth', '2027-03-27')
    const past = deadlineOnly('past', '2027-03-12')
    const passedToday = { ...today, opportunity_id: 'passed', deadline_precision: 'datetime' as const, deadline_at: '2027-03-14T01:59:00Z' }
    const items = [today, fourteenth, fifteenth, past, passedToday]
    const filter = readOpportunityFilter(new URLSearchParams('time=deadline&from=2027-03-15&to=2027-03-16'))
    expect(writeOpportunityFilter(filter).toString()).toBe('time=deadline')
    expect(filterOpportunities(items, filter, currentTime)).toEqual([fourteenth, today])
    expect(filterOpportunities(items, { ...EMPTY_OPPORTUNITY_FILTER, time: '7' }, currentTime)).toEqual([])
  })
})

describe('calendar export', () => {
  it('uses stable UID, UTC instants, content revision and CRLF', () => {
    const text = createCalendar(item, now)
    expect(text).toContain('DTSTART:20270314T160000Z\r\n')
    expect(text).toContain('DTEND:20270314T180000Z\r\n')
    expect(text).toContain(`UID:${item.opportunity_id}@utsc-career-navigator`)
    expect(text).toContain('SEQUENCE:1')
    expect(text.replaceAll('\r\n', '')).not.toContain('\n')
    expect(createCalendar(event({ content_revision: 2 }), now).match(/UID:[^\r]+/)?.[0]).toBe(text.match(/UID:[^\r]+/)?.[0])
  })
  it('retains exact instants across Toronto DST and multi-day events', () => {
    const text = createCalendar(event({ start_at: '2027-03-14T06:30:00Z', end_at: '2027-03-15T14:00:00Z' }), now)
    expect(text).toContain('DTSTART:20270314T063000Z')
    expect(text).toContain('DTEND:20270315T140000Z')
  })
  it.each([
    { start_precision: 'date', start_at: null }, { end_precision: 'unknown', end_at: null },
    { change_pending: true }, { review_status: 'needs_review' }, { kind: 'ongoing_opportunity' },
    { end_at: '2026-01-01T00:00:00Z' }, { source_url: 'javascript:alert(1)' },
  ] as Partial<Opportunity>[])('refuses uncertain or ineligible export: %o', overrides => {
    expect(calendarIssue(event(overrides), now)).not.toBeNull()
    expect(() => createCalendar(event(overrides), now)).toThrow()
  })
  it('escapes text injection and folds by UTF-8 octets', () => {
    const title = '标题'.repeat(40) + '\nBEGIN:VTODO;X,END'
    const text = createCalendar(event({ title }), now)
    expect(text).not.toContain('\r\nBEGIN:VTODO')
    for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(foldCalendarLine('中'.repeat(30)).replaceAll('\r\n ', '')).toBe('中'.repeat(30))
  })
  it('rejects executable, relative and credential-bearing links', () => {
    expect(safeExternalUrl('https://user:pass@example.com')).toBeNull()
    expect(safeExternalUrl('/private')).toBeNull()
    expect(safeExternalUrl('javascript:alert(1)')).toBeNull()
    expect(safeExternalUrl('https://example.com')).toBe('https://example.com/')
  })
})
