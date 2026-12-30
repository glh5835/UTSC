import { readFileSync } from 'node:fs'
import { parse, type Declaration } from 'postcss'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { PocketNav } from '../src/components/Pocket'
import { MyMenu } from '../src/pages/MySpace'

vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ lang: 'en', t: (key: string) => key }),
}))
vi.mock('../src/data/DataVersionContext', () => ({
  useDataVersion: () => ({ config: { mode: 'demo' } }),
}))

const source = (path: string) => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')
const css = parse(source('components/controlMotion.css'))
function value(selector: string, property: string) {
  let result: string | undefined
  css.walkRules(rule => {
    if (rule.selectors.includes(selector)) rule.walkDecls(property, decl => { result = decl.value })
  })
  return result
}

describe('navigation and filter feedback', () => {
  it('only transitions paint or transform properties on screens that allow motion', () => {
    expect(source('styles.css')).toContain("@import './components/controlMotion.css';")
    expect(value('.site', '--control-motion')).toBe('200ms cubic-bezier(.22, 1, .36, 1)')
    expect(value('.site', '--nav-motion')).toBe('150ms cubic-bezier(.4, 0, .2, 1)')
    const permitted = new Set<Declaration>()
    css.walkAtRules('media', media => {
      if (media.params === 'screen and (prefers-reduced-motion: no-preference)')
        media.walkDecls(decl => { permitted.add(decl) })
    })
    css.walkDecls(/^(animation|transition)/, decl => {
      expect(permitted.has(decl)).toBe(true)
      expect(decl.prop).toBe('transition')
      for (const transition of decl.value.split(',')) {
        expect(transition.trim()).toMatch(/^(?:transform|scale|opacity|color|border-color|background-color) var\(--(?:control|nav)-motion\)$/)
      }
    })
  })

  it('uses the existing disclosure, selection and keyboard states without moving focus targets', () => {
    expect(value('.desktop-nav-trigger > button[aria-expanded="true"] > svg', 'transform')).toBe('rotate(180deg)')
    expect(value('.event-tag[aria-pressed="false"] .event-tag__check', 'scale')).toBe('.72')
    expect(value('.event-tag__check', 'transition')).toContain('opacity')
    const row = ':is(.my-space-card, .settings-rows > button, .ov-weekly a, .event-explore)'
    for (const state of ['focus-visible', 'hover']) {
      expect(value(`${row}:${state} > svg`, 'transform')).toBe('translateX(2px)')
      expect(value(`.event-links a:${state} > span[aria-hidden]`, 'transform')).toBe('translate(1px, -1px)')
    }
    expect(value('.surface-icon:enabled:active > svg', 'scale')).toBe('.92')
    expect(value('.market-sections a:active > svg', 'scale')).toBe('.92')
  })

  it('matches each of the five mobile destinations without adding a hit target or a tab stop', () => {
    const indicator = '.pocket-dock:has(> :nth-child(5):last-child):has(> [aria-current])::before'
    expect(value(indicator, 'pointer-events')).toBe('none')
    expect(value(indicator, 'grid-area')).toBe('1 / 1 / 2 / 2')
    expect(value(indicator, 'transform')).toBe('translateX(var(--dock-offset, 0%))')
    const routes = [['/'], ['/market', '/compare'], ['/resources'], ['/opportunities'], ['/me', '/weekly', '/planner']]
    routes.forEach((destinations, index) => {
      const myMenu = createElement(MyMenu, { publicOnly: true, compact: true })
      for (const route of destinations) {
        const html = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [route] },
          createElement(PocketNav, { publicOnly: true, myMenu })))
        const nav = html.match(/<nav class="pocket-dock".*?<\/nav>/)?.[0]
        const links = nav?.match(/<a [^>]*>/g) ?? []
        expect(links).toHaveLength(5)
        expect(links.filter(link => link.includes('aria-current')), route).toEqual([links[index]])
      }
      if (index) expect(value(`.pocket-dock:has(> :nth-child(${index + 1})[aria-current])`, '--dock-offset'))
        .toBe(index * 100 + '%')
    })
  })
})
