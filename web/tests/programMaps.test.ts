import { describe, expect, it } from 'vitest'
import { CALENDAR_COURSE_RULES, CALENDAR_COURSES } from '../src/features/planner/calendarCourses'
import { LEVELS, PROGRAM_MAPS, laterCourses, programRoles, relationsOf } from '../src/features/planner/programMaps'

const catalog = new Set(CALENDAR_COURSES.map(course => course.id))

describe('course maps', () => {
  it('lists only current UTSC courses, once per role, on a known level', () => {
    expect(new Set(PROGRAM_MAPS.map(program => program.id)).size).toBe(PROGRAM_MAPS.length)
    for (const program of PROGRAM_MAPS) {
      expect(new Set(program.required).size, program.id).toBe(program.required.length)
      for (const id of programRoles(program).keys()) {
        expect(catalog.has(id), `${program.id} ${id}`).toBe(true)
        expect(LEVELS).toContain(id[3])
      }
      for (const { courses } of program.choices) {
        expect(courses.some(id => program.required.includes(id)), program.id).toBe(false)
      }
    }
  })

  it('matches the credits the calendar assigns to fixed requirements', () => {
    // Total credits, less the writing course and any open electives the map leaves out.
    const credits = Object.fromEntries(PROGRAM_MAPS.map(({ id, required, choices }) =>
      [id, required.length / 2 + choices.reduce((sum, item) => sum + item.credits, 0)]))
    expect(credits).toEqual({
      'stats-ml-ds': 13 - .5 - 1.5, 'stats-finance': 13 - .5, 'stats-science': 13 - .5, 'stats-major': 8 - 1.5 - 1.5,
      'cs-ai': 13.5 - .5 - .5, 'cs-software': 13.5 - .5, 'cs-comprehensive': 13.5 - .5 - .5, 'cs-major': 8 - 1,
      'math-specialist': 13.5 - .5 - 2.5, 'math-major': 8.5 - 1,
    })
  })

  it('never requires a course whose in-program route is missing', () => {
    for (const program of PROGRAM_MAPS) {
      const roles = programRoles(program)
      for (const id of program.required) {
        for (const options of CALENDAR_COURSE_RULES[id]?.prerequisites ?? []) {
          expect(options.some(option => roles.has(option)), `${program.id}: ${id} needs ${options}`).toBe(true)
        }
      }
    }
  })

  it('shows direct prerequisites, corequisites and later courses', () => {
    const relations = relationsOf('CSCB63H3', CALENDAR_COURSE_RULES)
    expect(relations.get('CSCB36H3')).toBe('before')
    expect(relations.get('STAB52H3')).toBe('together')
    expect(relations.get('CSCC73H3')).toBe('after')
    expect(relations.has('CSCB63H3')).toBe(false)
    expect(laterCourses('STAB57H3', CALENDAR_COURSE_RULES)).toEqual(expect.arrayContaining(['STAC58H3', 'STAC67H3', 'STAD78H3']))
  })

  it('keeps required courses required when a list repeats them', () => {
    const roles = programRoles(PROGRAM_MAPS.find(program => program.id === 'math-major')!)
    expect(roles.get('MATC01H3')).toBe('choose')
    expect(roles.get('MATC27H3')).toBe('elective')
    expect(programRoles(PROGRAM_MAPS[0]).get('STAD78H3')).toBe('choose')
  })
})
