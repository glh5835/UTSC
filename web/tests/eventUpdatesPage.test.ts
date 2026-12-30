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
import type { EditionManifest } from '../src/features/weekly/eventEdition'
import en, { type TxKey } from '../src/i18n/en'
import fr from '../src/i18n/fr'
import zh from '../src/i18n/zh'

const test = vi.hoisted(() => ({
  lang: 'en' as Lang, load: vi.fn(), reviews: undefined as undefined | Record<string, string>,
  admitted: ['one'] as string[], manifestAvailable: true, receiptStatus:'current',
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
vi.mock('../src/features/weekly/useEditionManifest', () => ({
  useEditionManifest: () => ({
    now: new Date(), id: '2026-12-28', phase: test.manifestAvailable ? 'ok' : 'unavailable',
    reload: vi.fn(), receiptStatus:test.receiptStatus, refreshPage: vi.fn(), manifest: test.manifestAvailable ? {
      schema_version: 1, target: 'staging', edition_id: '2026-12-28', cutoff_at: '2026-12-28T05:00:00Z',
      previous_edition_id: null, bootstrap: true, source_code_commit:'1'.repeat(40),
      source_pin: {datasetVersion:'2.0.1',contractCommit:'2'.repeat(40),archiveSha256:'3'.repeat(64),
        bundleSha256:'4'.repeat(64),inventorySha256:'5'.repeat(64)},
      members: test.admitted.map(opportunity_id=>({opportunity_id,first_admitted_edition:null,
        first_published_at:null,evidence_available_at:null})),
    } satisfies EditionManifest : null,
  }),
}))

const sample = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8')) as UtscBundle
const activity = {
  ...sample.opportunities[0], opportunity_id: 'one', title: 'Synthetic community workshop', first_published_at: '2026-12-20T00:00:00Z',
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
  test.admitted = ['one']
  test.manifestAvailable = true
  test.receiptStatus = 'current'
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

  it('shows ten edition-eligible recommendations excluding the three recent groups and links to settings and live opportunities', () => {
    const opportunities = Array.from({ length: 15 }, (_, index) => {
      const day = String(20 - index).padStart(2, '0')
      return { ...activity, opportunity_id: 'day' + day, title: 'Activity ' + day,
        start_precision: 'date', start_date: '2027-01-' + day, start_at: null,
        end_precision: 'unknown', end_date: null, end_at: null, deadline_precision: 'unknown', deadline_at: null }
    })
    test.admitted = opportunities.map(item=>item.opportunity_id)
    test.reviews = Object.fromEntries(opportunities.slice(0, 14).map(item => [item.opportunity_id, 'human_approved']))
    test.load.mockReturnValue({ phase: { phase: 'ok', bundle: { ...bundle, opportunities } } })
    const html = renderToStaticMarkup(createElement(MemoryRouter, {},
      createElement(WeeklySession, { children: createElement(Weekly, {recentSeriesIds:['event:day07','event:day08','event:day09']}) })))
    const titles = html.match(/Activity \d+/g) ?? []
    expect(titles).toHaveLength(10)
    expect(titles).not.toContain('Activity 07')
    expect(titles).not.toContain('Activity 08')
    expect(titles).not.toContain('Activity 09')
    expect(titles).not.toContain('Activity 06')
    expect(html).not.toContain('aria-haspopup="dialog"')
    expect(html).toContain('href="/weekly"')
    expect(html).toContain('href="/opportunities"')
  })

  it('excludes unadmitted live events from the settings preview as well as the homepage', () => {
    const opportunities = [activity, {...activity, opportunity_id:'new', title:'Too soon', first_published_at:'2026-12-29T10:00:00Z'},
      {...activity, opportunity_id:'unknown', title:'Unknown date', first_published_at:null}]
    test.reviews = {one:'human_approved',new:'human_approved',unknown:'human_approved'}
    test.load.mockReturnValue({phase:{phase:'ok',bundle:{...bundle,opportunities}}})
    const html = page()
    expect(html).toContain(activity.title)
    expect(html).not.toContain('Too soon')
    expect(html).not.toContain('Unknown date')
    expect(html).toContain(eventCopy.en.editionExcluded)
    expect(html).toContain(eventCopy.en.editionHelp)
  })
  it('reports unavailable with live Opportunities entry if the sealed route is absent', () => {
    test.manifestAvailable = false
    const html = page()
    expect(html).toContain(eventCopy.en.unavailable)
    expect(html).toContain('href="/opportunities"')
    expect(html).not.toContain(activity.title)
  })

  it('suppresses old data and offers deliberate page reload when a different live pin deploys', () => {
    test.receiptStatus = 'outdated'
    const html = page()
    expect(html).toContain(eventCopy.en.refreshNeeded)
    expect(html).toContain(eventCopy.en.refreshPage)
    expect(html).not.toContain(activity.title)
  })

  it('does not claim unverified browser preferences as synchronized on initial render', () => {
    saved.set(eventKey('a', 'filter'), JSON.stringify({ types: ['research'], topics: ['finance'] }))
    saved.set(eventKey('a', 'notify'), 'false')
    const filtered = page('a')
    expect(filtered).toContain('Loading account event settings')
    expect(filtered).not.toContain('role="switch"')
    expect(filtered).not.toContain('aria-pressed="true"')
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

  it('does not evaluate login notices before verified account settings load', () => {
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/account'] },
      createElement(WeeklySession, { userId:'a', children:createElement(LoginEventUpdates, {userId:'a'}) })))
    expect(html).toBe('')
    expect(test.load).not.toHaveBeenCalled()
  })
})
