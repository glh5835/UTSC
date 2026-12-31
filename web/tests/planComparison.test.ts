import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { PlanComparison } from '../src/features/planner/PlanComparison'
import { ComparisonDetail, type Detail } from '../src/features/planner/ComparisonDetail'
import { summarize } from '../src/features/planner/comparisonModel'
import { createPlannerState } from '../src/features/planner/model'

vi.mock('../src/i18n/LanguageContext', () => ({
  useLanguage: () => ({ lang: 'zh', t: (key: string) => key }),
}))

const plans = [
  { id: 'a', name: 'A', plan: { ...createPlannerState(), completed: ['CSCA08H3'], terms: { '1-fall': ['CSCC43H3', 'CSCB07H3'] } } },
  { id: 'b', name: 'B', plan: { ...createPlannerState(), terms: { '1-fall': ['CSCC43H3'] } } },
  { id: 'c', name: 'C', plan: createPlannerState() },
]
function table(count: 2 | 3, different: boolean) {
  return renderToStaticMarkup(createElement(PlanComparison, {
    plans, activeId: 'a', preferences: { count, different, ids: ['a', 'b', 'c'] }, onEdit: vi.fn(),
  }))
}
function panel(detail: Detail) {
  return renderToStaticMarkup(createElement(ComparisonDetail, {
    plans, columns: plans.slice(0, 2).map(summarize), detail, show: vi.fn(), visibleTerms: new Set<number>(),
    jumpToTerm: vi.fn(), termName: () => '秋季', credit: () => '0.5 学分',
  }))
}

describe('comparison controls', () => {
  it('uses accessible dialog buttons in fixed table cells and offers a replacement for either slot', () => {
    const html = table(2, false)
    expect(html).not.toContain('<details')
    expect(html).toContain('aria-label="A · 知识点 2"')
    expect(html).toContain('aria-label="A · 已修课程 1 · 0.5 学分"')
    expect(html).toContain('aria-label="更换第 2 列方案"')
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).toContain('aria-label="CSCC43H3 · A')
  })

  it('calculates differences over only the displayed columns', () => {
    expect(table(2, true)).not.toContain('aria-label="CSCC43H3 · A')
    expect(table(3, true)).toContain('aria-label="CSCC43H3 · A')
    expect(table(3, true)).not.toContain('aria-label="更换第 2 列方案"')
  })

  it('keeps sources, evidence and course links in the detail surface', () => {
    const topics = panel({ id: 'a', view: 'topics' })
    expect(topics).toContain('数据库')
    expect(topics).toContain('课程详情 · CSCC43H3')
    expect(topics).toContain('>C</button>')
    const tools = panel({ id: 'a', view: 'tools' })
    expect(tools).toContain('校历提及')
    expect(tools).toContain('Java（示例）')
    expect(tools).toContain('学期差异 · 2026 秋')
    const course = panel({ id: 'a', view: 'topics', course: 'CSCC43H3' })
    expect(course).toContain('aria-label="返回"')
    expect(course).toContain('https://utsc.calendar.utoronto.ca/course/cscc43h3')
    expect(course).toContain('未安排')
  })
})
