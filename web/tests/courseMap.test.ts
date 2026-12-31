import { describe, expect, it } from 'vitest'
import { COURSE_BY_ID, COURSE_MAP, matchesCourse } from '../src/features/planner/courseMap'
import { SAMPLE_COURSES } from '../src/features/planner/sampleData'

function results(query: string) {
  return COURSE_MAP.filter(course => matchesCourse(course, query)).map(course => course.id)
}

describe('2026–27 course mappings', () => {
  it('uses the same 120 unique course codes and titles as the planner and covers 56 distinct topics', () => {
    expect(COURSE_MAP).toHaveLength(120)
    expect(COURSE_BY_ID.size).toBe(COURSE_MAP.length)
    for (const { id, title } of SAMPLE_COURSES) {
      expect(COURSE_BY_ID.get(id)).toMatchObject({ id, title })
    }
    expect(new Set(COURSE_MAP.flatMap(course => course.topics)).size).toBe(56)
  })

  it('keeps calendar tools distinct from examples reported for individual terms', () => {
    const course = COURSE_BY_ID.get('CSCB07H3')!
    expect(course.calendar.join(' ')).toContain('Java')
    expect(course.review.join(' ')).toContain('C++')
    expect(course.term).toContain('2026')
    expect(results('Git')).not.toContain(course.id)
  })

  it('does not turn unresolved tool guesses into searchable skills', () => {
    const pending = COURSE_MAP.filter(course => course.scope === '待确认')
    expect(pending).toHaveLength(11)
    for (const course of pending) {
      expect([...course.calendar, ...course.review]).toEqual([])
    }
    expect(results('Python')).not.toContain('STAD68H3')
    expect(results('CUDA')).not.toContain('CSCD60H3')
    expect(results('Maple')).not.toContain('MATC32H3')
  })

  it('keeps the calendar topic on MATB41 and replaces the generic theory tag on STAD78', () => {
    expect(COURSE_BY_ID.get('MATB41H3')?.topics).toContain('优化')
    const theory = COURSE_BY_ID.get('STAD78H3')!
    expect(theory.topics).toContain('机器学习理论')
    expect(theory.topics).not.toContain('理论基础')
  })
})

describe('course and skill search', () => {
  it('matches short codes, official titles and tools from either source regardless of case', () => {
    expect(results('')).toHaveLength(120)
    expect(results('cscb58')).toEqual(['CSCB58H3'])
    expect(results('Computer Organization')).toContain('CSCB58H3')
    expect(results('sql')).toEqual(expect.arrayContaining(['CSCB20H3', 'CSCC43H3']))
    expect(results('PyThOn')).toContain('CSCA20H3')
  })

  it('treats R and C as languages instead of single letters in names, course codes or C++', () => {
    const r = results('R')
    expect(r).toContain('STAA57H3')
    expect(r).not.toContain('STAB52H3')
    expect(r).not.toContain('CSCA08H3')
    const c = results('C')
    expect(c).toContain('CSCA48H3')
    expect(c).not.toContain('CSCA08H3')
    expect(c).not.toContain('CSCB07H3')
    expect(results('C++')).toContain('CSCB07H3')
  })

  it.each(['优化', 'optimization', 'optimisation'])('finds a topic absent from the title using %s', query => {
    expect(results(query)).toContain('MATB41H3')
  })
})
