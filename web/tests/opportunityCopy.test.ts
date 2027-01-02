import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { Opportunity, Organizer, UtscBundle } from '../src/data/types'
import { OpportunityCard } from '../src/features/opportunities/OpportunityCard'
import { EMPTY_OPPORTUNITY_FILTER, filterOpportunities } from '../src/features/opportunities/criteria'
import { opportunityEligibilityNote, organizerDisplayName, organizerSearchName } from '../src/features/opportunities/opportunityCopy'
import { EventRow } from '../src/features/weekly/EventRow'
import { eventUpdates } from '../src/features/weekly/eventUpdates'
import type { Lang } from '../src/i18n/lang'

const locale = vi.hoisted(() => ({ lang: 'en' as Lang }))
vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => locale }))
vi.mock('../src/data/DataVersionContext', () => ({ useDataVersion: () => ({ config: { mode: 'demo' } }) }))

const fixture: UtscBundle = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8'))
const now = new Date('2027-01-01T12:00:00Z')
const event = { ...fixture.opportunities[0], source_url: 'https://utsc.utoronto.ca/synthetic-event' }
const organizer: Organizer = {
  organizer_id: 'aceutsc', name: 'ACE UTSC（原 DECA UTSC）', username: 'aceutsc',
  profile_url: 'https://www.instagram.com/aceutsc/', enabled: true, priority: 16, last_verified_at: null,
}

function opportunityMarkup(item: Opportunity, organizers: Organizer[] = []) {
  return renderToStaticMarkup(createElement(OpportunityCard, {
    sessions: [item], now, organizers: new Map(organizers.map(entry => [entry.organizer_id, entry])),
    skillNames: new Map(), showFavorite: false,
  }))
}

function weeklyMarkup(item: Opportunity, organizers: Organizer[] = []) {
  const { groups } = eventUpdates({ ...fixture, opportunities: [item], organizers }, undefined, now)
  return renderToStaticMarkup(createElement(EventRow, { sessions: groups[0] }))
}

it('finds ACE events by the displayed name and by previously saved searches', () => {
  const item = { ...event, organizer_id: organizer.organizer_id }
  const names = new Map([[organizer.organizer_id, organizerSearchName(organizer.organizer_id, organizer.name)]])
  for (const q of [organizer.name, 'ACE UTSC (formerly DECA UTSC)']) {
    expect(filterOpportunities([item], { ...EMPTY_OPPORTUNITY_FILTER, q }, now, names)).toEqual([item])
  }
})

it.each(['zh', 'en', 'fr'] as const)('shows the same ACE UTSC organizer name in %s', lang => {
  locale.lang = lang
  const item = { ...event, organizer_id: organizer.organizer_id }
  const expected = 'ACE UTSC (formerly DECA UTSC)'
  const card = opportunityMarkup(item, [organizer])
  expect(card).toContain(`href="${organizer.profile_url}" target="_blank" rel="noreferrer">${expected}</a>`)
  expect(weeklyMarkup(item, [organizer])).toContain(expected)
  expect(organizer.name).toBe('ACE UTSC（原 DECA UTSC）')
})

it.each([
  {
    opportunity_id: 'club_cbdd3ef7e897cc2d',
    title: 'In The Field with CBC on February 3',
    intro: 'To take part, you must attend one preparation session beforehand:',
    sessions: 'Wed, Jan 13, 2:00 PM in IA4180, or Mon, Jan 18, 2:00 PM (virtual).',
  },
  {
    opportunity_id: 'club_47bb83688489ceac',
    title: 'In The Field with TAIBU Community Health Centre on February 11',
    intro: 'To be eligible to participate, you must attend one of the following orientation sessions:',
    sessions: 'Tue, Jan 19, 2:00 PM in IA4180, or Thu, Jan 21, 2:00 PM (virtual).',
  },
])('preserves all preparation sessions for $title while omitting the repeated introduction', ({ opportunity_id, title, intro, sessions }) => {
  const expected = `Open to students who first attend one preparation session: ${sessions}`
  const note = `${intro}\n${expected}`
  const item = { ...event, opportunity_id, title, eligibility_note: note }
  for (const markup of [opportunityMarkup(item), weeklyMarkup(item)]) {
    expect(markup).toContain(expected)
    expect(markup).not.toContain(intro)
  }
  expect(item.eligibility_note).toBe(note)
  expect(opportunityEligibilityNote({ ...item, opportunity_id: 'another-event' })).toBe(note)
  const laterRevision = `${intro}\nBring your student ID to the session.`
  expect(opportunityEligibilityNote({ ...item, eligibility_note: laterRevision })).toBe(laterRevision)
})

it('keeps other organizer display names and suppresses missing names and raw IDs', () => {
  expect(organizerDisplayName('utscaacc', ' Arts and Culture Club ')).toBe('Arts and Culture Club')
  expect(organizerDisplayName('utscaacc', 'utscaacc')).toBeNull()
  expect(organizerDisplayName('aceutsc')).toBeNull()
})
