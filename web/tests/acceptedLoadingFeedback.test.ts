import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { DatasetStatePanels, type LoadPhase } from '../src/features/market/useMarketBundle'

vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => ({ t: (key: string) => key }) }))

function render(phase: LoadPhase, loadingMotion?: boolean) {
  return renderToStaticMarkup(createElement(DatasetStatePanels, { phase, loadingMotion, onRetry: vi.fn() }))
}

describe('accepted catalog loading feedback', () => {
  it('opts in only on loading and retains its status announcement', () => {
    const phase = { phase: 'loading' } as const
    expect(render(phase)).toBe(render(phase, false))
    expect(render(phase)).not.toContain('catalog-loading')
    expect(render(phase, true)).toBe(render(phase).replace('state state-loading', 'state state-loading catalog-loading'))
    expect(render(phase, true)).toContain('role="status" aria-live="polite"')
  })

  it('does not change error or rejection messages and retry controls', () => {
    const cases: LoadPhase[] = [{ phase: 'error' }, { phase: 'rejected', issues: [] }]
    for (const candidate of cases) {
      expect(render(candidate)).toBe(render(candidate, true))
      expect(render(candidate, true)).toContain('aria-live="assertive"')
      expect(render(candidate, true)).toContain('sample.retry')
      expect(render(candidate, true)).not.toContain('catalog-loading')
    }
  })

  it('retains the accepted reduced-motion guard and original 2.37s animation', () => {
    const css = readFileSync(new URL('../src/components/feedback.css', import.meta.url), 'utf8')
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.catalog-loading \{ position: relative; \}/)
    expect(css).toContain('.digest-frame::after, .catalog-loading::after {')
    expect(css).toContain('pointer-events: none')
    expect(css).toContain('animation: beam-orbit 2.37s linear infinite paused')
    expect(css).toMatch(/\.digest-frame\[aria-busy=true\]::after, \.catalog-loading::after \{\s*opacity: 1; animation-play-state: running; transition: none;/)
  })

  it('retains accepted loading feedback on the unified comparison view only', () => {
    const source = readFileSync(new URL('../src/features/market/MarketPage.tsx', import.meta.url), 'utf8')
    expect(source).toContain('loadingMotion={comparing}')
    expect(source).toContain('view !== \'official\' && <DatasetStatePanels')
  })
  it.each([
    'features/pathways/ResourcesPage.tsx',
    'features/opportunities/OpportunitiesPage.tsx',
  ])('enables the accepted loading state in %s', file => {
    const source = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
    expect(source).toMatch(/<DatasetStatePanels[^>]+ loadingMotion\s*\/>/)
  })
})
