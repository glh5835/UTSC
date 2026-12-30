import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { EventRow } from '../src/features/weekly/EventRow'
import { eventCopy } from '../src/features/weekly/eventCopy'
import { isNoticeDeadlineSoon, sortNoticeGroups, type EventUpdate } from '../src/features/weekly/eventUpdates'
import en from '../src/i18n/en'
import fr from '../src/i18n/fr'
import zh from '../src/i18n/zh'
import type { Lang } from '../src/i18n/lang'

const context = vi.hoisted(() => ({ lang: 'en' as Lang }))
vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => context }))

function event(id: string, deadline: string | null = null, options: Partial<EventUpdate> = {}): EventUpdate {
  return { id, revisionKey: id + ':1', title: id, start: '2027-01-10', end: null, deadline,
    timezone: 'America/Toronto', registrationUrl: null, sourceUrl: 'https://example.org/event',
    types: [], topics: [], location: null, organizer: null, eligibility: null, ...options }
}

describe('deadline order belongs only to already-matching notice revisions', () => {
  const now = new Date('2027-01-03T15:00:00Z')
  it('puts upcoming explicit deadlines first; remaining sessions keep their start order', () => {
    const input = [[event('unknown')], [event('distant', '2027-02-04')], [event('soon', '2027-01-06')],
      [event('expired', '2027-01-02')], [event('sooner', '2027-01-04')]]
    expect(sortNoticeGroups(input, now).map(g => g[0].id)).toEqual(['sooner', 'soon', 'unknown', 'distant', 'expired'])
    expect(input.map(g => g[0].id)).toEqual(['unknown', 'distant', 'soon', 'expired', 'sooner'])
    expect(sortNoticeGroups([], now)).toEqual([])
  })

  it('shows the urgent session from a group without changing the source or unrelated ties', () => {
    const one = event('regular'), two = event('urgent', '2027-01-05')
    const newer = event('later', '2027-01-05')
    const input = [[one, two], [newer]]
    expect(sortNoticeGroups(input, now)).toEqual([[two, one], [newer]])
    expect(input).toEqual([[one, two], [newer]])
  })

  it('uses the first still-unseen session, not the former position of a partly seen series', () => {
    const late = event('remaining session', null, { start: '2027-01-20' })
    const early = event('earlier session', null, { start: '2027-01-10' })
    expect(sortNoticeGroups([[late], [early]], now)).toEqual([[early], [late]])
  })

  it('limits the priority window to the next 168 hours, inclusive at the far end', () => {
    expect(isNoticeDeadlineSoon(event('first', '2027-01-03T15:00Z'), now)).toBe(false)
    expect(isNoticeDeadlineSoon(event('edge', '2027-01-10T15:00Z'), now)).toBe(true)
    expect(isNoticeDeadlineSoon(event('later', '2027-01-10T15:01Z'), now)).toBe(false)
    expect(isNoticeDeadlineSoon(event('unknown'), now)).toBe(false)
  })

  it.each([
    ['America/Toronto', '2027-03-14', '2027-03-15T03:59:59Z', '2027-03-15T04:00:00Z'],
    ['America/Toronto', '2027-11-07', '2027-11-08T04:59:59Z', '2027-11-08T05:00:00Z'],
    ['Asia/Kathmandu', '2027-01-04', '2027-01-04T18:14:59Z', '2027-01-04T18:15:00Z'],
  ])('includes the final minute of the date in the source zone %s', (timezone, deadline, before, after) => {
    const item = event('date', deadline, { timezone })
    expect(isNoticeDeadlineSoon(item, new Date(before))).toBe(true)
    expect(isNoticeDeadlineSoon(item, new Date(after))).toBe(false)
  })
})

describe('the compact notice describes exactly what the reviewed source says', () => {
  it.each(['en', 'fr', 'zh'] as const)('retains real qualification and waitlist wording without promising a place (%s)', lang => {
    context.lang = lang
    const item = event('Example AI case competition (Waitlist)', null, { eligibility: 'Management Co-op only',
      registrationUrl: 'https://example.org/waitlist' })
    const html = renderToStaticMarkup(createElement(EventRow, { sessions: [item], compact: true, notice: true }))
    expect(html).toContain(item.title)
    expect(html).toContain('Management Co-op only')
    expect(html).toContain(eventCopy[lang].eligibility)
    expect(html).toContain(eventCopy[lang].register)
    expect(html).toContain(eventCopy[lang].source)
    expect(html).toContain('href="https://example.org/waitlist"')
    expect(html).toContain('href="https://example.org/event"')
    expect(html).not.toContain('event-deadline')
    const regular = renderToStaticMarkup(createElement(EventRow, { sessions: [event('No status published')], compact: true, notice: true }))
    expect(regular).not.toContain(eventCopy[lang].register)
    expect(regular).not.toContain('event-eligibility')
    expect(regular).not.toMatch(/waitlist|候补|liste d.attente/i)
    expect(regular).toContain(eventCopy[lang].source)
    expect(({ en, fr, zh })[lang]['my.weekly']).toBe(({ en: 'Upcoming events', zh: '近期活动', fr: 'Activités à venir' })[lang])
    expect(eventCopy[lang].confirmBatchHint).toBeTruthy()
  })
})
