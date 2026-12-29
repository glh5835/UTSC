import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { DesktopNavigation, desktopMarketDestination, desktopNavigationGroup } from '../src/components/DesktopNavigation'
import en, { type TxKey } from '../src/i18n/en'
import zh from '../src/i18n/zh'
import fr from '../src/i18n/fr'
import type { Lang } from '../src/i18n/lang'

const locale = vi.hoisted(() => ({ current: 'en' as Lang }))
vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({
    lang: locale.current,
    t: (key: TxKey, args?: Record<string, string>) => {
      const text = ({ en, zh, fr })[locale.current][key]
      return args ? Object.entries(args).reduce((s, [k, v]) => s.replace('{' + k + '}', v), text) : text
    },
  }),
}))
const src = (path: string) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const render = (path: string) => renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(DesktopNavigation, { publicOnly: true })))

describe('responsive course chrome and desktop navigation', () => {
  it.each(['en', 'zh', 'fr'] as const)('renders six direct primary links and separate disclosures in %s', lang => {
    locale.current = lang
    const html = render('/course-map?program=stats-ml-ds&course=STAB57H3')
    const nav = html.match(/<nav[^>]*class="site-nav desktop-primary".*?<\/nav>/)?.[0]
    expect(nav).toBeDefined()
    expect(nav?.match(/<li\b/g)).toHaveLength(6)
    expect(nav?.match(/aria-expanded="false"/g)).toHaveLength(3)
    expect(nav?.match(/aria-current="location"/g)).toHaveLength(1)
    const course = nav?.match(/<a[^>]*href="\/planner"[^>]*>/)?.[0]
    expect(course).toContain('aria-current="location"')
    expect(nav).not.toContain('href="/compare"')
    expect(nav).not.toContain('href="/trends"')
    expect(nav).toContain('href="/me"')
  })
  it('preserves shared sample filters without conflating role selections with compare', () => {
    expect(desktopMarketDestination('/market?view=compare', '/market', '?view=roles&role=data_analyst&from=2026-12-01&to=2026-12-25&area=toronto&compare='))
      .toBe('/market?view=compare&role=data_analyst&from=2026-12-01&to=2026-12-25&area=toronto&compare=')
    expect(desktopMarketDestination('/market?view=soft', '/market', '?role=data_analyst&dates=all&dataset=demo'))
      .toBe('/market?role=data_analyst&dates=all&dataset=demo&view=soft')
  })
  it('keeps the legacy compare/trends route in the market group and courses separate from My', () => {
    expect(['/market', '/compare', '/trends'].map(desktopNavigationGroup)).toEqual(Array(3).fill('market'))
    expect(desktopNavigationGroup('/digest')).toBeNull()
    expect(src('components/DesktopNavigation.tsx')).not.toContain("to: '/courses'")
    expect(['/courses', '/planner', '/course-map', '/pathways'].map(desktopNavigationGroup)).toEqual(Array(4).fill('courses'))
    expect(desktopNavigationGroup('/me')).toBe('me')
    expect(desktopNavigationGroup('/resources')).toBeNull()
  })
  it('keeps one mounted route shell, hiding only its My chrome on desktop', () => {
    const css = src('features/planner/courseGuide.css')
    expect(css).toContain('@media screen and (min-width: 821px)')
    expect(css).toContain('.site .my-course-suite, .site .my-course-suite .my-space-content { display: contents; }')
    expect(css).toContain('.site .my-course-suite :is(.my-space-back, .my-space-sidebar) { display: none; }')
    for (const path of ['App.tsx', 'PublicApp.tsx']) {
      const code = src(path)
      expect(code.match(/<Route element=\{<CourseSuiteLayout \/>\}>/g)).toHaveLength(1)
      expect(code.match(/<GuestSessionContext.Provider value=\{guestSession\}>/g)).toHaveLength(1)
    }
    expect(src('components/Pocket.tsx')).not.toContain('pocket-course-entry')
    expect(src('components/Pocket.tsx')).toContain("const quick = ['compare','courses'] as const")
  })
})
