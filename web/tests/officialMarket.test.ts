import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import Ajv from 'ajv/dist/2020'
import addFormats from 'ajv-formats'
import schema from './fixtures/official-market.schema.json'
import data from '../src/data/official_market.json'
import { OfficialView } from '../src/features/market/OfficialMarket'

vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => ({ lang: 'zh' }) }))

function view(noc: string, region: string, trends: boolean) {
  return renderToStaticMarkup(createElement(OfficialView, { noc, region, trends, setNoc: vi.fn(), setRegion: vi.fn() }))
}

it('validates the independent official snapshot and renders each NOC and region', () => {
  const validate = addFormats(new Ajv({ strict: false })).compile(schema)
  expect(validate(data), JSON.stringify(validate.errors)).toBe(true)
  expect(data.vacancies).toHaveLength(24)
  expect(data.toronto).toHaveLength(13)
  for (const row of data.vacancies) {
    const html = view(row.noc_2021, row.region, true)
    expect(html).not.toContain('2023-Q')
    expect(html).toContain('<span>2024-Q1</span>')
    expect(html).toContain('<span>2026-Q3</span>')
    expect(html.match(/<li>/g)).toHaveLength(11)
    const overview = view(row.noc_2021, row.region, false)
    expect(overview).toContain('近四季平均空缺')
    if (row.average_offered_hourly_wage != null)
      expect(overview).toContain(row.average_offered_hourly_wage.toFixed(2))
  }
  for (const city of data.toronto) {
    expect(view(city.noc_2021, 'Ontario', false)).toContain(city.hourly_wage_median.toFixed(2))
  }
})

it('omits absent notes and empty related fields without hiding missing statistics', () => {
  const html = view('21231', 'Canada', false)
  expect(html).not.toContain('<p class="note">暂无数据</p>')
  expect(html).not.toContain('相关专业 · 无')
})

it('leaves an unpublished quarter blank and flags low reliability', () => {
  const html = view('21234', 'Ontario', true)
  expect(html).toContain('<span>2024-Q4</span><span class="bar-track"></span><strong>暂无数据</strong>')
  expect(html).toContain('数据不够可靠，谨慎参考')
})

it('keeps Toronto wages and outlook for teachers without a vacancy series', () => {
  for (const region of ['Canada', 'Ontario']) {
    const html = view('41220', region, false)
    expect(html).toContain('暂无数据')
    expect(html).toContain('48.08')
    expect(html).toContain('一般 (3/5)')
    expect(view('41220', region, true)).toContain('暂无数据')
  }
})
