import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UtscBundle } from '../src/data/types'
import { WeeklySession } from '../src/features/weekly/WeeklyFeed'
import { Weekly } from '../src/features/weekly/HomeWeekly'
import { EventUpdatesPage } from '../src/features/weekly/EventUpdatesPage'
import { TYPE_LABELS, TOPIC_LABELS } from '../src/features/weekly/eventUpdates'
import { eventCopy } from '../src/features/weekly/eventCopy'
import { eventKey } from '../src/features/weekly/eventPreferences'
import { LoginEventUpdates } from '../src/features/weekly/LoginEventUpdates'
import type { Lang } from '../src/i18n/lang'
import en, { type TxKey } from '../src/i18n/en'
import fr from '../src/i18n/fr'
import zh from '../src/i18n/zh'

const test = vi.hoisted(() => ({
  lang: 'en' as Lang, load: vi.fn(), reviews: undefined as undefined | Record<string, string>,
}))
vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ lang: test.lang, t: (k: TxKey) => ({ en, zh, fr })[test.lang][k] }),
}))
vi.mock('../src/data/DataVersionContext', () => ({
  useDataVersion: () => ({ config: {
    mode: 'published', marketBundlePath: '/market-data', opportunitiesBundlePath: '/activity-data',
    opportunityReviews: test.reviews,
  } }),
}))
vi.mock('../src/features/market/useMarketBundle', () => ({ useMarketBundle: test.load }))

const sample = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8')) as UtscBundle
const activity = {
  ...sample.opportunities[0], opportunity_id: 'one', title: 'Synthetic community workshop',
  source_url: 'https://utsc.utoronto.ca/event', registration_url: 'https://utsc.utoronto.ca/join',
  eligibility_note: 'Eligibility: Open to students', activity_type_ids: ['workshop'], topic_ids: ['community'],
}
const bundle = { ...sample, opportunities: [activity, { ...activity, opportunity_id: 'two', title: 'Unreviewed event' }] }
const saved = new Map<string, string>()
function page(userId?: string) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/weekly'] },
    createElement(WeeklySession, { userId, children: createElement(EventUpdatesPage, {}) })))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-29T12:00Z'))
  saved.clear()
  vi.stubGlobal('localStorage', { getItem: (key: string) => saved.get(key) ?? null })
  test.lang = 'en'
  test.reviews = { one: 'human_approved', two: 'auto_candidate' }
  test.load.mockClear()
  test.load.mockReturnValue({ phase: { phase: 'ok', bundle }, reload: vi.fn() })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('activity weekly', () => {
  it.each(['en', 'zh', 'fr'] as const)('shows the real event-only controls with a twice-weekly schedule in %s', lang => {
    test.lang = lang
    const html = page()
    const visible = html.replace(/<[^>]+>/g, ' ').replaceAll('&amp;', '&').replaceAll('&#x27;', "'")
    expect(test.load).toHaveBeenCalledWith('/activity-data')
    expect(visible).toContain(({ en, zh, fr })[lang]['weekly.monday'])
    expect(visible).toContain(({ en, zh, fr })[lang]['weekly.thursday'])
    expect(html).not.toContain('event-soon')
    expect(visible).toContain(activity.title)
    expect(visible).not.toContain('Unreviewed event')
    expect(visible).toContain('Open to students')
    expect(visible).toContain(eventCopy[lang].guest)
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(15)
    for (const item of [...Object.values(TOPIC_LABELS), ...Object.values(TYPE_LABELS)]) expect(visible).toContain(item[lang])
    expect(html).toContain('href="' + activity.registration_url + '"')
    expect(html).toContain('href="' + activity.source_url + '"')
    expect(html).not.toMatch(/iframe|[\/]digest|[\/]market|[\/]account|[\/]me[\/]email|role="switch"|weekly-enabled|weekly-language|Career Navigator Weekly/)
  })

  it('shows the ten earliest approved event groups on the home page, including beyond this week', () => {
    const opportunities = Array.from({ length: 13 }, (_, index) => {
      const day = String(20 - index).padStart(2, '0')
      return { ...activity, opportunity_id: 'day' + day, title: 'Activity ' + day,
        start_precision: 'date', start_date: '2027-01-' + day, start_at: null,
        end_precision: 'unknown', end_date: null, end_at: null, deadline_precision: 'unknown', deadline_at: null }
    })
    test.reviews = Object.fromEntries(opportunities.slice(0, 12).map(item => [item.opportunity_id, 'human_approved']))
    test.load.mockReturnValue({ phase: { phase: 'ok', bundle: { ...bundle, opportunities } } })
    const html = renderToStaticMarkup(createElement(MemoryRouter, {},
      createElement(WeeklySession, { children: createElement(Weekly) })))
    expect(html.match(/Activity \d+/g)).toEqual(Array.from({ length: 10 }, (_, i) => 'Activity ' + String(i + 9).padStart(2, '0')))
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('href="/weekly"')
  })

  it('uses account tags only for the active identity and still offers filters with zero results', () => {
    saved.set(eventKey('a', 'filter'), JSON.stringify({ types: ['research'], topics: ['finance'] }))
    saved.set(eventKey('a', 'notify'), 'false')
    const filtered = page('a')
    expect(filtered).not.toContain(activity.title)
    expect(filtered).toContain(eventCopy.en.none)
    expect(filtered.match(/aria-pressed="true"/g)).toHaveLength(2)
    expect(filtered).toMatch(/role="switch"/)
    expect(filtered).not.toMatch(/checked=""/)
    expect(page('ab')).toContain(activity.title)
    expect(page()).toContain(activity.title)
  })

  it('does not show unreviewed content or expose stale controls on a failed bundle', () => {
    test.reviews = undefined
    expect(page()).toContain(eventCopy.en.unavailable)
    expect(page()).not.toContain(activity.title)
    test.reviews = { one: 'human_approved' }
    test.load.mockReturnValue({ phase: { phase: 'rejected', issues: [] }, reload: vi.fn() })
    expect(page()).toContain(en['sample.retry'])
    expect(page()).not.toContain(activity.title)
  })

  it('keeps outdated and partial published data off the page', () => {
    test.load.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: { stale: true } })
    expect(page()).toContain(eventCopy.en.unavailable)
    expect(page()).not.toContain(activity.title)
    const partial = { ...bundle, manifest: { ...bundle.manifest, run_status: 'partial' } }
    test.load.mockReturnValue({ phase: { phase: 'ok', bundle: partial }, stale: { stale: false } })
    expect(page()).toContain(eventCopy.en.unavailable)
    expect(page()).not.toContain(activity.title)
  })

  it('does not load updates during a password reset or account callback', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/account'] },
      createElement(LoginEventUpdates, { userId: 'a', skip: true })))
    expect(html).toBe('')
    expect(test.load).not.toHaveBeenCalled()
  })

  it.each(['/planner', '/planner/', '/me/email', '/weekly', '/weekly/', '/digest'])('does not fetch an unsolicited notice when opening %s', path => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] },
      createElement(LoginEventUpdates, { userId: 'a' })))
    expect(html).toBe('')
    expect(test.load).not.toHaveBeenCalled()
  })

  it('defers loading when muted, and uses the opportunity source at a regular sign-in', () => {
    const render = () => renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/account'] },
      createElement(LoginEventUpdates, { userId: 'a' })))
    saved.set(eventKey('a', 'notify'), 'false')
    render()
    expect(test.load).not.toHaveBeenCalled()
    saved.delete(eventKey('a', 'notify'))
    render()
    expect(test.load).toHaveBeenCalledWith('/activity-data')
  })
})
