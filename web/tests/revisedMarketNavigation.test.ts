import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { UtscBundle } from '../src/data/types'
import en from '../src/i18n/en'
import zh from '../src/i18n/zh'
import fr from '../src/i18n/fr'
import type { TxKey } from '../src/i18n/en'
import { EMPTY_FILTER, type MarketFilter } from '../src/features/market/criteria'
import { currentMarketView, marketParams, marketViews, usesDefaultRange } from '../src/features/market/marketViews'
import { viewFilter } from '../src/features/market/marketHistory'
import { computeMarketOverview } from '../src/features/market/stats'
import { MarketNav } from '../src/features/market/MarketNav'
import { MarketPage, MarketReport } from '../src/features/market/MarketPage'
import { OfficialView } from '../src/features/market/OfficialMarket'
import officialData from '../src/data/official_market.json'

const mock = vi.hoisted(() => ({ lang: 'en' as 'en' | 'zh' | 'fr', load: vi.fn(), showSources: false }))
const dictionaries = { en, zh, fr }
vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    lang: mock.lang,
    t: (key: TxKey, values?: Record<string, string | number>) => {
      let text: string = dictionaries[mock.lang][key] ?? key
      for (const [name, value] of Object.entries(values ?? {})) text = text.replaceAll('{' + name + '}', String(value))
      return text
    },
  }),
}))
vi.mock('../src/data/DataVersionContext', () => ({
  useDataVersion: () => ({ config: { mode: 'demo', synthetic: true } }),
}))
vi.mock('../src/features/market/useMarketBundle', async importOriginal => ({
  ...await importOriginal<typeof import('../src/features/market/useMarketBundle')>(), useMarketBundle: mock.load,
}))
vi.mock('../src/components/Surface', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/components/Surface')>()
  return {
    ...actual,
    ReadMore: (props: Parameters<typeof actual.ReadMore>[0]) => mock.showSources
      ? createElement('section', { 'data-source-panel': true }, props.children)
      : createElement(actual.ReadMore, props),
  }
})
const bundle: UtscBundle = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8'))
const renderPage = (url: string) => renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [url] }, createElement(MarketPage)))
const report = (view: typeof marketViews[number], filter: MarketFilter = EMPTY_FILTER) =>
  renderToStaticMarkup(createElement(MemoryRouter, {}, createElement(MarketReport, {
    bundle, overview: computeMarketOverview(bundle, filter), filter, view, params: new URLSearchParams('dataset=archive'),
  })))

