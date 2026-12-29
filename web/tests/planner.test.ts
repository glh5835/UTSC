import { describe, expect, it } from 'vitest'
import type { Course } from '../src/data/types'
import {
  applyProgram, breadthProgress, buildPlannerCatalog, completedCourseCodes, createPlannerState, evaluatePlan, importCompletedCourses,
  parsePlannerState, placeCourse, planTerms, removeCourse, totalCredits, type PlannerRuleSet,
} from '../src/features/planner/model'
import { CALENDAR_COURSES } from '../src/features/planner/calendarCourses'
import { SAMPLE_COURSES, SAMPLE_PROGRAMS, PLANNER_COURSES, PLANNER_RULES } from '../src/features/planner/sampleData'

const catalog = buildPlannerCatalog([], PLANNER_COURSES, false)
const plan = () => createPlannerState(new Date(2026, 11, 23))

describe('2026–27 course directory', () => {
  it('resolves every sample by short code and keeps tentative software out of the skill list', () => {
    expect(SAMPLE_COURSES).toHaveLength(120)
    expect(catalog.size).toBe(2146)
    const mapped = new Set(SAMPLE_COURSES.map(course => course.id))
    expect([...catalog.values()].filter(course => !mapped.has(course.id) && course.skillIds?.length)).toEqual([])
    const codes = SAMPLE_COURSES.map(course => course.id.slice(0, 6)).join(' ')
    const imported = importCompletedCourses(codes, plan(), catalog)
    expect(imported.unknown).toEqual([])
    expect(imported.added).toEqual(SAMPLE_COURSES.map(course => course.id))
    expect(catalog.get('MATC58H3')?.skillIds).toEqual(['python'])
    expect(catalog.get('STAD29H3')?.skillIds).toEqual(['r'])
    expect(catalog.get('CSCB20H3')?.skillIds).toEqual(['sql'])
    for (const id of ['STAB52H3', 'CSCD60H3', 'CSCB07H3', 'MATC32H3', 'STAD68H3']) {
      expect(catalog.get(id)?.skillIds ?? []).toEqual([])
    }
  })

  it('honours an explicitly empty release mapping even when a sample has a skill', () => {
    const published: Course = {
      course_id: 'CSCB20H3', title: 'Introduction to Databases and Web Applications',
      official_url: 'https://utsc.calendar.utoronto.ca/course/cscb20h3', calendar_year: '2026-2027',
      candidate_skill_ids: [], evidence_text: '', verified_at: '2026-12-01', prerequisite_note: null,
    }
    const mixed = buildPlannerCatalog([published], PLANNER_COURSES, false)
    expect(mixed.get(published.course_id)).toMatchObject({ sample: false, skillIds: [] })
  })
})

