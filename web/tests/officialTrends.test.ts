import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { OfficialTrends } from '../src/features/market/OfficialTrendsChart'
import { outlookLevels } from '../src/features/market/OutlookGuide'
import data from '../src/data/official_market.json'
import {
  defaultLines,
  getRecentAverage,
  hasVacancyData,
  maxLines,
  rankOccupations,
  toggleLine,
  getTrendSummary,
  getQuarterlyTrend,
  getOccupations,
  isLowQuality,
} from '../src/features/market/officialTrends'

const mock = vi.hoisted(() => ({ lang: 'zh' as 'zh' | 'en' | 'fr' }))
vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => ({ lang: mock.lang, t: (key: string) => key }) }))

describe('Official market trends', () => {
  it('calculates growth for Canadian data scientists', () => {
    const result = getTrendSummary('21211', 'Canada')

    expect(result.comparable).toBe(true)
    expect(result.previousAverage).toBe(1202.5)
    expect(result.recentAverage).toBe(1502.5)
    expect(result.changePercent).toBeCloseTo(24.948, 2)
  })

  it('calculates decline for Canadian database analysts', () => {
    const result = getTrendSummary('21223', 'Canada')

    expect(result.comparable).toBe(true)
    expect(result.changePercent).toBeLessThan(0)
    expect(Math.round(result.changePercent!)).toBe(-12)
  })

  it('does not compare incomplete Ontario web developer data', () => {
    const result = getTrendSummary('21234', 'Ontario')

    expect(result.comparable).toBe(false)
    expect(result.changePercent).toBeNull()
  })

  it('handles occupations without historical data', () => {
    const result = getTrendSummary('41220', 'Canada')

    expect(result.comparable).toBe(false)
    expect(result.latestVacancies).toBeNull()
    expect(result.changePercent).toBeNull()
  })

  it('identifies low-quality observations', () => {
    expect(isLowQuality('D')).toBe(false)
    expect(isLowQuality('E')).toBe(true)
    expect(isLowQuality('A')).toBe(false)
    expect(isLowQuality('B')).toBe(false)
    expect(isLowQuality('C')).toBe(false)
  })

  it('preserves missing observations as null', () => {
    const quarters = getQuarterlyTrend('21234', 'Ontario')
    const missing = quarters.find(q => q.quarter === '2024-Q4')

    expect(missing?.vacancies).toBeNull()
  })

  it('starts historical trends in 2024 Q1', () => {
    const quarters = getQuarterlyTrend('21211', 'Canada')

    expect(quarters[0].quarter).toBe('2024-Q1')
  })

  it('filters occupations by statistics background', () => {
    const results = getOccupations('statistics')
    const codes = results.map(o => o.noc_2021)

    expect(codes).toContain('21211')
    expect(codes).toContain('21210')
    expect(codes).not.toContain('21234')
  })
})

describe('Occupations on the trend chart', () => {
  it('draws the five with the most vacancies first', () => {
    const lines = defaultLines('computer_science', 'Canada')
    expect(Object.values(lines).sort()).toEqual([0, 1, 2, 3, 4])
    expect(Object.keys(lines).sort()).toEqual(rankOccupations('computer_science', 'Canada').slice(0, maxLines).map(o => o.noc_2021).sort())
    expect(Object.keys(defaultLines('statistics', 'Canada'))).toHaveLength(5)
  })

  it('never draws an occupation without vacancy data', () => {
    expect(hasVacancyData('41220', 'Canada')).toBe(false)
    expect(rankOccupations('mathematics', 'Canada').at(-1)?.noc_2021).toBe('41220')
    expect(defaultLines('mathematics', 'Canada')).not.toHaveProperty('41220')
  })

  it('keeps the colours of the others when one is swapped', () => {
    const lines = { a: 0, b: 1, c: 2, d: 3, e: 4 }
    expect(toggleLine(lines, 'f')).toBe(lines)
    expect(toggleLine(toggleLine(lines, 'b'), 'f')).toEqual({ a: 0, c: 2, d: 3, e: 4, f: 1 })
  })

  it('shows the published average only when all four quarters are available', () => {
    expect(getRecentAverage('21211', 'Canada')).toBe(1502)
    expect(getRecentAverage('21234', 'Ontario')).toBe(176)
    expect(getRecentAverage('21230', 'Ontario')).toBeNull()
  })

  it('compares every occupation of the program and explains the ratings in each language', () => {
    for (const lang of ['zh', 'en', 'fr'] as const) {
      mock.lang = lang
      const html = renderToStaticMarkup(createElement(OfficialTrends))
      expect(html.match(/type="checkbox"/g)).toHaveLength(5)
      expect(html.match(/class="ot-line"/g)).toHaveLength(5)
      for (const level of outlookLevels) expect(html).toContain(level.meaning[lang])
      expect(html).not.toMatch(/NaN|undefined|Infinity/)
    }
  })

  it('names every rating that the snapshot uses', () => {
    const known = outlookLevels.map(level => level.rating)
    for (const row of data.toronto) if (row.outlook_rating !== null) expect(known).toContain(row.outlook_rating)
  })

  it('tells lines apart by highlighting instead of dashes', () => {
    const css = readFileSync(new URL('../src/features/market/officialTrends.css', import.meta.url), 'utf8')
    expect(css).toContain('.ot-line.is-highlighted path')
    expect(css).toContain('.ot-line.is-dimmed')
    expect(css.match(/\.ot-line[^{]*\{[^}]*dasharray/)).toBeNull()
  })
})
