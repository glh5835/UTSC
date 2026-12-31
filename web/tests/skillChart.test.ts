import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { Skill } from '../src/data/types'
import { LanguageProvider } from '../src/i18n/LanguageContext'
import { MarketSkillStatsPanel } from '../src/features/market/MarketReportPanels'
import type { MarketStats } from '../src/features/market/stats'

const render = (counts: number[], d: number, category: 'technical' | 'soft' = 'technical') => {
  const rows = counts.map((n, index) => ({ skillId: 's' + index, n, rate: d ? n / d : null }))
  const stats: MarketStats = {
    f: d, d, descriptionCoverage: 1, technical: [], soft: [], [category]: rows,
    notAnalyzable: { missing: 0, unavailable: 0, presentButNotAnalyzable: 0 },
  }
  const skills = rows.map(row => ({ skill_id: row.skillId, label: 'Skill ' + row.skillId, category })) as Skill[]
  return renderToStaticMarkup(createElement(LanguageProvider, null, createElement(MemoryRouter, null,
    createElement(MarketSkillStatsPanel, { stats, skills, category }))))
}
const count = (html: string, text: string) => html.split(text).length - 1

describe('market skill charts', () => {
  it('ranks the top three as rings and every other mentioned skill as a bar', () => {
    const html = render([90, 80, 70, 60, 50, 40, 30, 20, 0], 100)
    expect([count(html, 'data-grow="ring"'), count(html, 'data-grow="bar"')]).toEqual([3, 5])
    for (const n of [90, 80, 70, 60, 50, 40, 30, 20]) {
      expect(html).toContain('>' + n + '/100<')
      expect(html).toContain('>' + n + '.0%<')
    }
    expect(count(html, 'href="/resources?q=Skill+s')).toBe(8)
    expect(html).not.toContain('Skill s8')
  })

  it('gives equal counts the same rank and leaves out an empty bar list', () => {
    const ranks = (html: string) => [...html.matchAll(/market-rank">(\d+)</g)].map(match => match[1])
    expect(ranks(render([9, 7, 7, 5, 5, 1], 20))).toEqual(['1', '2', '2', '4', '4', '6'])
    expect(render([20, 5], 20)).not.toContain('market-bars')
  })

  it('shows no chart without analyzable descriptions or mentions', () => {
    for (const html of [render([0], 0), render([0], 20)]) expect(html).not.toMatch(/data-grow/)
  })

  it('gives technical and soft skills their own colour', () => {
    expect(render([3, 2, 1], 20)).toContain('class="market-ranking" data-color="1"')
    expect(render([3, 2, 1], 20, 'soft')).toContain('class="market-ranking" data-color="3"')
  })
})
