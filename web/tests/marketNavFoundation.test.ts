import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import en from '../src/i18n/en'
import zh from '../src/i18n/zh'
import fr from '../src/i18n/fr'
import type { TxKey } from '../src/i18n/en'
import { EMPTY_FILTER } from '../src/features/market/criteria'
import { viewFilter } from '../src/features/market/marketHistory'
import { currentMarketView, marketParams, marketViews, usesDefaultRange } from '../src/features/market/marketViews'
import { MarketNav } from '../src/features/market/MarketNav'

const language = vi.hoisted(() => ({ current: 'en' as 'en' | 'zh' | 'fr' }))
const dictionaries = { en, zh, fr }
vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    lang: language.current,
    t: (key: TxKey) => dictionaries[language.current][key],
  }),
}))

// Accepted demo archive SHA-256: 7a0d59c0716694e03941a38553e68f6241872d663752119aefe2a2566b4f55a0
// Foundation only: do not mount MarketNav or import the scoped CSS in the live app
// until market data/status panels and existing trends/pair logic have been reconciled.
// These tests intentionally do not change or assert a new statistics computation.
describe('accepted market navigation foundation', () => {
  it('recognizes all five views and keeps legacy role deep links useful', () => {
    expect(marketViews).toEqual(['roles', 'technical', 'soft', 'pairs', 'monthly'])
    for (const view of marketViews) {
      expect(currentMarketView(new URLSearchParams({ view }), EMPTY_FILTER)).toBe(view)
    }
    expect(currentMarketView(new URLSearchParams('view=unknown'), EMPTY_FILTER)).toBe('roles')
    const legacy = new URLSearchParams('role=data_analyst')
    expect(currentMarketView(legacy, viewFilter(legacy, null))).toBe('technical')
    expect(currentMarketView(new URLSearchParams('role=unknown'), EMPTY_FILTER)).toBe('roles')
  })

  it('changes views without losing dataset, area, explicit date or input URL', () => {
    const original = 'dataset=history&role=data_analyst&area=toronto_gta&from=2026-09-01&to=2026-11-01&view=roles'
    const params = new URLSearchParams(original)
    const next = marketParams(params, 'technical')
    expect(next.get('view')).toBe('technical')
    expect(next.get('dataset')).toBe('history')
    expect(next.get('role')).toBe('data_analyst')
    expect(next.get('area')).toBe('toronto_gta')
    expect(next.get('from')).toBe('2026-09-01')
    expect(next.get('to')).toBe('2026-11-01')
    expect(params.toString()).toBe(original)
  })

  it('preserves a rolling default on role-only edits but keeps explicit date and all-date selections', () => {
    const params = new URLSearchParams('dataset=history&view=roles')
    const previous = viewFilter(params, '2026-12-25')
    expect(usesDefaultRange(params)).toBe(true)
    const roles = { ...previous, roles: ['data_analyst'] as typeof previous.roles }
    const rolling = marketParams(params, 'technical', roles, previous)
    expect(rolling.get('role')).toBe('data_analyst')
    expect(rolling.get('dataset')).toBe('history')
    expect(usesDefaultRange(rolling)).toBe(true)
    expect(rolling.has('from')).toBe(false)
    expect(rolling.has('to')).toBe(false)
    const fixed = marketParams(params, 'monthly', { ...roles, postedFrom: '2026-10-01' }, previous)
    expect(fixed.get('from')).toBe('2026-10-01')
    expect(fixed.get('to')).toBe('2026-12-25')
    expect(usesDefaultRange(fixed)).toBe(false)
    const all = marketParams(params, 'roles', { ...roles, postedFrom: null, postedTo: null }, previous)
    expect(all.get('dates')).toBe('all')
    expect(usesDefaultRange(all)).toBe(false)
  })

  it.each(['en', 'zh', 'fr'] as const)('renders all accepted icon links with localized labels in %s', lang => {
    language.current = lang
    const params = new URLSearchParams('dataset=history&role=data_analyst&view=soft')
    const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/market?' + params] },
      createElement(MarketNav, { view: 'soft', params })))
    expect(html.match(/<a /g)).toHaveLength(5)
    expect(html.match(/<svg /g)).toHaveLength(5)
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    for (const [index, key] of ['overview.roles', 'overview.tech', 'overview.soft', 'overview.pairs', 'trends.posted'].entries()) {
      expect(html).toContain('aria-label="' + dictionaries[lang][key as TxKey] + '"')
      expect(html).toContain('dataset=history&amp;role=data_analyst&amp;view=' + marketViews[index])
    }
    expect(html).toContain('class="market-label"')
    expect(html).toContain('class="market-short"')
  })

  it('retains same-tab replace and accepted responsive grid without mounting CSS globally', () => {
    const folder = new URL('../src/features/market/', import.meta.url)
    const jsx = readFileSync(new URL('MarketNav.tsx', folder), 'utf8')
    const css = readFileSync(new URL('marketOverview.css', folder), 'utf8')
    expect(jsx).toContain('replace={id === view}')
    expect(css).toContain('grid-template-columns: repeat(5, minmax(0, 1fr))')
    expect(css).toContain('@media (max-width: 680px)')
    expect(css).toContain('.market-sections a { grid-column: span 2;')
    expect(css).toContain('.market-sections a:nth-child(n+4) { grid-column: span 3; }')
    expect(css).toContain('.market-sections a[aria-current]')
    expect(readFileSync(new URL('MarketPage.tsx', folder), 'utf8')).not.toContain('./marketOverview.css')
  })
})
