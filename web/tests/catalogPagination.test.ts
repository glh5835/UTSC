import { describe, expect, it } from 'vitest'
import { catalogRange, chooseCategory, pageLinks, setCatalogPage } from '../src/features/catalog/catalogPagination'
import { EMPTY_OPPORTUNITY_FILTER, readOpportunityFilter, writeOpportunityFilter } from '../src/features/opportunities/criteria'

describe('catalog paging after filtering and grouping', () => {
  it.each([[56, 12, 8], [25, 6, 1]])('covers all %i cards once in pages of %i', (total, size, remaining) => {
    const list = Array.from({ length: total }, (_, index) => index)
    const params = new URLSearchParams('skill=sql')
    const restored = []
    for (let i = 1; i <= 5; i++) {
      setCatalogPage(params, i)
      const { page, pages, start, end } = catalogRange(params, list.length, size)
      expect([page, pages]).toEqual([i, 5])
      expect(end - start).toBe(i === 5 ? remaining : size)
      restored.push(...list.slice(start, end))
    }
    expect(restored).toEqual(list)
    setCatalogPage(params, 1)
    expect(params.toString()).toBe('skill=sql')
  })

  it('preserves the original deep link while waiting for a snapshot and clamps expired pages', () => {
    const params = new URLSearchParams('page=4')
    expect(catalogRange(params, 0, 12)).toMatchObject({ start: 0, end: 0 })
    expect(catalogRange(params, 56, 12)).toMatchObject({ page: 4, start: 36, end: 48 })
    expect(catalogRange(params, 13, 12)).toMatchObject({ page: 2, start: 12, end: 13 })
    for (const value of ['-1', '0', '0.2', '3abc', '2e1', 'Infinity', '9'.repeat(30)]) {
      expect(catalogRange(new URLSearchParams({ page: value }), 56, 12).page).toBe(1)
    }
  })

  it('keeps multi-value URL filters intact and resets the page on a new opportunity choice', () => {
    const selection = { ...EMPTY_OPPORTUNITY_FILTER, types: ['competition', 'talk'], time: '30' as const, q: 'Campus' }
    const params = writeOpportunityFilter(selection)
    setCatalogPage(params, 3)
    expect(readOpportunityFilter(params)).toEqual(selection)
    expect(writeOpportunityFilter({ ...readOpportunityFilter(params), time: '7' }).has('page')).toBe(false)
  })

  it('replaces resource type, toggles multiple activity types, and leaves a cancelled draft untouched', () => {
    expect(chooseCategory(['course'], 'tutorial')).toEqual(['tutorial'])
    const initial = ['talk']
    const draft = chooseCategory(initial, 'networking', true)
    expect(draft).toEqual(['talk', 'networking'])
    expect(chooseCategory(draft, 'talk', true)).toEqual(['networking'])
    expect(chooseCategory(draft, '', true)).toEqual([])
    expect(initial).toEqual(['talk'])
  })

  it('retains a short page list with direct access to both ends', () => {
    expect(pageLinks(4, 5)).toEqual([1, 2, 3, 4, 5])
    for (const page of [1, 2, 9, 19, 20]) {
      const links = pageLinks(page, 20)
      expect(links.length).toBeLessThanOrEqual(7)
      expect(links).toEqual(expect.arrayContaining([1, page, 20]))
      const visible = links.filter(Boolean)
      expect(visible).toEqual([...new Set(visible)].sort((a, b) => a - b))
    }
  })
})
