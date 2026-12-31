import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { DataVersionProvider } from '../src/data/DataVersionContext'
import { LanguageProvider } from '../src/i18n/LanguageContext'
import en from '../src/i18n/en'
import { DesktopHome } from '../src/features/overview/DesktopHome'
import { PhoneHome } from '../src/features/overview/PhoneHome'

vi.mock('../src/features/market/useMarketBundle', () => ({
  useMarketBundle: () => ({ phase: { phase: 'error' }, stale: null, reload: () => {} }),
}))
type Market = Parameters<typeof PhoneHome>[0]['market']
function render(path = '/', market: Market = { phase: 'error', bundle: null }, layout = PhoneHome) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] },
    createElement(DataVersionProvider, { children: createElement(LanguageProvider, {
      children: createElement(layout, { market, demo: true }),
    }) })))
}
const css = readFileSync(new URL('../src/features/overview/phoneHome.css', import.meta.url), 'utf8')

describe('phone homepage', () => {
  it('lays four cards side by side with one button each and marks the first', () => {
    const html = render()
    const tabs = [...html.matchAll(/<button type="button" aria-pressed="(true|false)">([^<]+)</g)]
    expect(tabs.map(tab => tab[2])).toEqual(['Courses', 'Skills', 'Events', 'Market'])
    expect(tabs.map(tab => tab[1])).toEqual(['true', 'false', 'false', 'false'])
    expect([...html.matchAll(/class="ph-card".*?<h2>([^<]+)</g)].map(card => card[1])).toEqual(
      ['Explore courses', 'Skills worth exploring', 'Upcoming opportunities', 'How is the market for this type of work?'])
    expect(css).toContain('scroll-snap-type: x mandatory')
    expect(css).not.toContain('scroll-snap-type: y')
  })
  it('offers the same choices and courses as the desktop homepage', () => {
    const path = '/?homeMajor=computer_science&homeYear=3&homeRole=web_developer'
    const phone = render(path), desktop = render(path, undefined, DesktopHome)
    const options = (html: string) => html.match(/<option[^>]*>.*?<\/option>/g)
    const courses = (html: string) => html.match(/utsc\.calendar\.utoronto\.ca\/course\/\w+/g)
    expect(options(phone)).toEqual(options(desktop))
    expect(courses(phone)).toEqual(courses(desktop))
    expect(courses(phone)!.length).toBeGreaterThan(0)
  })
  it('keeps official figures, their source and every destination when the site data fail', () => {
    const html = render()
    for (const text of ['+25%', '34.81', '48.58', 'Data scientists', 'Statistics Canada', 'Data temporarily unavailable',
      '/course-map?program=stats-major', 'href="/resources"', 'href="/opportunities"', 'href="/market?view=official"']) {
      expect(html).toContain(text)
    }
    expect(html).toContain('ov-market-entry')
  })
  it('keeps partial and stale notices', () => {
    const bundle = JSON.parse(readFileSync(new URL('../public/demo/a2-market-demo.json', import.meta.url), 'utf8'))
    bundle.manifest.run_status = 'partial'
    const html = render('/', { phase: 'ok', bundle, stale: true })
    expect(html).toContain(en['market.partialBanner'])
    expect(html).toContain(en['overview.older'])
  })
  it('styles phones only, with room for short screens, night mode and reduced motion', () => {
    expect(css).toContain('@media (max-width: 820px) {')
    expect(css).toContain('(max-height: 600px)')
    expect(css).toContain(':root[data-theme=night] .phone-home')
    expect(css).toContain('(prefers-reduced-motion: no-preference)')
  })
})