describe('planner editing and persistence', () => {
  it('starts with a custom four-year plan, optional skills off and term dates crossing calendar years', () => {
    const blank = plan()
    const fourYears = planTerms(blank)
    const fiveYears = planTerms({ ...blank, years: 5 })
    expect(blank.program).toBe('custom')
    expect(blank.showSkills).toBe(false)
    expect(blank.terms).toEqual({})
    expect(fourYears).toHaveLength(12)
    expect(fourYears.slice(0, 3)).toEqual([
      { id: '1-fall', year: 1, season: 'fall', calendarYear: 2026 },
      { id: '1-winter', year: 1, season: 'winter', calendarYear: 2027 },
      { id: '1-summer', year: 1, season: 'summer', calendarYear: 2027 },
    ])
    expect(fiveYears).toHaveLength(15)
    expect(fiveYears.at(-1)?.id).toBe('5-summer')
    expect(createPlannerState(new Date(2027, 7, 31)).startYear).toBe(2026)
    expect(createPlannerState(new Date(2027, 8, 1)).startYear).toBe(2027)
  })

  it('normalizes restored codes, prefers completed and earlier placements, and refuses malformed plans', () => {
    const restored = parsePlannerState({ ...plan(), completed: ['matA31', 'MATA31H3'], terms: {
      '2-summer': ['csca08'], '1-winter': ['matA31H3', 'CSCA08H3', 'csca08'],
    } })
    expect(restored?.completed).toEqual(['MATA31H3'])
    expect(restored?.terms).toEqual({ '1-winter': ['CSCA08H3'] })
    expect(parsePlannerState({ ...plan(), version: 2 })).toBeNull()
    expect(parsePlannerState({ ...plan(), program: 'something-else' })).toBeNull()
    expect(parsePlannerState({ ...plan(), terms: { '5-fall': ['CSCA08H3'] } })).toBeNull()
    expect(parsePlannerState({ ...plan(), terms: { '1-winter': ['unknown'] } })).toBeNull()
    expect(parsePlannerState({ ...plan(), startYear: 2026.5 })).toBeNull()
  })

  it('moves each course to a single term, preserves completed profile choices and validates the selected term', () => {
    const start = placeCourse(plan(), 'csca08', '1-fall')
    expect(placeCourse(start, 'CSCA08H3', '1-fall')).toBe(start)
    expect(placeCourse(start, 'CSCB20H3', '5-fall')).toBe(start)
    expect(placeCourse(start, 'MATa31', '1-fall', ['MATA31H3'])).toBe(start)
    const moved = placeCourse(start, 'CSCA08H3', '2-summer')
    expect(moved.terms).toEqual({ '2-summer': ['CSCA08H3'] })
    expect(removeCourse(moved, 'CSCA08H3').terms).toEqual({})
  })

  it('prefills a sample and retains placed and removed courses when another program shares them', () => {
    const specialist = applyProgram(plan(), 'cs-specialist', SAMPLE_PROGRAMS['cs-specialist'], ['csca48'])
    expect(specialist.terms['1-fall']).toContain('CSCA08H3')
    expect(specialist.terms['1-winter']).not.toContain('CSCA48H3')
    const edited = placeCourse(removeCourse(specialist, 'CSCA08H3'), 'MATA31H3', '1-summer')
    const math = applyProgram(edited, 'math-major', SAMPLE_PROGRAMS['math-major'], ['csca48'], SAMPLE_PROGRAMS['cs-specialist'])
    expect(math.terms['1-summer']).toContain('MATA31H3')
    expect(math.terms['1-fall']).toEqual(['CSCA67H3'])
    expect(math.terms['2-fall']).toContain('MATB41H3')
    const minor = applyProgram(edited, 'cs-minor', SAMPLE_PROGRAMS['cs-minor'], ['csca48'], SAMPLE_PROGRAMS['cs-specialist'])
    expect(Object.values(minor.terms).flat()).not.toContain('CSCA08H3')
  })

  it('returns to a blank plan and keeps only courses the student added or moved', () => {
    const minor = applyProgram(plan(), 'cs-minor', SAMPLE_PROGRAMS['cs-minor'])
    expect(applyProgram(minor, 'custom', {}, [], SAMPLE_PROGRAMS['cs-minor']).terms).toEqual({})
    const edited = placeCourse(placeCourse(minor, 'STAB22H3', '2-winter'), 'CSCB07H3', '3-fall')
    expect(applyProgram(edited, 'custom', {}, [], SAMPLE_PROGRAMS['cs-minor']).terms)
      .toEqual({ '2-winter': ['STAB22H3'], '3-fall': ['CSCB07H3'] })
    const math = applyProgram(minor, 'math-major', SAMPLE_PROGRAMS['math-major'], [], SAMPLE_PROGRAMS['cs-minor'])
    expect(math.terms).toEqual(SAMPLE_PROGRAMS['math-major'])
  })

  it('keeps manual placements even when they match a template, including after a reload', () => {
    const manual = placeCourse(plan(), 'CSCA08', '1-fall')
    const template = SAMPLE_PROGRAMS['cs-minor']
    const minor = applyProgram(manual, 'cs-minor', template)
    const moved = placeCourse(placeCourse(minor, 'CSCA48', '2-winter'), 'CSCA48', '1-winter')
    const restored = parsePlannerState(JSON.parse(JSON.stringify(moved)))!
    expect(applyProgram(restored, 'custom', {}, [], template).terms)
      .toEqual({ '1-fall': ['CSCA08H3'], '1-winter': ['CSCA48H3'] })
    const legacy = parsePlannerState({ ...manual, program: 'cs-minor' })!
    expect(applyProgram(legacy, 'custom', {}, [], template).terms).toEqual(manual.terms)
  })

  it('pastes common separators, moves known completed courses out of the plan, and reports unknown or duplicate codes', () => {
    const active = placeCourse(plan(), 'CSCA08', '1-fall')
    const result = importCompletedCourses('csca08, (CSCA08H3)；\nMATA31 / nope99', active, catalog, ['MATA31H3'])
    expect(result.added).toEqual(['CSCA08H3'])
    expect(result.duplicates).toEqual(['CSCA08H3', 'MATA31H3'])
    expect(result.unknown).toEqual(['NOPE99'])
    expect(result.state.terms).toEqual({})
    expect(result.state.completed).toEqual(['CSCA08H3'])
    expect(completedCourseCodes(result.state, ['CSCA08', 'MATA31H3'])).toEqual(['CSCA08H3', 'MATA31H3'])
  })

  it('overlays the existing directory and resolves a unique short code for a full-credit course', () => {
    const source = (course_id: string, title: string): Course => ({
      course_id, title, official_url: 'https://utsc.calendar.utoronto.ca/', calendar_year: '2026–27',
      candidate_skill_ids: ['python'], evidence_text: '', verified_at: '2026-12-01', prerequisite_note: null,
    })
    const mixed = buildPlannerCatalog([
      source('CSCA08H3', 'Catalog title'), source('BIOZ01Y3', 'Biology'),
      source('PHYB99H1', 'Physics 1'), source('PHYB99Y5', 'Physics 2'),
    ], CALENDAR_COURSES, false)
    expect(mixed.get('CSCA08H3')).toMatchObject({ title: 'Catalog title', sample: false, skillIds: ['python'] })
    expect(mixed.get('CSCA08H3')?.breadth).toEqual([4])
    expect(mixed.get('CSCA08H3')?.prerequisiteNote).toContain('Grade 12')
    expect(mixed.get('CSCB20H3')).toMatchObject({ sample: false, credits: 0.5 })
    const imported = importCompletedCourses('bioz01 PHYB99', plan(), mixed)
    expect(imported.added).toEqual(['BIOZ01Y3'])
    expect(imported.unknown).toEqual(['PHYB99'])
    expect(totalCredits(['BIOZ01Y3', 'PHYB99H1', 'CSCA08H3'], mixed)).toBe(2)
  })
})

