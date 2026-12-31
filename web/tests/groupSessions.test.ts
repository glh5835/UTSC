import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Opportunity, UtscBundle } from '../src/data/types'
import { closestSession, EMPTY_OPPORTUNITY_FILTER, filterOpportunities, groupSessions } from '../src/features/opportunities/criteria'

const bundle = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8')) as UtscBundle
const session = (id: string, postId: string | null): Opportunity => ({
  ...bundle.opportunities[0],
  opportunity_id: id,
  source_post_id: postId,
  source_post_ids: postId ? [postId] : [],
})
const ids = (groups: Opportunity[][]) => groups.map(group => group.map(item => item.opportunity_id))

describe('opportunity sessions', () => {
  it('previews the ongoing or next session and retains the last one for past events', () => {
    function dated(id: string, hour: number): Opportunity {
      return {
        ...session('club_session_' + id, 'post-a'), kind: 'event',
        start_precision: 'datetime', end_precision: 'datetime',
        start_at: '2027-01-07T' + hour + ':00:00Z', end_at: '2027-01-07T' + (hour + 1) + ':00:00Z',
      }
    }
    const first = dated('morning', 14), last = dated('afternoon', 19)
    const entries = [last, first]
    expect(closestSession(entries, new Date('2027-01-07T13:00:00Z'))).toBe(first)
    expect(closestSession(entries, new Date('2027-01-07T14:30:00Z'))).toBe(first)
    expect(closestSession(entries, new Date('2027-01-07T15:00:00Z'))).toBe(last)
    expect(closestSession(entries, new Date('2027-01-08T10:00:00Z'))).toBe(last)
    expect(entries).toEqual([last, first])
  })

  it('groups matching sessions while preserving their input order, individual IDs and dates', () => {
    const first = session('club_session_first', 'post-a')
    const regular = session('regular', 'post-a')
    const other = session('club_session_other', 'post-b')
    const second = { ...session('club_session_second', 'post-a'), start_date: '2027-03-15' }
    const groups = groupSessions([first, regular, other, second])
    expect(ids(groups)).toEqual([
      ['club_session_first', 'club_session_second'],
      ['regular'],
      ['club_session_other'],
    ])
    expect(groups[0]).toEqual([first, second])
  })

  it('keeps records without a primary source post separate', () => {
    const first = { ...session('club_session_first', null), source_post_ids: ['post-a'] }
    const second = { ...session('club_session_second', null), source_post_ids: ['post-a'] }
    expect(ids(groupSessions([first, second]))).toEqual([['club_session_first'], ['club_session_second']])
  })

  it('only includes matching, approved sessions after filtering', () => {
    const first = session('club_session_first', 'post-a')
    const unapproved = { ...session('club_session_draft', 'post-a'), review_status: 'draft' }
    const otherFormat = { ...session('club_session_online', 'post-a'), format: 'online' } as const
    const matched = filterOpportunities([first, unapproved, otherFormat], {
      ...EMPTY_OPPORTUNITY_FILTER, formats: ['in_person'],
    }, new Date('2026-12-24T12:00:00Z'))
    expect(groupSessions(matched)).toEqual([[first]])
  })
})
