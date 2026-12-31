import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { UtscBundle } from '../src/data/types'
import { FavoritesContext, type FavoritesContextValue } from '../src/features/favorites/FavoritesContext'
import { OpportunityCard } from '../src/features/opportunities/OpportunityCard'
import { createCalendar } from '../src/lib/calendar'

vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en', t: (key: string) => key }) }))
vi.mock('../src/data/DataVersionContext', () => ({ useDataVersion: () => ({ config: { mode: 'demo' } }) }))

it('keeps independent saved states and calendar eligibility inside one activity card', () => {
  const bundle: UtscBundle = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8'))
  const now = new Date('2026-12-24T17:00:00Z')
  const first = { ...bundle.opportunities[0], opportunity_id: 'club_session_first', source_post_id: 'same_post' }
  const second = { ...first, opportunity_id: 'club_session_second', start_at: '2027-03-15T16:00:00Z',
    end_at: '2027-03-15T18:00:00Z', start_date: '2027-03-15', end_date: '2027-03-15' }
  const value: FavoritesContextValue = {
    configured: true, userId: 'viewer', busy: null, error: '', reload: vi.fn(), toggle: vi.fn(),
    phase: { kind: 'ready', items: [{ target_type: 'opportunity', target_id: second.opportunity_id, created_at: now.toISOString() }] },
  }
  const html = renderToStaticMarkup(createElement(FavoritesContext.Provider, { value },
    createElement(OpportunityCard, {
      sessions: [first, { ...second, change_pending: true }], now, organizers: new Map(), skillNames: new Map(),
    })))
  expect(html.match(/<article\b/g)).toHaveLength(1)
  expect(html).toContain('<details class="opportunity-session-disclosure">')
  expect(html).toContain('Show all 2 sessions')
  expect(html.match(/class="opportunity-next-session"/g)).toHaveLength(1)
  expect(html.match(/aria-pressed="(true|false)"/g)).toEqual(['aria-pressed="false"', 'aria-pressed="true"'])
  const calendars = [...html.matchAll(/<button([^>]*)>[^<]*\.ics[^<]*<\/button>/g)]
  expect(calendars.map(match => match[1].includes('disabled'))).toEqual([false, true])
  for (const session of [first, second]) {
    expect(createCalendar(session, now)).toContain('UID:' + session.opportunity_id + '@utsc-career-navigator')
  }
})