describe('planner rules', () => {
  const orderIssues = (state: ReturnType<typeof plan>, completed: string[] = []) =>
    evaluatePlan(state, catalog, PLANNER_RULES, completed).filter(issue => issue.kind === 'order')

  it('flags CSCB20 after or alongside any C/D-level CSC course, including completed courses outside the current catalog', () => {
    const b20 = placeCourse(plan(), 'CSCB20', '2-winter')
    expect(orderIssues(placeCourse(b20, 'CSCC43', '2-winter'))).toMatchObject([{ course: 'CSCB20H3', related: ['CSCC43H3'] }])
    expect(orderIssues(placeCourse(b20, 'CSCD84', '2-fall'))).toMatchObject([{ course: 'CSCB20H3', related: ['CSCD84H3'] }])
    expect(orderIssues(b20, ['CSCD99H3'])).toMatchObject([{ related: ['CSCD99H3'] }])
    expect(orderIssues(placeCourse(b20, 'CSCD84', '2-summer'))).toEqual([])
    expect(orderIssues(placeCourse(b20, 'STAC67', '2-fall'))).toEqual([])
    expect(orderIssues(placeCourse(plan(), 'CSCC43', '2-summer'), ['CSCB20H3'])).toEqual([])
  })

  it('distinguishes missing prerequisites from later prerequisites and checks alternatives in an earlier term', () => {
    const issueKinds = (state: ReturnType<typeof plan>, completed: string[] = []) => evaluatePlan(state, catalog, PLANNER_RULES, completed)
      .filter(issue => 'course' in issue && issue.course === 'STAC32H3').map(issue => issue.kind)
    const course = placeCourse(plan(), 'STAC32', '2-winter')
    expect(issueKinds(course)).toEqual(['prerequisite'])
    expect(issueKinds(placeCourse(course, 'STAB27', '2-winter'))).toEqual(['prerequisite-order'])
    expect(issueKinds(placeCourse(course, 'STAB27', '3-fall'))).toEqual(['prerequisite-order'])
    expect(issueKinds(placeCourse(course, 'STAB27', '2-fall'))).toEqual([])
    expect(issueKinds(course, ['STA221H1'])).toEqual([])
  })

  it('reports mutual exclusions once even when both courses list the same condition', () => {
    let active = placeCourse(plan(), 'CSCA08', '1-fall')
    active = placeCourse(active, 'CSCA20', '1-winter')
    const checks = evaluatePlan(active, catalog, PLANNER_RULES).filter(issue => issue.kind === 'exclusion')
    expect(checks).toMatchObject([{ course: 'CSCA08H3', related: ['CSCA20H3'] }])
    const onePlanned = placeCourse(plan(), 'CSC108H1', '1-fall')
    expect(evaluatePlan(onePlanned, catalog, PLANNER_RULES, ['CSCA08H3']))
      .toMatchObject([{ kind: 'exclusion', course: 'CSC108H1', related: ['CSCA08H3'] }])
  })

  it('provides sample credit and manual warnings without using account requirements as pass/fail tests', () => {
    const codes = ['CSCB07', 'CSCB09', 'CSCB20', 'CSCB36', 'CSCB63', 'CSCC43']
    const active = codes.reduce((current, code) => placeCourse(current, code, '2-winter'), plan())
    const checks = evaluatePlan(active, catalog, PLANNER_RULES, ['CSCA48H3'])
    expect(checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'term-credits', credits: 3, limit: 2.5, term: '2-winter' }),
      expect.objectContaining({ kind: 'manual', course: 'CSCC43H3', checks: ['gpa', 'program'] }),
    ]))
    const rules: PlannerRuleSet = {
      courseRules: { CSCC43H3: { minimumPriorCredits: 1.5, manualChecks: ['permission'] } },
      orderRules: [],
    }
    expect(evaluatePlan(active, catalog, rules, ['CSCA08H3', 'CSCA48H3'])).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'prior-credits', course: 'CSCC43H3', credits: 1, limit: 1.5 }),
      expect.objectContaining({ kind: 'manual', course: 'CSCC43H3', checks: ['permission'] }),
    ]))
    expect(evaluatePlan(active, catalog, rules, ['CSCA08H3', 'CSCA48H3', 'MATA31H3'])).toEqual([
      expect.objectContaining({ kind: 'manual', course: 'CSCC43H3' }),
    ])
  })

  it('accepts a corequisite in the same term or earlier and flags it when missing or later', () => {
    const kinds = (state: ReturnType<typeof plan>) => evaluatePlan(state, catalog, PLANNER_RULES, ['CSCB36H3'])
      .filter(issue => issue.kind === 'corequisite')
    const b63 = placeCourse(plan(), 'CSCB63', '2-winter')
    expect(kinds(b63)).toMatchObject([{ course: 'CSCB63H3', related: ['STAB52H3'], term: '2-winter' }])
    expect(kinds(placeCourse(b63, 'STAB52', '3-fall'))).toHaveLength(1)
    expect(kinds(placeCourse(b63, 'STAB52', '2-winter'))).toEqual([])
    expect(kinds(placeCourse(b63, 'STAB52', '2-fall'))).toEqual([])
  })

  it('keeps the calendar free of inferred skills and validates rule and breadth data', () => {
    const rules = Object.entries(PLANNER_RULES.courseRules)
    expect(rules).toHaveLength(2146)
    expect(CALENDAR_COURSES).toHaveLength(2146)
    expect(CALENDAR_COURSES.some(course => course.skillIds?.length)).toBe(false)
    expect(CALENDAR_COURSES.filter(course => /^(CSC|MAT|STA)/.test(course.id))).toHaveLength(120)
    for (const [id, rule] of rules) {
      const needed = [...rule.prerequisites ?? [], ...rule.corequisites ?? []]
      expect(id).toMatch(/^[A-Z]{3}[A-D]\d{2}[HY]3$/)
      expect([...needed.flat(), ...rule.exclusions ?? []]).not.toContain(id)
      for (const code of [...needed.flat(), ...rule.exclusions ?? []]) expect(code).toMatch(/^[A-Z]{3}(?:[A-D]\d{2}[HY]3|\d{3}[HY]\d?)$/)
      for (const group of needed) expect(group.length).toBeGreaterThan(0)
      // The student must be able to read every condition the site cannot check.
      if (rule.manualChecks?.length || rule.prerequisiteText || rule.corequisiteText) expect(catalog.get(id)?.prerequisiteNote).toBeTruthy()
    }
    for (const course of CALENDAR_COURSES) for (const index of course.breadth ?? []) expect([0, 1, 2, 3, 4]).toContain(index)
  })

  it('reads conditions the way the calendar states them', () => {
    const kinds = (code: string, completed: string[] = []) => evaluatePlan(placeCourse(plan(), code, '3-fall'), catalog, PLANNER_RULES, completed)
      .map(issue => issue.kind)
    // Any 4.0 credits
    expect(kinds('GGRB28')).toEqual(['prior-credits'])
    expect(kinds('GGRB28', ['HISA04H3', 'HISA05H3', 'GGRA02H3', 'GGRA03H3', 'ANTA01H3', 'ANTA02H3', 'SOCA05H3', 'PSYA01H3'])).toEqual([])
    // [BIOA01H3 and BIOA02H3] or [HLTA03H3 and HLTA20H3]
    expect(kinds('BIOB33')).toEqual(['requirement-set'])
    expect(kinds('BIOB33', ['BIOA01H3', 'HLTA20H3'])).toEqual(['requirement-set'])
    expect(kinds('BIOB33', ['HLTA03H3', 'HLTA20H3'])).toEqual([])
    // [ANTB19H3 and ANTB20H3] or [any 4.0 credits] cannot be decided from course codes alone
    expect(kinds('ANTC22')).toEqual(['manual'])
    // An exclusion that holds only for one past session is not reported
    expect(PLANNER_RULES.courseRules.PSYD62H3.exclusions).toBeUndefined()
  })

  it('adds up breadth credits and uses a two-category course where it is needed', () => {
    const progress = breadthProgress(['CSCA08H3', 'ENGA01H3'], ['FLMB77H3', 'BIOA01H3'], catalog)
    expect(progress).toEqual([
      { completed: 0.5, planned: 0 }, { completed: 0, planned: 0.5 }, { completed: 0, planned: 0 },
      { completed: 0, planned: 0.5 }, { completed: 0.5, planned: 0 },
    ])
    expect(breadthProgress(['CSC108H1'], [], catalog).every(item => !item.completed)).toBe(true)
  })

  it('assigns overlapping electives once and covers every reachable category in either order', () => {
    const ids = ['SOCA05H3', 'FLMB77H3', 'HLTB30H3']
    for (const order of [ids, [...ids].reverse()]) {
      const credits = breadthProgress(order, [], catalog)
      expect(credits.map(row => row.completed)).toEqual([0.5, 0.5, 0.5, 0, 0])
    }
    const mixed = breadthProgress(['FLMB77H3'], ['FLMB77H3', 'ENGA01H3'], catalog)
    expect(mixed.slice(0, 2)).toEqual([{ completed: 0, planned: 0.5 }, { completed: 0.5, planned: 0 }])
  })

  it('checks both chemistry prerequisites and both biology corequisites for BIOB12', () => {
    const lab = placeCourse(plan(), 'BIOB12', '2-fall')
    const checks = (state: typeof lab) => evaluatePlan(state, catalog, PLANNER_RULES)
      .filter(issue => 'course' in issue && issue.course === 'BIOB12H3')
    expect(checks(lab).map(issue => issue.kind)).toEqual(['prerequisite', 'prerequisite', 'corequisite', 'corequisite'])
    const withPrior = { ...lab, completed: ['CHMA10H3', 'CHMA11H3'] }
    const sameTerm = placeCourse(placeCourse(withPrior, 'BIOB10', '2-fall'), 'BIOB11', '2-fall')
    expect(checks(sameTerm)).toEqual([])
    expect(checks(placeCourse(sameTerm, 'BIOB11', '2-winter'))).toMatchObject([{ kind: 'corequisite', related: ['BIOB11H3'] }])
  })

  it('offers templates that satisfy their own course order', () => {
    for (const terms of Object.values(SAMPLE_PROGRAMS)) {
      const checks = evaluatePlan({ ...plan(), terms }, catalog, PLANNER_RULES).filter(issue => issue.kind !== 'manual')
      expect(checks).toEqual([])
    }
  })

  it('keeps a double-degree credit target and ignores any other value', () => {
    expect(PLANNER_RULES.creditTarget).toBe(20)
    expect(parsePlannerState({ ...plan(), creditTarget: 25 })?.creditTarget).toBe(25)
    for (const creditTarget of [20, 30, '25', null]) {
      expect(parsePlannerState({ ...plan(), creditTarget })).not.toHaveProperty('creditTarget')
    }
  })
})
