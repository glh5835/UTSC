import { readFileSync } from 'node:fs'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UtscBundle } from '../src/data/types'
import en from '../src/i18n/en'
import type { TxKey } from '../src/i18n/en'
import { Overview } from '../src/features/overview/Overview'
import { MarketEntry, Week } from '../src/features/overview/Market'
import { overview } from '../src/features/overview/model'

const loader = vi.hoisted(() => ({
  use: vi.fn(),
}))
vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    lang: 'en',
    t: (key: TxKey, values?: Record<string, string | number>) => {
      let text: string = en[key] ?? key
      for (const [name, value] of Object.entries(values ?? {})) text = text.replaceAll('{' + name + '}', String(value))
      return text
    },
  }),
}))
vi.mock('../src/components/Pocket', async importOriginal => ({
  ...await importOriginal<typeof import('../src/components/Pocket')>(),
  useCompact: () => true,
}))
vi.mock('../src/data/DataVersionContext', () => ({
  useDataVersion: () => ({ config: { mode: 'demo', synthetic: true } }),
}))
vi.mock('../src/features/market/useMarketBundle', async importOriginal => ({
  ...await importOriginal<typeof import('../src/features/market/useMarketBundle')>(),
  useMarketBundle: loader.use,
}))

const bundle: UtscBundle = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8'))
const render = (child: ReactElement) => renderToStaticMarkup(createElement(MemoryRouter, {}, child))
const home = () => render(createElement(Overview, {}))

beforeEach(() => {
  loader.use.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: null, reload: vi.fn() })
})

// Latest 12/25 source uses one compact direct MarketEntry, not an inline market report.
// Keep the current weekly model and all loading/failed/partial states.
describe('latest compact home market presentation', () => {
  it('renders the exact market entry card in the home after the unchanged weekly summary', () => {
    const html = home()
    const entry = render(createElement(MarketEntry))
    const weekly = overview(bundle, true)!
    const week = render(createElement(Week, { data: weekly, demo: true }))
    expect(html).toContain(week)
    expect(entry).toContain('class="ov-digest-entry ov-market-entry"')
    expect(entry).toContain('href="/market"')
    expect(entry.match(/<svg /g)).toHaveLength(2)
    expect(entry).toContain(en['nav.market'])
    expect(html).toContain(entry)
    expect(html).not.toContain('class="ov-market"')
    expect(html).not.toContain('class="ov-skills"')
    expect(html.indexOf(week)).toBeLessThan(html.indexOf(entry))
    expect(html.indexOf(entry)).toBeLessThan(html.indexOf('class="ov-weekly"'))
    expect(html).toContain('href="/market?from=' + weekly.week.from + '&amp;to=' + weekly.week.to)
  })

  it('preserves source availability and warning states without adding the inline report', () => {
    loader.use.mockReturnValue({ phase: { phase: 'ok', bundle: { ...bundle, manifest: { ...bundle.manifest, run_status: 'partial' } } },
      stale: { stale: true, ageDays: 8, thresholdDays: 7 }, reload: vi.fn() })
    const partialHtml = home()
    expect(partialHtml).toContain(en['market.partialBanner'])
    expect(partialHtml).toContain(en['overview.older'])
    expect(partialHtml).toContain('ov-market-entry')
    loader.use.mockReturnValue({ phase: { phase: 'ok', bundle: { ...bundle, manifest: { ...bundle.manifest, run_status: 'failed' } } },
      stale: null, reload: vi.fn() })
    const failedHtml = home()
    expect(failedHtml).toContain(en['market.failedRefusal'])
    expect(failedHtml).not.toContain('class="ov-week"')
    expect(failedHtml).toContain('ov-market-entry')
    loader.use.mockReturnValue({ phase: { phase: 'loading' }, stale: null, reload: vi.fn() })
    const loading = home()
    expect(loading).toContain('aria-busy="true"')
    expect(loading).toContain('ov-market-entry')
    expect(loading).not.toContain('class="ov-week"')
  })

  it('retains exact latest card styling and keeps the no-send guidance accessible to preview links', () => {
    const css = readFileSync(new URL('../src/features/overview/overview.css', import.meta.url), 'utf8')
    expect(css).toContain('.overview .ov-market-entry { min-height: 68px; color: var(--ov-blue); }')
    expect(css).toContain('.ov-market-entry h2 { color: var(--ink); }')
    expect(css).toContain('.ov-market-entry .ov-digest-icon { background: #e1f6ef; color: #04745c; }')
    const html = home()
    expect(html).toContain('id="home-weekly-preview-note" hidden=""')
    expect(html).toContain(en['overview.weekly'])
    expect(html.match(/aria-describedby="home-weekly-preview-note"/g)).toHaveLength(2)
  })
})
