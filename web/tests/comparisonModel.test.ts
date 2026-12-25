import { describe, expect, it } from 'vitest'
import { compareSchedules, comparisonSlots, replaceSlot, summarize, toolEvidence } from '../src/features/planner/comparisonModel'
import { createPlannerState, type PlannerState } from '../src/features/planner/model'
import { plannerLabels } from '../src/features/planner/plannerLabels'
import en from '../src/features/planner/en'
import zh from '../src/features/planner/zh'
import fr from '../src/features/planner/fr'

const make = (name: string, startYear: number, terms: PlannerState['terms'], years: 4 | 5 = 4) =>
  summarize({ id: name, name, plan: { ...createPlannerState(), startYear, years, terms } })

describe('plan comparison', () => {
  it('uses calendar requirements and breadth for non-CS plans without adding skill evidence', () => {
    const plan = summarize({ id: 'electives', name: 'Electives', plan: {
      ...createPlannerState(), completed: ['SOCA05H3', 'HLTB30H3', 'FLMB77H3'],
      terms: { '2-fall': ['BIOB12H3', 'BIOB33H3', 'ANTC22H3'] },
    } })
    expect(plan.breadth).toEqual({ done: 3, count: 4 })
    expect(plan.topics).toEqual([])
    expect(plan.tools).toEqual([])
    expect(plan.issues.filter(i => i.kind === 'corequisite')).toHaveLength(2)
    for (const lang of ['en', 'zh', 'fr'] as const) {
      const messages = { en, zh, fr }[lang]
      const { issueText } = plannerLabels(messages, lang)
      const labels = plan.issues.map(issueText).join(' ')
      expect(labels).toContain(messages.otherConditions)
      expect(labels).toContain('HLTA20H3')
      expect(labels).toContain('BIOB10H3')
      expect(labels).not.toMatch(/undefined|\{\w+\}/)
    }
  })

  it('starts with the active plan and retains the chosen pair when swapping in the third plan', () => {
    const ids = ['A', 'B', 'C', 'D']
    const slots = comparisonSlots(ids, 'B')
    expect(slots).toEqual(['B', 'A', 'C'])
    const next = replaceSlot(slots, 1, 'C')
    expect(next).toEqual(['B', 'C', 'A'])
    expect(comparisonSlots(ids, 'B', next)).toEqual(next)
    expect(replaceSlot(next, 0, 'D')).toEqual(['D', 'C', 'A'])
  })

  it('fills deleted slots without repeating a plan or hiding the active choice', () => {
    expect(comparisonSlots(['A', 'C'], 'A', ['X', 'C', 'C'])).toEqual(['A', 'C'])
    expect(comparisonSlots(['A', 'B', 'C'], 'C', ['A', 'B', 'C'])).toEqual(['C', 'A', 'B'])
  })

  it('retains every source course for a topic, without adding unknown courses to it', () => {
    const plan = make('A', 2026, { '1-fall': ['CSCB20H3', 'ZZZA00H3'], '2-fall': ['CSCC43H3'] })
    expect(plan.sources.get('数据库')).toEqual(['CSCB20H3', 'CSCC43H3'])
    expect(plan.sources.get('Web开发')).toEqual(['CSCB20H3'])
    expect(plan.topics).toHaveLength(2)
  })

  it('preserves course-specific tool evidence and qualifications across terms and sources', () => {
    const groups = toolEvidence(['CSCC43H3', 'CSCB20H3', 'CSCB07H3', 'CSCC01H3'])
    expect(groups.calendar.find(row => row.course.id === 'CSCC43H3')?.tools).toContain('SQL')
    expect(groups.past.find(row => row.course.id === 'CSCB20H3')?.tools).toContain('SQL')
    expect(groups.calendar.find(row => row.course.id === 'CSCB07H3')?.tools).toContain('Java（示例）')
    expect(groups.reported.find(row => row.course.id === 'CSCB07H3')?.course.term).toEqual('2026 秋')
    expect(groups.reported.find(row => row.course.id === 'CSCC01H3')?.tools).not.toContain('UML')
    expect(toolEvidence(['STAB52H3'])).toEqual({ calendar: [], reported: [], past: [] })
  })

  it('aligns the actual year and season, including a shorter plan with a later start', () => {
    const a = make('A', 2025, { '1-fall': ['CSCA08H3'], '2-winter': ['CSCB07H3'], '5-summer': ['MATC58H3'] }, 5)
    const b = make('B', 2026, { '1-fall': ['CSCA08H3'], '1-winter': ['CSCB07H3'], '4-summer': ['MATC58H3'] })
    const { rows, counts, categories } = compareSchedules([a, b])
    expect(rows).toHaveLength(15)
    expect(rows[0].cells).toEqual([['CSCA08H3'], null])
    expect(rows.at(-1)?.cells).toEqual([['MATC58H3'], ['MATC58H3']])
    expect(categories.get('CSCA08H3')).toBe('moved')
    expect(counts).toEqual({ same: 2, moved: 1, some: 0, unique: 0 })
  })

  it('counts each code once in a three-way comparison and treats a move as a difference', () => {
    const a = make('A', 2026, { '1-fall': ['CSCA08H3', 'STAB52H3', 'MATA22H3', 'MATA31H3'] })
    const b = make('B', 2026, { '1-fall': ['CSCA08H3', 'MATA22H3'], '2-fall': ['MATA31H3'] })
    const c = make('C', 2026, { '1-fall': ['CSCA08H3'] })
    const { counts, categories } = compareSchedules([a, b, c])
    expect(counts).toEqual({ same: 1, some: 1, unique: 1, moved: 1 })
    expect(categories.get('MATA22H3')).toBe('some')
    expect(categories.get('MATA31H3')).toBe('moved')
    expect(compareSchedules([a, b]).categories.get('MATA22H3')).toBe('same')
  })

  it('uses the integrated course map, separates reported tools and includes planner warnings', () => {
    const a = make('A', 2026, { '2-fall': ['CSCC43H3', 'CSCB20H3', 'STAB52H3'] })
    expect(a.tools).toContain('SQL')
    expect(a.reported).toContain('MySQL')
    expect(a.topics.filter(t => t === '数据库')).toHaveLength(1)
    expect(a.reported).not.toContain('R')
    expect(a.issues.some(i => i.kind === 'order')).toBe(true)
  })
})
