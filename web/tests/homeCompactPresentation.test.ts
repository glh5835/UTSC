import { readFileSync } from 'node:fs'
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UtscBundle } from '../src/data/types'
import en from '../src/i18n/en'
import type { TxKey } from '../src/i18n/en'
import { WeeklySession } from '../src/features/weekly/WeeklyFeed'
import { Overview } from '../src/features/overview/Overview'
import { MarketEntry } from '../src/features/overview/Market'

const loader = vi.hoisted(() => ({
  use: vi.fn(),
  compact: true,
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
  useCompact: () => loader.compact,
}))
vi.mock('../src/data/DataVersionContext', () => ({
  useDataVersion: () => ({ config: { mode: 'demo', synthetic: true, opportunitiesBundlePath: '/activity-data' } }),
}))
vi.mock('../src/features/market/useMarketBundle', async importOriginal => ({
  ...await importOriginal<typeof import('../src/features/market/useMarketBundle')>(),
  useMarketBundle: loader.use,
}))

const bundle: UtscBundle = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8'))
const render = (child: ReactElement) => renderToStaticMarkup(createElement(MemoryRouter, {}, child))
const home = () => render(createElement(WeeklySession, { children: createElement(Overview, {}) }))

beforeEach(() => {
  loader.compact = true
  loader.use.mockClear()
  loader.use.mockReturnValue({ phase: { phase: 'ok', bundle }, stale: null, reload: vi.fn() })
})

describe('home market presentation', () => {
  it('links directly to the market without downloading jobs for the retired summaries on mobile', () => {
    const html = home()
    const entry = render(createElement(MarketEntry))
    expect(loader.use).toHaveBeenCalledTimes(1)
    expect(loader.use).toHaveBeenCalledWith('/activity-data')
    expect(entry).toContain('class="ov-market-entry"')
    expect(entry).toContain('href="/market"')
    expect(entry.match(/<svg /g)).toHaveLength(2)
    expect(entry).toContain(en['nav.market'])
    expect(html).toContain(entry)
    expect(html).not.toContain('class="ov-market"')
    expect(html).not.toContain('class="ov-skills"')
    expect(html).not.toMatch(/class="ov-week"|href="\/digest|href="\/market\?from=|digest-frame/)
    expect(html).not.toContain('href="/courses"')
    const shortcuts = html.match(/<nav class="pocket-shortcuts"[^>]*>.*?<\/nav>/)?.[0]
    expect(shortcuts).toContain('href="/planner"')
    expect(shortcuts).toContain('href="/market?view=compare"')
  })

  it('preserves desktop failure and retry states without displaying a market summary', () => {
    loader.compact = false
    loader.use.mockReturnValue({ phase: { phase: 'ok', bundle: { ...bundle, manifest: { ...bundle.manifest, run_status: 'failed' } } },
      stale: null, reload: vi.fn() })
    const failedHtml = home()
    expect(failedHtml).toContain(en['market.failedRefusal'])
    expect(failedHtml).not.toMatch(/class="ov-week"|href="\/digest|digest-frame/)
    loader.use.mockReturnValue({ phase: { phase: 'error' }, stale: null, reload: vi.fn() })
    expect(home()).toContain(en['sample.retry'])
  })

  it.each(['App.tsx', 'PublicApp.tsx'])('keeps old digest bookmarks useful in %s', file => {
    const source = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
    expect(source).toContain('<Route path="/digest" element={<Navigate replace to="/market" />} />')
    expect(source).not.toContain('DigestPage')
  })

  it('keeps the market card and shows a single clearly labelled activity weekly entry', () => {
    const css = readFileSync(new URL('../src/features/overview/overview.css', import.meta.url), 'utf8')
    expect(css).toMatch(/\.overview > \.ov-market-entry \{[^}]*min-height: 68px;\s*color: var\(--ov-blue\);/)
    expect(css).toContain('.ov-market-entry h2 { color: var(--ink); }')
    expect(css).toMatch(/\.ov-market-icon \{[^}]*background: #e1f6ef; color: #04745c;/)
    const html = home()
    expect(html).toContain(en['weekly.monday'])
    expect(html).toContain(en['weekly.thursday'])
    expect(html).not.toContain(en['weekly.filter'])
    expect(html).toContain('This edition')
    expect(html).toContain('href="/opportunities"')
    expect(html).not.toContain('Coming soon')
    expect(html.match(/href="\/weekly"/g)).toHaveLength(1)
    expect(html).not.toMatch(/Career Navigator Weekly|\/me\/email/)
  })
})
