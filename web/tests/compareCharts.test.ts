import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LanguageProvider } from '../src/i18n/LanguageContext'
import { CompareChart } from '../src/features/market/CompareChart'
import { assignColors, defaultRoles, skillBars } from '../src/features/market/compareCharts'
import type { CanonicalRoleId } from '../src/features/market/criteria'
import type { RoleComparisonRow } from '../src/features/market/stats'

const row = (roleId: CanonicalRoleId, d: number, counts: Record<string, number>): RoleComparisonRow => ({
  roleId,
  stats: {
    f: d, d, descriptionCoverage: 1, soft: [],
    notAnalyzable: { missing: 0, unavailable: 0, presentButNotAnalyzable: 0 },
    technical: Object.entries(counts).map(([skillId, n]) => ({ skillId, n, rate: d ? n / d : null })),
  },
})

describe('role comparison chart', () => {
  it('opens on the roles with the most usable descriptions, and on none when fewer than two have any', () => {
    const count = (roleId: CanonicalRoleId, count: number, d: number) => ({ roleId, count, d })
    expect(defaultRoles({ roleDistribution: [
      count('data_analyst', 9, 2), count('business_analyst', 9, 0), count('data_engineer', 4, 4), count('bi_analyst', 9, 9),
      count('data_scientist', 5, 4), count('data_engineer', 1, 1),
    ] })).toEqual(['data_scientist', 'data_engineer', 'data_analyst'])
    expect(defaultRoles({ roleDistribution: [count('data_analyst', 9, 2), count('bi_analyst', 9, 0)] })).toEqual([])
  })

  it('uses each role’s own denominator, omits unmentioned skills and keeps missing rates null', () => {
    const groups = skillBars([
      row('data_analyst', 4, { sql: 3, python: 1, excel: 0 }),
      row('bi_analyst', 10, { sql: 5, python: 6, excel: 0 }),
      row('data_engineer', 0, { sql: 0, python: 0, excel: 0 }),
    ], 'technical')
    expect(groups.map(group => group.skillId)).toEqual(['python', 'sql'])
    expect(groups[1].bars.map(({ n, d, rate }) => [n, d, rate])).toEqual([[3, 4, .75], [5, 10, .5], [0, 0, null]])
  })

  it('keeps a role’s colour when others change, and drops colour when there are too many roles', () => {
    const first = assignColors(new Map(), ['data_analyst', 'bi_analyst', 'data_engineer'])
    const second = assignColors(first, ['bi_analyst', 'data_engineer'])
    expect([...second]).toEqual([['bi_analyst', 2], ['data_engineer', 3]])
    expect(assignColors(second, ['data_scientist', 'bi_analyst', 'data_engineer']).get('data_scientist')).toBe(1)
    expect(assignColors(second, ['data_analyst', 'business_analyst', 'bi_analyst', 'data_engineer']).size).toBe(0)
  })

  it('distinguishes a measured zero from no analyzable descriptions in both chart modes', () => {
    const rows = [row('data_analyst', 10, { sql: 3, python: 2, excel: 1 }),
      row('bi_analyst', 10, { sql: 0, python: 0, excel: 0 }),
      row('data_engineer', 0, { sql: 0, python: 0, excel: 0 })]
    const render = (sample: RoleComparisonRow[]) =>
      renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CompareChart, {
        rows: sample, groups: skillBars(sample, 'technical'), skills: [], drawing: '', title: 'chart',
      })))
    const rings = render(rows)
    expect(rings.match(/class="cc-outline"/g)).toHaveLength(2)
    expect(rings.match(/class="cc-ring"/g)).toHaveLength(3)
    expect(rings).toContain('0%')
    expect(rings).toContain('no analyzable data')
    const bubbles = render([...rows, row('data_scientist', 10, { sql: 5, python: 0, excel: 0 })])
    expect(bubbles).toContain('cc-bubbles')
    expect(bubbles).toContain('0%')
    expect(bubbles).toContain('no analyzable data')
  })
  it('renders radar and rings for up to three roles, and the bubble table for four or more', () => {
    const counts = { a: 9, b: 8, c: 7, d: 6, e: 5, f: 4, g: 3 }
    const roles: CanonicalRoleId[] = ['data_analyst', 'bi_analyst', 'data_engineer', 'data_scientist']
    const chart = (count: number) => {
      const rows = roles.slice(0, count).map(role => row(role, 10, counts))
      return renderToStaticMarkup(createElement(LanguageProvider, null, createElement(CompareChart, {
        rows, groups: skillBars(rows, 'technical'), skills: [], drawing: '', title: 'chart',
      })))
    }
    const three = chart(3), four = chart(4)
    expect([three.match(/class="cc-outline"/g)?.length, three.match(/class="cc-ring"/g)?.length]).toEqual([3, 18])
    expect(three).not.toContain('cc-bubbles')
    expect(four).toContain('cc-bubbles')
    expect(four).not.toMatch(/cc-radar|cc-rings/)
    // The finished chart is what gets rendered; hiding happens only while drawing.
    expect(three + four).not.toContain('style=')
  })
})