describe('revised market navigation', () => {
  it('puts official trends first and preserves legacy sample URLs', () => {
    expect(marketViews).toEqual(['official', 'roles', 'technical', 'soft'])
    expect(currentMarketView(new URLSearchParams(), EMPTY_FILTER)).toBe('official')
    for (const query of ['from=2026-12-20&to=2026-12-26','dates=all','dataset=history','area=toronto_gta','level=intern']) {
      const params = new URLSearchParams(query)
      expect(currentMarketView(params, viewFilter(params, null))).toBe('roles')
    }
    for (const view of marketViews) {
      const params = new URLSearchParams('role=data_analyst&view=' + view)
      expect(currentMarketView(params, viewFilter(params, null))).toBe(view)
    }
    for (const old of ['pairs', 'monthly', 'unknown']) {
      expect(currentMarketView(new URLSearchParams({ view: old }), EMPTY_FILTER)).toBe('roles')
    }
    const oldRole = new URLSearchParams('view=pairs&role=data_analyst')
    expect(currentMarketView(oldRole, viewFilter(oldRole, null))).toBe('technical')
    expect(currentMarketView(new URLSearchParams('role=data_analyst'), viewFilter(oldRole, null))).toBe('technical')
  })

  it('preserves explicit dates, role, area, dataset and rolling default on transitions', () => {
    const params = new URLSearchParams('view=monthly&role=data_analyst&area=toronto_gta&dataset=history&from=2026-09-01&to=2026-10-31')
    const updated = marketParams(params, 'official')
    expect(updated.get('view')).toBe('official')
    for (const field of ['role', 'area', 'dataset', 'from', 'to']) expect(updated.get(field)).toBe(params.get(field))
    const rolling = new URLSearchParams('dataset=history')
    const previous = viewFilter(rolling, '2026-12-25')
    const next = marketParams(rolling, 'technical', { ...previous, roles: ['data_analyst'] }, previous)
    expect(usesDefaultRange(next)).toBe(true)
    expect(next.get('dataset')).toBe('history')
    expect(usesDefaultRange(marketParams(rolling, 'soft', EMPTY_FILTER, previous))).toBe(false)
  })

  it.each(['en', 'zh', 'fr'] as const)('renders four translated icon links and current tab in %s', lang => {
    mock.lang = lang
    const params = new URLSearchParams('role=data_analyst&view=official')
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/market?' + params] },
      createElement(MarketNav, { view: 'official', params })))
    expect(html.match(/<a /g)).toHaveLength(4)
    expect(html.match(/<svg /g)).toHaveLength(4)
    expect(html.match(/href="[^"]+"/g)?.[0]).toContain('view=official')
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    for (const view of marketViews) expect(html).toContain('role=data_analyst&amp;view=' + view)
    expect(html).not.toContain('view=pairs')
    expect(html).not.toContain('view=monthly')
  })

  it('mounts real market role and skill reports and never mounts removed reports', () => {
    mock.lang = 'en'
    mock.load.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: null, reload: vi.fn() })
    for (const view of ['roles', 'technical', 'soft', 'pairs', 'monthly']) {
      const html = renderPage('/market?view=' + view)
      expect(html).toContain('market-sections')
      expect(html).not.toContain('class="panel mc-pairs"')
      expect(html).not.toContain('class="panel market-months"')
      expect(html).toContain('class="market-official"')
    }
    const overview = computeMarketOverview(bundle, EMPTY_FILTER)
    for (const row of overview.roleDistribution.filter(row => row.count))
      expect(report('roles')).toContain(row.d + '/' + row.count)
    for (const view of ['technical', 'soft'] as const)
      for (const row of overview.stats[view].filter(row => row.n > 0))
        expect(report(view)).toContain(row.n + '/' + overview.stats.d)
  })

  it('keeps essential definitions and exclusions available in Sources without adding them to the compact report', () => {
    mock.lang = 'en'
    mock.load.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: null, reload: vi.fn() })
    const url = '/market?view=roles&role=data_analyst'
    const closed = renderPage(url)
    expect(closed).not.toContain(en['market.scopeNote'])
    expect(closed).not.toContain(en['market.roleDistributionNote'])
    try {
      mock.showSources = true
      const opened = renderPage(url)
      expect(opened).toContain('data-source-panel="true"')
      expect(opened).toContain('>' + en['market.scopeNote'] + '</p>')
      expect(opened).toContain('>' + en['market.roleDistributionNote'] + '</p>')
      expect(opened).toContain('>' + en['market.metricsNote'] + '</p>')
      expect(opened).toContain(en['market.exclusionsNote'].split('{')[0])
      expect(opened).not.toMatch(/<p class="note" hidden[^>]*>[^<]*(?:scope|excluded|distribution)/i)
      expect(opened).not.toContain('class="panel market-months"')
      expect(opened).not.toContain('class="panel mc-pairs"')
    } finally { mock.showSources = false }
  })

  it('preserves standalone official trends provenance and keeps compact panel source dates visible', () => {
    mock.lang = 'en'
    const occupation = officialData.occupations.find(row => row.major_note_en)!
    const props = { noc: occupation.noc_2021, region: 'Canada', trends: true, setNoc: vi.fn(), setRegion: vi.fn() }
    const defaultHtml = renderToStaticMarkup(createElement(OfficialView, props))
    const panelHtml = renderToStaticMarkup(createElement(OfficialView, { ...props, asPanel: true }))
    expect(defaultHtml).toContain('Official statistics')
    expect(defaultHtml).toContain('NOC 2021 occupations are independent of the job posting sample and its filters below.')
    expect(defaultHtml).toContain('Due to reclassification, the series starts in')
    expect(renderToStaticMarkup(createElement(OfficialView, { ...props, trends: false }))).toContain(occupation.major_note_en)
    expect(defaultHtml).toContain('Job postings collected by this site')
    expect(defaultHtml).not.toContain('hidden=""')
    expect(defaultHtml).toMatch(/<small class="note"><a href="[^"]+">.*?<\/a> · [^<]+<\/small>/)
    expect(panelHtml).not.toContain('Job postings collected by this site')
    expect(panelHtml).toContain('NOC 2021 occupations are independent of the job posting sample and its filters.')
    expect(renderToStaticMarkup(createElement(OfficialView, { ...props, trends: false, asPanel: true }))).toContain(occupation.major_note_en)
    expect(panelHtml.match(/<small class="note"><a href="[^"]+">.*?<\/a> · [^<]+<\/small>/g)).toEqual(
      defaultHtml.match(/<small class="note"><a href="[^"]+">.*?<\/a> · [^<]+<\/small>/g))
    const source = readFileSync(new URL('../src/features/market/OfficialMarket.tsx', import.meta.url), 'utf8')
    expect(source).not.toContain('useResultMotion')
  })

  it('shows genuine official quarterly data independently of sample availability', () => {
    mock.lang = 'en'
    for (const phase of [{ phase: 'ok', bundle }, { phase: 'loading' }, { phase: 'error' },
      { phase: 'ok', bundle: { ...bundle, manifest: { ...bundle.manifest, run_status: 'failed' } } }]) {
      mock.load.mockReturnValue({ phase, stale: null, reload: vi.fn() })
      for (const url of ['/market','/market?view=official&role=data_analyst&from=2026-09-01']) {
        const html = renderPage(url)
        expect(html).toContain('Official statistics · Quarterly vacancies')
        expect(html).toContain('Statistics Canada · 14-10-0443-01')
        expect(html).toContain('class="monthly-bars"')
        expect(html).toContain('2024-Q1')
        expect(html).toContain('2026-Q3')
        expect(html).toContain('class="market-official"')
        expect(html).not.toContain('Job postings collected by this site')
        expect(html).not.toContain('class="market-skills"')
        expect(html).not.toContain('class="market-filter-summary"')
        expect(html).not.toContain('class="state state-loading"')
        expect(html).not.toContain(en['market.failedRefusal'])
      }
    }
    mock.load.mockReturnValue({ phase: { phase: 'loading' }, stale: null, reload: vi.fn() })
    expect(renderPage('/market?view=roles')).toContain('class="state state-loading"')
    mock.load.mockReturnValue({ phase: { phase: 'ok', bundle: { ...bundle, manifest: { ...bundle.manifest, run_status: 'failed' } } }, stale: null, reload: vi.fn() })
    expect(renderPage('/market?view=roles')).toContain(en['market.failedRefusal'])
    const css = readFileSync(new URL('../src/features/market/marketOverview.css', import.meta.url), 'utf8')
    expect(css).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))')
    expect(css).toContain('.market-sections a[aria-current]')
  })

  it('removes redundant global history links but retains the original deep-link page and header', () => {
    for (const file of ['components/Layout.tsx','components/PublicLayout.tsx','features/overview/Market.tsx']) {
      const text = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
      expect(text).not.toMatch(/to[=:]\s*['\"]\/trends['\"]/)
    }
    const pocket = readFileSync(new URL('../src/components/Pocket.tsx', import.meta.url), 'utf8')
    expect(pocket.match(/const quick = [^\n]+/)?.[0]).not.toContain('trends')
    expect(pocket).toContain("trends ? t('nav.trends')")
    for (const file of ['App.tsx','PublicApp.tsx']) {
      const text = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
      expect(text).toContain('<Route path="/trends" element={<TrendsPage />} />')
      expect(text).toContain('<Navigate to="/market?view=roles" replace />')
    }
  })
})
