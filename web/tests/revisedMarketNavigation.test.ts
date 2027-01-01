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
import { CANONICAL_ROLE_IDS, EMPTY_FILTER, isSearchedRole, RETIRED_ROLE_IDS, roleOptions, type MarketFilter } from '../src/features/market/criteria'
import { comparisonParams, comparisonSelection, currentMarketView, legacyMarketDestination, marketParams, marketViews, type MarketView } from '../src/features/market/marketViews'
import { usesDefaultRange, viewFilter } from '../src/features/market/marketHistory'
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
const report = (view: MarketView, filter: MarketFilter = EMPTY_FILTER) =>
  renderToStaticMarkup(createElement(MemoryRouter, {}, createElement(MarketReport, {
    bundle, overview: computeMarketOverview(bundle, filter), filter, view, params: new URLSearchParams('dataset=archive'),
  })))

describe('revised market navigation', () => {
  it('puts official trends first and preserves legacy sample URLs', () => {
    expect(marketViews).toEqual(['official', 'compare', 'technical', 'soft'])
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
    const explicit = marketParams(rolling, 'technical', { ...previous, useFirstSeenForUnknown: false }, previous)
    expect(explicit.get('from')).toBe('2026-06-25')
    expect(explicit.get('to')).toBe('2026-12-25')
    expect(viewFilter(explicit, '2026-12-25').useFirstSeenForUnknown).toBeUndefined()
  })

  it('keeps empty comparison distinct from role filters and preserves shared context', () => {
    const params = new URLSearchParams('view=compare&compare=&role=data_analyst&dataset=valid&dates=all&area=toronto_gta')
    expect(comparisonSelection(params, ['data_analyst'])).toEqual([])
    expect(comparisonSelection(new URLSearchParams(), ['data_analyst'])).toEqual(['data_analyst'])
    expect(comparisonSelection(new URLSearchParams('compare=bad,data_analyst,data_analyst'), [])).toEqual(['data_analyst'])
    const change = comparisonParams(params, 'compare', ['bi_analyst'], { ...EMPTY_FILTER, roles: ['bi_analyst'] })
    expect(change.get('compare')).toBe('bi_analyst')
    expect(change.get('role')).toBe('data_analyst')
    expect(change.get('dataset')).toBe('valid')
    expect(change.get('dates')).toBe('all')
    const tech = marketParams(params, 'technical', { ...EMPTY_FILTER, roles: ['bi_analyst'] })
    expect(tech.get('compare')).toBe('')
    expect(tech.get('role')).toBe('bi_analyst')
    expect(legacyMarketDestination('?compare=&dataset=valid&dates=all', 'compare'))
      .toBe('/market?compare=&dataset=valid&dates=all&view=compare')
    expect(legacyMarketDestination('?from=2026-12-01', 'roles')).toBe('/market?from=2026-12-01&view=roles')
    const rolling = new URLSearchParams('view=compare&dataset=demo&role=data_analyst')
    const previous = viewFilter(rolling, '2026-12-25')
    const implicit = comparisonParams(rolling, 'compare', [], { ...previous, roles: [] }, previous)
    expect(usesDefaultRange(implicit)).toBe(true)
    expect(implicit.get('compare')).toBe('')
    expect(implicit.get('role')).toBe('data_analyst')
    const singleBound = comparisonParams(rolling, 'compare', ['bi_analyst'],
      { ...previous, roles: [], postedTo: null }, previous)
    expect(singleBound.get('from')).toBe('2026-06-25')
    expect(singleBound.has('to')).toBe(false)
    expect(singleBound.has('dates')).toBe(false)
    expect(currentMarketView(new URLSearchParams('view=roles&role=data_analyst'), previous)).toBe('roles')
  })

  it('renders both comparison and bottom distribution, even when selection is empty', () => {
    mock.lang = 'en'
    mock.load.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: null, reload: vi.fn() })
    for (const query of ['view=compare&compare=', 'view=roles&compare=']) {
      const html = renderPage('/market?' + query)
      expect(html).toContain(en['compare.pickMore'])
      expect(html).toContain('market-roles-heading')
      expect(html.indexOf(en['compare.pickMore'])).toBeLessThan(html.indexOf('market-roles-heading'))
      expect(html.match(/class="panel market-filter-summary"/g)).toHaveLength(1)
      expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    }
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

  it.each(['en', 'zh', 'fr'] as const)('distinguishes comparison controls from skill navigation in %s', lang => {
    mock.lang = lang
    mock.load.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: null, reload: vi.fn() })
    const html = renderPage('/market?view=compare&dates=all')
    const dict = dictionaries[lang]
    expect(html).toContain('aria-label="' + dict['overview.tech'] + '"')
    expect(html).toContain('aria-label="' + dict['overview.soft'] + '"')
    expect(html).toContain('aria-pressed="true">' + dict['compare.techTab'] + '</button>')
    expect(html).toContain('aria-pressed="false">' + dict['compare.softTab'] + '</button>')
    expect(dict['compare.techTab']).not.toBe(dict['overview.tech'])
    expect(dict['compare.softTab']).not.toBe(dict['overview.soft'])
  })

  it('offers the eleven searched roles, and a retired one only where it is already chosen', () => {
    expect(roleOptions()).toHaveLength(11)
    expect(roleOptions().some(id => RETIRED_ROLE_IDS.includes(id))).toBe(false)
    expect(roleOptions(['bi_analyst'])).toEqual(CANONICAL_ROLE_IDS.filter(id => id === 'bi_analyst' || isSearchedRole(id)))
    for (const dictionary of [en, zh, fr]) expect(Object.values(dictionary).join('\n')).not.toMatch(/14 (?:roles|个岗位|métiers)/)
    mock.lang = 'en'
    mock.load.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: null, reload: vi.fn() })
    expect(renderPage('/market?view=compare').match(/market-option-name/g)).toHaveLength(11)
    expect(renderPage('/market?view=compare&compare=bi_analyst,data_analyst')).toContain('BI / Reporting Analyst</span>')
  })

  it('mounts real market role and skill reports and never mounts removed reports', () => {
    mock.lang = 'en'
    mock.load.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: null, reload: vi.fn() })
    for (const view of ['roles', 'technical', 'soft', 'pairs', 'monthly']) {
      const html = renderPage('/market?view=' + view)
      expect(html).toContain('market-sections')
      expect(html).not.toContain('class="panel mc-pairs"')
      expect(html).not.toContain('class="panel market-months"')
      // Official figures have their own tab, so nothing beside the sample looks official.
      expect(html).not.toContain('class="market-official"')
      expect(html).toContain('class="market-source"')
    }
    const official = renderPage('/market?view=official')
    expect(official).toContain('class="market-official"')
    expect(official).not.toContain('class="market-source"')
    const overview = computeMarketOverview(bundle, EMPTY_FILTER)
    for (const row of overview.roleDistribution.filter(row => row.count && isSearchedRole(row.roleId)))
      expect(report('roles')).toContain('data-market-role="' + row.roleId + '"')
    // Older postings of the retired roles stay in the total and are explained, without a row of their own.
    for (const id of RETIRED_ROLE_IDS) expect(report('roles')).not.toContain('data-market-role="' + id + '"')
    expect(report('roles')).toContain('6 more postings are for roles no longer collected: BI / Reporting Analyst, Product Analyst, Operations Analyst.')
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
        expect(html).toContain('Official employment trends')
        expect(html).toContain('Statistics Canada · 14-10-0443-01')
        expect(html).toContain('class="ot-card ot-chart"')
        expect(html).toContain('2024-Q1')
        expect(html).toContain('2026-Q3')
        expect(html).toContain('class="official-trends"')
        expect(html).not.toContain('Job postings collected by this site')
        expect(html).not.toContain('class="market-skills"')
        expect(html).not.toContain('class="market-filter-summary"')
        expect(html).not.toContain('class="state state-loading"')
        expect(html).not.toContain(en['market.failedRefusal'])
      }
    }
    mock.load.mockReturnValue({ phase: { phase: 'loading' }, stale: null, reload: vi.fn() })
    expect(renderPage('/market?view=roles')).toContain('class="state state-loading catalog-loading"')
    mock.load.mockReturnValue({ phase: { phase: 'ok', bundle: { ...bundle, manifest: { ...bundle.manifest, run_status: 'failed' } } }, stale: null, reload: vi.fn() })
    expect(renderPage('/market?view=roles')).toContain(en['market.failedRefusal'])
    const css = readFileSync(new URL('../src/features/market/marketOverview.css', import.meta.url), 'utf8')
    expect(css).toContain('grid-template-columns: repeat(4, minmax(0, 1fr))')
    expect(css).toContain('.market-sections a[aria-current]')
  })

  it('removes redundant global history links and sends the retired page to official trends', () => {
    for (const file of ['components/Layout.tsx','components/PublicLayout.tsx','features/overview/Market.tsx']) {
      const text = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
      expect(text).not.toMatch(/to[=:]\s*['\"]\/trends['\"]/)
    }
    const pocket = readFileSync(new URL('../src/components/Pocket.tsx', import.meta.url), 'utf8')
    expect(pocket.match(/const quick = [^\n]+/)?.[0]).not.toContain('trends')
    expect(pocket).not.toContain('/trends')
    for (const file of ['App.tsx','PublicApp.tsx']) {
      const text = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
      expect(text).toContain('<Route path="/trends" element={<Navigate replace to="/market?view=official" />} />')
      expect(text).toContain('<Route path="/jobs" element={<LegacyJobsPage />} />')
      expect(text).toContain('<Route path="/compare" element={<ComparePage />} />')
    }
  })
})
