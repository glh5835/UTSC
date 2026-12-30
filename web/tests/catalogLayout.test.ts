import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { useCompact } from '../src/components/Pocket'
import type { UtscBundle } from '../src/data/types'
import { FilterPanel } from '../src/features/market/FilterPanel'
import { EMPTY_FILTER, type MarketFilter } from '../src/features/market/criteria'
import { SkillCombinations } from '../src/features/market/SkillCombinations'
import { OpportunityFilters, opportunityCategoryOptions } from '../src/features/opportunities/OpportunityFilters'
import { EMPTY_OPPORTUNITY_FILTER } from '../src/features/opportunities/criteria'
import { PathwayRole, PathwaySkills } from '../src/features/pathways/PathwayChoices'
import { roleSkillOverview } from '../src/lib/recommend'

vi.mock('../src/components/Pocket', () => ({ useCompact: vi.fn() }))
vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => ({ lang: 'zh', t: (key: string) => key }) }))

const bundle: UtscBundle = JSON.parse(readFileSync(new URL('../public/demo/a5-opportunities-demo.json', import.meta.url), 'utf8'))

it('keeps the mobile search and applied opportunity summary outside the closed sheet', () => {
  vi.mocked(useCompact).mockReturnValue(true)
  const update = vi.fn(), count = vi.fn(), facetsFor = vi.fn()
  const filter = { ...EMPTY_OPPORTUNITY_FILTER, q: 'AI', time: '30' as const, formats: ['online'], types: ['talk'] }
  const categories = opportunityCategoryOptions(filter, { allTypes: 1, types: { talk: 1 }, formats: {}, topics: {} }, 'zh', update)
  const html = renderToStaticMarkup(createElement(OpportunityFilters, {
    filter, categories, update, count, facetsFor, isPackaged: false,
  }))
  expect(html).toContain('value="AI"')
  expect(html).toContain('aria-haspopup="dialog"')
  expect(html).toContain('未来 30 天')
  expect(html).toContain('aria-label="活动类型 · 讲座与工作坊"')
  expect(html).toContain('class="cf-badge">2')
  expect(html).not.toMatch(/<fieldset|<details|<dialog/)
  expect(update).not.toHaveBeenCalled()
  expect(count).not.toHaveBeenCalled()
  expect(facetsFor).not.toHaveBeenCalled()
})

it('counts comparison roles in the mobile sheet and keeps the desktop filter independent of the inline role picker', () => {
  const filter: MarketFilter = { ...EMPTY_FILTER, roles: ['data_analyst', 'data_engineer'], postedTo: '2026-11-01' }
  const onChange = vi.fn()
  for (const compact of [true, false]) {
    vi.mocked(useCompact).mockReturnValue(compact)
    const html = renderToStaticMarkup(createElement(FilterPanel, { bundle, filter, onChange, compareMode: true }))
    expect(html).toContain('class="cf-badge">' + (compact ? '3' : '1'))
    expect(html).toContain('2026-11-01')
    expect(html.includes('方向与筛选')).toBe(compact)
  }
  expect(onChange).not.toHaveBeenCalled()
})

it('keeps the chosen path and checked target across wide and compact renderings', () => {
  const overview = roleSkillOverview(bundle, 'data_analyst')
  const targets = [overview.rows[0].skill.skill_id]
  const toggle = vi.fn()
  for (const compact of [true, false]) {
    vi.mocked(useCompact).mockReturnValue(compact)
    const role = renderToStaticMarkup(createElement(PathwayRole, { role: 'data_analyst', onChange: vi.fn() }))
    expect(role).toContain(compact ? 'value="data_analyst" selected=""' : 'checked=""')
    const html = renderToStaticMarkup(createElement(PathwaySkills, { overview, targets, toggle }))
    expect(html.includes('<table')).toBe(!compact)
    expect(html.match(/checked=""/g)).toHaveLength(1)
    expect(html.match(/type="checkbox"/g)).toHaveLength(overview.rows.filter(row => row.stat.n).length)
  }
  expect(toggle).not.toHaveBeenCalled()
})

it('limits the skill combinations preview and offers the searchable list separately', () => {
  const html = renderToStaticMarkup(createElement(SkillCombinations, { bundle, filter: EMPTY_FILTER }))
  expect(html.match(/scope="row"/g)).toHaveLength(5)
  expect(html).toContain('aria-expanded="false"')
  expect(html).not.toMatch(/<td>1\//)
  expect(html).toContain('查看全部组合')
  expect(html).toContain('aria-haspopup="dialog"')
})

it('does not mistake an isolated skill pair for a recurring combination', () => {
  const html = renderToStaticMarkup(createElement(SkillCombinations, {
    bundle: { ...bundle, market_jobs: bundle.market_jobs.slice(0, 1) }, filter: EMPTY_FILTER,
  }))
  expect(html).toContain('market.noRepeatedPairs')
  expect(html).not.toContain('<table')
})
