import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { CourseSuiteLayout, isCourseSuitePath, CourseSuiteNavLink } from '../src/features/planner/CourseTabs'
import en, { type TxKey } from '../src/i18n/en'
import zh from '../src/i18n/zh'
import fr from '../src/i18n/fr'
import type { Lang } from '../src/i18n/lang'
import { MySpaceLayout } from '../src/pages/MySpace'

const locale = vi.hoisted(() => ({ current: 'en' as Lang }))
vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ lang: locale.current, t: (key: TxKey) => ({ en, zh, fr })[locale.current][key] }),
}))

const routes = ['/courses', '/planner', '/course-map', '/pathways']
const source = (path: string) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const makeRouter = (url: string) => createMemoryRouter([{ element: createElement(MySpaceLayout, { publicOnly: true }), children:
  [{ element: createElement(CourseSuiteLayout), children: routes.map(path => ({ path, element: createElement('h1', null, path) })) }] }], { initialEntries: [url] })
const render = (router: ReturnType<typeof makeRouter>) => renderToStaticMarkup(createElement(RouterProvider, { router }))

describe('common course-suite navigation', () => {
  it.each(['en', 'zh', 'fr'] as const)('uses exactly three localized course destinations without a catalog link in %s', lang => {
    locale.current = lang
    const messages = { en, zh, fr }[lang]
    const router = makeRouter('/course-map?program=stats-ml-ds&course=STAB57H3')
    const html = render(router)
    const nav = html.match(/<nav class="course-tabs"[^>]*>.*?<\/nav>/)?.[0]
    expect(nav).toBeDefined()
    expect(nav?.match(/<a /g)).toHaveLength(3)
    for (const [path, label] of [['/planner', messages['plan.title']], ['/course-map', messages['course.map']], ['/pathways', messages['nav.pathways']]]) {
      const href = nav?.match(new RegExp('<a[^>]*href="' + path + '"[^>]*>.*?</a>'))?.[0]
      expect(href).toBeDefined()
      expect(href).toContain(label.replaceAll('&', '&amp;'))
      expect(href).toContain(path === '/course-map' ? 'aria-current="page"' : 'href=')
    }
    expect(html).not.toContain('href="/courses"')
    expect(html).toContain('my-space-layout my-space-subpage my-course-suite')
    expect(html).toContain('my-space-back')
    const sidebar = html.match(/<nav class="my-space-nav"[^>]*>.*?<\/nav>/)?.[0]
    expect(sidebar).toContain('aria-current="location"')
    expect(sidebar).toContain('href="/planner"')
    expect(sidebar).not.toContain('href="/pathways"')
    router.dispose()
  })

  it('retains legacy course-map query and normal history through a planner request and pathway tab', async () => {
    locale.current = 'en'
    const start = '/course-map?program=stats-ml-ds&course=STAB57H3'
    const router = makeRouter(start)
    await router.navigate('/planner?course=STAB57H3')
    expect(router.state.location.search).toBe('?course=STAB57H3')
    await router.navigate('/planner', { replace: true })
    await router.navigate('/pathways')
    await router.navigate(-1)
    expect(router.state.location.pathname).toBe('/planner')
    await router.navigate(-1)
    expect(router.state.location.pathname + router.state.location.search).toBe(start)
    await router.navigate(1)
    expect(router.state.location.pathname).toBe('/planner')
    router.dispose()
  })

  it('keeps group membership exact and both route trees under the common shell', () => {
    expect(routes.every(isCourseSuitePath)).toBe(true)
    expect(isCourseSuitePath('/course-map/')).toBe(true)
    expect(isCourseSuitePath('/me')).toBe(false)
    expect(isCourseSuitePath('/courses-other')).toBe(false)
    for (const path of ['App.tsx', 'PublicApp.tsx']) {
      const code = source(path)
      expect(code).toContain('path="/jobs" element={<LegacyJobsPage />}')
      const group = code.match(/<Route element=\{<CourseSuiteLayout \/>\}>[\s\S]*?<\/Route>/)?.[0]
      expect(group).toBeDefined()
      for (const route of routes) expect(group).toContain(`path="${route}"`)
      const myStart = code.indexOf('<Route element={<MySpaceLayout')
      const groupStart = code.indexOf('<Route element={<CourseSuiteLayout')
      const nextRoute = code.indexOf('<Route path="/trends"')
      expect(myStart).toBeLessThan(groupStart)
      expect(groupStart).toBeLessThan(nextRoute)
      expect(code.slice(groupStart, nextRoute)).toMatch(/<\/Route>\s*<\/Route>/)
    }
    expect(source('components/Layout.tsx')).not.toContain("{ to: '/planner'")
    expect(source('components/PublicLayout.tsx')).not.toContain("{ to: '/planner'")
    expect(source('components/Pocket.tsx')).toContain("const quick = ['compare','courses'] as const")
    expect(source('pocket.css')).toContain(".pocket-shortcuts .pocket-tiles { grid-template-columns: repeat(2,minmax(0,1fr)); }")
    expect(source('pages/MySpace.tsx')).toContain("{ path: '/planner', label: 'plan.title'")
  })

  it('keeps the global course shortcut unselected while My owns the inner group', () => {
    for (const path of routes) {
      const shortcutRouter = createMemoryRouter([{ path, element: createElement(CourseSuiteNavLink, { shortcut: true }) }], { initialEntries: [path] })
      const link = render(shortcutRouter)
      expect(link).toContain('href="/planner"')
      expect(link).not.toContain('aria-current=')
      shortcutRouter.dispose()
    }
  })

  it('adds the exact accepted localized entrance motion only to course-map content', () => {
    const css = source('components/pageMotion.css')
    expect(css).toContain('.course-guide > .cg-controls, .course-guide .cg-level > ul,')
    expect(css).toContain('.course-guide .cg-details > :is(h2, .cg-role, .cg-actions) {\n    animation: result-enter 190ms ease-out;')
    expect(css).not.toContain('.course-guide {')
    expect(css).toContain('prefers-reduced-motion: no-preference')
  })
})
