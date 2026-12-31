import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { DataVersionProvider } from '../src/data/DataVersionContext'
import { LanguageProvider } from '../src/i18n/LanguageContext'
import en from '../src/i18n/en'
import { DATA_CONFIG } from '../src/data/sources'
import type { Opportunity, UtscBundle } from '../src/data/types'
import { DesktopHome } from '../src/features/overview/DesktopHome'
import { PhoneHome } from '../src/features/overview/PhoneHome'

vi.mock('../src/features/market/useMarketBundle', () => ({
  useMarketBundle: () => ({ phase: { phase: 'error' }, stale: null, reload: () => {} }),
}))
type Market = Parameters<typeof PhoneHome>[0]['market']
function render(path = '/', market: Market = { phase: 'error', bundle: null }, layout = PhoneHome, config = DATA_CONFIG) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] },
    createElement(DataVersionProvider, { config, children: createElement(LanguageProvider, {
      children: createElement(layout, { market, demo: true }),
    }) })))
}
const css = readFileSync(new URL('../src/features/overview/phoneHome.css', import.meta.url), 'utf8').replaceAll('\r\n', '\n')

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
    for (const text of ['+25%', '34.81', '48.58', 'Official category: Data scientists', 'Statistics Canada', 'Data temporarily unavailable',
      '/course-map?program=stats-major', 'href="/planner"', 'href="/resources"', 'href="/opportunities"', 'href="/market?view=official"']) {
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
  it.each([
    ['en', 'Workshop', 'Data &amp; AI', 'Club in your field'],
    ['zh', '工作坊', '数据与 AI', '专业相关社团'],
    ['fr', 'Atelier', 'Données et IA', 'Club de votre domaine'],
  ])('renders the same three recommended groups, short labels and restrictions in %s on both layouts', (lang, workshop, topic, club) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-12-31T12:00:00Z'))
      vi.stubGlobal('window', { location: { search: '?lang=' + lang } })
      const bundle: UtscBundle = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8'))
      const base = bundle.opportunities[0]
      const row = (id: string, day: string, changes: Partial<Opportunity> = {}): Opportunity => ({
        ...base, opportunity_id: id, title: 'TEST_' + id, source_url: 'https://utsc.utoronto.ca/test/' + id,
        registration_url: null, source_post_id: null, organizer_id: 'other', topic_ids: [],
        eligibility_note: null, start_precision: 'date', start_date: day, start_at: null,
        end_precision: 'unknown', end_date: null, end_at: null, deadline_precision: 'unknown', deadline_date: null, deadline_at: null, ...changes,
      })
      bundle.opportunities = [
        row('far', '2027-02-06', { topic_ids: [], eligibility_note: 'Only registered members' }),
        row('club_session_late', '2027-01-10', { source_post_id: 'series' }),
        row('club_session_first', '2027-01-02', { source_post_id: 'series', eligibility_note: 'Management Co-op students only; waitlist available' }),
        row('next', '2027-01-03', { topic_ids: ['data_ai'], registration_url: 'https://utsc.utoronto.ca/test/register' }),
        row('third', '2027-01-04', { organizer_id: 'amacss_utsc' }),
      ]
      const config = { ...DATA_CONFIG, courseBundlePath: '/same', opportunitiesBundlePath: '/same', marketBundlePath: '/same', pathwaysBundlePath: '/same' }
      for (const layout of [PhoneHome, DesktopHome]) {
        const html = render('/', { phase: 'ok', bundle }, layout, config)
        for (const label of [workshop, topic, club, 'Management Co-op students only; waitlist available', 'href="https://utsc.utoronto.ca/test/club_session_first"', 'href="https://utsc.utoronto.ca/test/register"']) expect(html).toContain(label)
        expect(html).not.toContain('TEST_far')
        expect(html).not.toContain('TEST_club_session_late')
        const titles = [...html.matchAll(/TEST_(club_session_first|next|third)/g)].map(match => match[1])
        expect(titles).toEqual(['club_session_first', 'next', 'third'])
      }
    } finally {
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })

  it('styles phones only, with room for short screens, night mode and reduced motion', () => {
    expect(css).toContain('@media (max-width: 820px) {')
    expect(css).toContain('(max-height: 600px)')
    expect(css).toContain(':root[data-theme=night] .phone-home')
    expect(css).toContain('(prefers-reduced-motion: no-preference)')
  })
})
