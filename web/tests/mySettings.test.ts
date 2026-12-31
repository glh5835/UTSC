import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { ThemeOptions, ThemeProvider } from '../src/components/Appearance'
import { LanguageToggle } from '../src/components/LanguageToggle'
import { readTheme, watchTheme } from '../src/components/theme'
import { LanguageProvider } from '../src/i18n/LanguageContext'
import { DataVersionProvider } from '../src/data/DataVersionContext'
import { MyMenu, MySpace } from '../src/pages/MySpace'
import { PublicLayout } from '../src/components/PublicLayout'
import { PocketNav } from '../src/components/Pocket'

function render(child: ReactElement, initial = '/') {
  const children = createElement(MemoryRouter, { initialEntries: [initial] }, child)
  return renderToStaticMarkup(createElement(LanguageProvider, {
    children: createElement(ThemeProvider, { children: createElement(DataVersionProvider, { children }) }),
  }))
}

describe('system appearance', () => {
  it('keeps existing explicit choices and defaults to the system on first use', () => {
    expect(['day', 'night', 'system', null, 'other'].map(readTheme))
      .toEqual(['day', 'night', 'system', 'system', 'system'])
  })

  it('follows live OS changes and unsubscribes when a fixed mode takes over', () => {
    const media = Object.assign(new EventTarget(), { matches: true })
    const display = vi.fn()
    const stop = watchTheme('system', media, display)
    expect(display).toHaveBeenLastCalledWith('night')
    media.matches = false
    media.dispatchEvent(new Event('change'))
    expect(display).toHaveBeenLastCalledWith('day')
    stop?.()
    watchTheme('night', media, display)
    media.dispatchEvent(new Event('change'))
    expect(display).toHaveBeenLastCalledWith('night')
    watchTheme('day', media, display)
    media.matches = true
    media.dispatchEvent(new Event('change'))
    expect(display).toHaveBeenLastCalledWith('day')
    expect(display).toHaveBeenCalledTimes(4)
  })
})

describe('My space settings', () => {
  it('links directly to each course tool without a separate catalog', () => {
    for (const publicOnly of [true, false]) {
      const html = render(createElement(MySpace, { publicOnly }))
      for (const path of ['/planner', '/course-map', '/pathways']) {
        expect(html.split('href="' + path + '"')).toHaveLength(2)
      }
      expect(html).not.toContain('href="/courses"')
    }
  })

  it('offers both settings and a single activity weekly link to visitors and account users', () => {
    for (const publicOnly of [true, false]) {
      const html = render(createElement(MySpace, { publicOnly }))
      expect(html).toContain('System settings')
      expect(html).toContain('Language settings')
      expect(html).toContain('Use system setting')
      expect(html).toContain('English')
      expect(html).toContain('href="/weekly"')
      expect(html).not.toContain('/me/email')
      expect(html).not.toContain('type="radio"')
    }
  })

  it('keeps both navigation bars free of direct language and theme controls', () => {
    const desktop = render(createElement(PublicLayout, { children: null }))
    const mobile = render(createElement(PocketNav, { publicOnly: true, myMenu: createElement(MyMenu, { compact: true, publicOnly: true }) }))
    for (const html of [desktop, mobile]) {
      expect(html).toContain('aria-label="My space"')
      expect(html).not.toMatch(/theme-switch|lang-toggle|English|Français|切换语言|Interface language|Use dark theme/)
    }
  })

  it('uses a direct My home link in both navigation bars, not a dialog', () => {
    for (const publicOnly of [true, false]) {
      for (const compact of [true, false]) {
        for (const [path, current] of [['/', ''], ['/me', 'page'], ['/me/', 'page'], ['/planner', 'location'], ['/courses', 'location'], ['/course-map', 'location'], ['/pathways', 'location'], ['/weekly', 'location']]) {
          const html = render(createElement(MyMenu, { publicOnly, compact }), path)
          const anchor = html.match(/<a[^>]*class="my-menu"[^>]*>/)?.[0]
          expect(anchor).toContain('href="/me"')
          expect(anchor).not.toMatch(/aria-haspopup|aria-expanded/)
          if (current && (compact || !['/planner', '/courses', '/course-map', '/pathways'].includes(path))) expect(anchor).toContain(`aria-current="${current}"`)
          else expect(anchor).not.toContain('aria-current')
          expect(html).not.toContain('<dialog')
        }
      }
    }
  })

  it('renders one exclusive radio group per preference with self-named languages', () => {
    const language = render(createElement(LanguageToggle))
    const appearance = render(createElement(ThemeOptions))
    for (const html of [language, appearance]) {
      expect(html.match(/type="radio"/g)).toHaveLength(3)
      expect(html.match(/checked=""/g)).toHaveLength(1)
    }
    expect(language).toMatch(/English.*中文.*Français/)
    expect(appearance).toMatch(/Light.*Dark.*Use system setting/)
    expect(appearance).toMatch(/checked="" value="system"/)
  })
})
