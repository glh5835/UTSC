import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PocketNav } from '../src/components/Pocket'
import { weeklyStrings } from '../src/features/email/weeklyStrings'
import type { Lang } from '../src/i18n/lang'
import en, { type TxKey } from '../src/i18n/en'
import zh from '../src/i18n/zh'
import fr from '../src/i18n/fr'

const locale = vi.hoisted(() => ({ current: 'en' as Lang }))
vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ lang: locale.current, t: (key: TxKey) => ({ en, zh, fr })[locale.current][key] }),
}))
vi.mock('../src/data/DataVersionContext', () => ({
  useDataVersion: () => ({ config: { mode: 'demo' } }),
}))

function mobileHeader(path: string, lang: Lang) {
  locale.current = lang
  const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] },
    createElement(PocketNav, { publicOnly: true, myMenu: null })))
  const header = html.match(/<header class="pocket-top"[^>]*>.*?<\/header>/)?.[0]
  expect(header).toBeDefined()
  return header!
}

describe('mobile weekly preview navigation', () => {
  it.each(['en', 'zh', 'fr'] as const)('identifies the weekly preview in %s', lang => {
    const header = mobileHeader('/weekly', lang)
    expect(header).toContain(weeklyStrings[lang].pageTitle)
    expect(header).toContain('data-page="weekly"')
    expect(header).toContain('href="/"')
  })

  it.each([
    ['/digest', 'digest', 'digest.title'],
    ['/account', 'account', 'my.accountSettings'],
    ['/me/email', 'email', 'my.email'],
    ['/market', 'market', 'nav.market'],
    ['/trends', 'trends', 'nav.trends'],
    ['/planner', 'planner', 'plan.title'],
    ['/pathways', 'pathways', 'nav.pathways'],
  ])('keeps the existing header for %s', (route, page, title) => {
    const header = mobileHeader(route, 'en')
    expect(header).toContain('data-page="' + page + '"')
    expect(header).toContain(en[title as TxKey].replaceAll('&', '&amp;'))
  })

  it.each(['en', 'zh', 'fr'] as const)('identifies the course map in %s using the page translation', lang => {
    for (const path of ['/course-map', '/course-map?program=stats-ml-ds&course=STAB57H3']) {
      const header = mobileHeader(path, lang)
      expect(header).toContain(({ en, zh, fr })[lang]['course.map'])
      expect(header).toContain('data-page="course-map"')
      expect(header).toContain('href="/"')
      expect(header).not.toContain('UTSC Navigator')
    }
  })
})
