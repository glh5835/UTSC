import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { OpportunityFilters } from '../src/features/opportunities/OpportunityFilters'
import { EMPTY_OPPORTUNITY_FILTER, type OpportunityFilter } from '../src/features/opportunities/criteria'
import { TOPIC_IDS, TOPIC_LABELS, TYPE_GROUPS, TYPE_LABELS } from '../src/features/weekly/eventUpdates'
import type { Lang } from '../src/i18n/lang'

const locale = vi.hoisted(() => ({ lang: 'en' as Lang }))
vi.mock('../src/i18n/LanguageContext', () => ({ useLanguage: () => locale }))
vi.mock('../src/components/Pocket', () => ({ useCompact: () => true }))
// Render the actual "More filters" content without opening a browser dialog.
vi.mock('../src/features/catalog/FilterSheet', () => ({
  FilterSheet: ({ children, value }: {
    value: OpportunityFilter
    children: (draft: OpportunityFilter, change: () => void) => ReactNode
  }) => children(value, () => {}),
}))

it.each(['zh', 'en', 'fr'] as const)('uses the exact opportunity type and topic labels in %s', lang => {
  locale.lang = lang
  const html = renderToStaticMarkup(createElement(OpportunityFilters, {
    filter: EMPTY_OPPORTUNITY_FILTER,
    facetsFor: () => ({
      allTypes: 1, formats: {},
      types: Object.fromEntries(TYPE_GROUPS.map(key => [key, 1])),
      topics: Object.fromEntries(TOPIC_IDS.map(key => [key, 1])),
    }),
    count: () => 1, isPackaged: false, update: () => {},
  }))
  const text = html.replace(/<[^>]*>/g, ' ').replaceAll('&amp;', '&')
  expect(Object.keys(TYPE_LABELS)).toEqual(TYPE_GROUPS)
  expect(Object.keys(TOPIC_LABELS)).toEqual(TOPIC_IDS)
  for (const labels of [...Object.values(TYPE_LABELS), ...Object.values(TOPIC_LABELS)]) {
    expect(labels[lang]?.trim()).toBeTruthy()
    expect(text).toContain(labels[lang])
  }
})
