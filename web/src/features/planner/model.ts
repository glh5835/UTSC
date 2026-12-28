import type { Course } from '../../data/types'

export const PROGRAMS = ['custom', 'cs-specialist', 'cs-minor', 'math-major', 'stats-ml-ds'] as const
export const SEASONS = ['fall', 'winter', 'summer'] as const

/** UTSC degrees need 20.0 credits; a double degree needs 25.0. */
export const DEGREE_CREDITS = 20
export const DOUBLE_DEGREE_CREDITS = 25

export type PlannerProgram = typeof PROGRAMS[number]
export type PlannerSeason = typeof SEASONS[number]
export type PlannerTermId = `${number}-${PlannerSeason}`

export interface PlannerState {
  version: 1
  program: PlannerProgram
  years: 4 | 5
  startYear: number
  terms: Partial<Record<PlannerTermId, string[]>>
  /** Courses inserted by the current template and never edited. Older plans omit this. */
  prefilled?: string[]
  completed: string[]
  showSkills: boolean
  /** Set only for a double degree. Every other plan uses the usual degree total. */
  creditTarget?: typeof DOUBLE_DEGREE_CREDITS
}

export interface PlannerTerm {
  id: PlannerTermId
  year: number
  season: PlannerSeason
  calendarYear: number
}

export interface PlannerCourse {
  id: string
  title: string
  credits: number
  sample: boolean
  skillIds?: readonly string[]
  calendarYear?: string
  officialUrl?: string
  prerequisiteNote?: string | null
  /** Positions in BREADTH; a few courses may count for either of two categories. */
  breadth?: readonly number[]
}

/** In calendar order. Graduation needs 0.5 credit in each. */
export const BREADTH = ['arts', 'history', 'social', 'natural', 'quantitative'] as const
export const BREADTH_CREDITS = 0.5

export type ManualCheck = 'gpa' | 'program' | 'permission' | 'preparation' | 'calendar'

export interface PlannerCourseRule {
  /** Every group must contain at least one course completed before this course. */
  prerequisites?: readonly (readonly string[])[]
  /** Every group must contain at least one course taken before or in the same term. */
  corequisites?: readonly (readonly string[])[]
  exclusions?: readonly string[]
  /** Set when the groups come from "A and B, or C and D", which reads better as written. */
  prerequisiteText?: string
  corequisiteText?: string
  minimumPriorCredits?: number
  manualChecks?: readonly ManualCheck[]
}

export interface PlannerRuleSet {
  calendarYear?: string
  courseRules: Readonly<Record<string, PlannerCourseRule>>
  orderRules: readonly { course: string; before: readonly string[]; allowSameTerm?: boolean }[]
  creditTarget?: number
  termCreditLimits?: Partial<Record<PlannerSeason, number>>
}

export type PlannerIssue =
  | { kind: 'prerequisite' | 'prerequisite-order' | 'corequisite' | 'exclusion' | 'order'; course: string; related: string[]; term: PlannerTermId }
  | { kind: 'requirement-set'; course: string; text: string; term: PlannerTermId }
  | { kind: 'manual'; course: string; checks: readonly ManualCheck[]; term: PlannerTermId }
  | { kind: 'prior-credits'; course: string; credits: number; limit: number; term: PlannerTermId }
  | { kind: 'term-credits'; credits: number; limit: number; term: PlannerTermId }

export function createPlannerState(now = new Date()): PlannerState {
  return {
    version: 1,
    program: 'custom',
    years: 4,
    startYear: now.getFullYear() - (now.getMonth() < 8 ? 1 : 0),
    terms: {},
    completed: [],
    showSkills: false,
  }
}

export function planTerms(state: Pick<PlannerState, 'years' | 'startYear'>): PlannerTerm[] {
  return Array.from({ length: state.years }, (_, index) => SEASONS.map((season): PlannerTerm => ({
    id: `${index + 1}-${season}`,
    year: index + 1,
    season,
    calendarYear: state.startYear + index + (season === 'fall' ? 0 : 1),
  }))).flat()
}

const COURSE_CODE = /^[A-Z]{3}[A-Z\d]\d{2}(?:[HY][1-9])?$/

/** UTSC short codes default to the campus H3 suffix. The catalogue can resolve unique Y3 or alternate-campus matches. */
export function canonicalCourseCode(value: string): string | null {
  const code = value.trim().toUpperCase()
  if (!COURSE_CODE.test(code)) return null
  return code.length === 6 ? `${code}H3` : code
}

function readCodes(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 1000) return null
  const result = new Set<string>()
  for (const candidate of value) {
    const code = typeof candidate === 'string' ? canonicalCourseCode(candidate) : null
    if (!code) return null
    result.add(code)
  }
  return [...result]
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
}

export function parsePlannerState(value: unknown): PlannerState | null {
  if (!isRecord(value)) return null
  const { version, program, years, startYear, completed, showSkills, terms } = value
  if (version !== 1 || !PROGRAMS.some(option => option === program) || (years !== 4 && years !== 5) ||
      typeof startYear !== 'number' || !Number.isInteger(startYear) || startYear < 2000 || startYear > 2100 ||
      typeof showSkills !== 'boolean' || !isRecord(terms)) return null
  const codes = readCodes(completed)
  if (!codes) return null
  const seen = new Set(codes)
  const normalizedTerms: PlannerState['terms'] = {}
  const scheduledTerms = planTerms({ years, startYear })
  const allowed = new Set<string>(scheduledTerms.map(term => term.id))
  if (Object.keys(terms).some(term => !allowed.has(term))) return null
  for (const { id } of scheduledTerms) {
    if (!Object.hasOwn(terms, id)) continue
    const parsed = readCodes(terms[id])
    if (!parsed) return null
    const unique = parsed.filter(code => !seen.has(code))
    unique.forEach(code => seen.add(code))
    if (unique.length) normalizedTerms[id] = unique
  }
  const plan: PlannerState = { version, program: program as PlannerProgram, years, startYear, showSkills, terms: normalizedTerms, completed: codes }
  const prefilled = readCodes(value.prefilled)
  if (prefilled && program !== 'custom') {
    const planned = new Set(Object.values(normalizedTerms).flat())
    plan.prefilled = prefilled.filter(id => planned.has(id))
  }
  if (value.creditTarget === DOUBLE_DEGREE_CREDITS) plan.creditTarget = DOUBLE_DEGREE_CREDITS
  return plan
}

export function buildPlannerCatalog(courses: readonly Course[], calendar: readonly PlannerCourse[], catalogueIsSample: boolean): Map<string, PlannerCourse> {
  const catalog = new Map(calendar.map(course => [course.id, course]))
  for (const course of courses) {
    const id = canonicalCourseCode(course.course_id)
    if (!id) continue
    catalog.set(id, {
      ...catalog.get(id),
      id,
      title: course.title,
      credits: courseCredits(id),
      sample: catalogueIsSample,
      skillIds: course.candidate_skill_ids,
      calendarYear: course.calendar_year,
      officialUrl: course.official_url,
      prerequisiteNote: catalog.get(id)?.prerequisiteNote || course.prerequisite_note,
    })
  }
  return catalog
}

export function resolveCourseCode(raw: string, catalog: ReadonlyMap<string, PlannerCourse>): string | null {
  const code = canonicalCourseCode(raw)
  if (!code) return null
  if (catalog.has(code)) return code
  const shortCode = raw.trim().toUpperCase()
  if (shortCode.length !== 6) return null
  const matches = [...catalog.keys()].filter(id => id.startsWith(shortCode))
  return matches.length === 1 ? matches[0] : null
}

export function completedCourseCodes(state: PlannerState, profileCourses: readonly string[] = []): string[] {
  const codes = profileCourses.map(canonicalCourseCode).filter(code => code !== null)
  return [...new Set([...state.completed, ...codes])]
}

export function placeCourse(state: PlannerState, code: string, term: PlannerTermId, profileCourses: readonly string[] = []): PlannerState {
  const id = canonicalCourseCode(code)
  if (!id || !planTerms(state).some(option => option.id === term) || completedCourseCodes(state, profileCourses).includes(id) ||
      state.terms[term]?.includes(id)) return state
  const next = removeCourse(state, id)
  return { ...next, terms: { ...next.terms, [term]: [...(next.terms[term] ?? []), id] } }
}

export function removeCourse(state: PlannerState, id: string): PlannerState {
  const terms = { ...state.terms }
  for (const term of planTerms(state)) {
    const courses = terms[term.id]
    if (!courses?.includes(id)) continue
    const remaining = courses.filter(code => code !== id)
    if (remaining.length) terms[term.id] = remaining
    else delete terms[term.id]
    const next = { ...state, terms }
    if (state.prefilled) next.prefilled = state.prefilled.filter(code => code !== id)
    return next
  }
  return state
}

/** Switch templates: courses the old template placed and the student left alone
 * go away; courses the student added, moved or removed keep their choice. */
export function applyProgram(
  state: PlannerState,
  program: PlannerProgram,
  prefill: PlannerState['terms'],
  profileCourses: readonly string[] = [],
  previousPrefill: PlannerState['terms'] = {},
): PlannerState {
  let next: PlannerState = { ...state, program }
  delete next.prefilled
  const planned = new Set(Object.values(state.terms).flat())
  const removedByStudent = Object.values(previousPrefill).flat().filter(course => !planned.has(course))
  for (const term of planTerms(state)) {
    for (const course of previousPrefill[term.id] ?? []) {
      if (state.prefilled?.includes(course) && state.terms[term.id]?.includes(course)) next = removeCourse(next, course)
    }
  }
  const plannedOrEdited = new Set([...Object.values(next.terms).flat(), ...removedByStudent])
  const prefilled: string[] = []
  for (const term of planTerms(state)) {
    for (const course of prefill[term.id] ?? []) {
      if (plannedOrEdited.has(course)) continue
      const placed = placeCourse(next, course, term.id, profileCourses)
      if (placed !== next) prefilled.push(course)
      next = placed
    }
  }
  return prefilled.length ? { ...next, prefilled } : next
}

export function importCompletedCourses(
  input: string,
  state: PlannerState,
  catalog: ReadonlyMap<string, PlannerCourse>,
  profileCourses: readonly string[] = [],
) {
  const seen = new Set(completedCourseCodes(state, profileCourses))
  const added: string[] = []
  const duplicates = new Set<string>()
  const unknown = new Set<string>()
  for (const raw of input.split(/[\s,，、;；|/]+/u)) {
    const token = raw.replace(/^[()[\]{}:：.]+|[()[\]{}:：.]+$/g, '').toUpperCase()
    if (!token) continue
    const code = resolveCourseCode(token, catalog)
    if (!code) unknown.add(token)
    else if (seen.has(code)) duplicates.add(code)
    else {
      added.push(code)
      seen.add(code)
    }
  }
  const next = added.reduce(removeCourse, state)
  return {
    state: added.length ? { ...next, completed: [...next.completed, ...added] } : state,
    added,
    duplicates: [...duplicates],
    unknown: [...unknown],
  }
}

export function courseCredits(id: string): number {
  return id.at(-2) === 'Y' ? 1 : 0.5
}

export function totalCredits(codes: readonly string[], catalog: ReadonlyMap<string, PlannerCourse>): number {
  return codes.reduce((sum, id) => sum + (catalog.get(id)?.credits ?? courseCredits(id)), 0)
}

export interface BreadthProgress { completed: number; planned: number }

/** Credits per breadth category. A course listed in two categories counts once,
 * where it is still needed. */
export function breadthProgress(
  completed: readonly string[], planned: readonly string[], catalog: ReadonlyMap<string, PlannerCourse>,
): BreadthProgress[] {
  const progress = BREADTH.map((): BreadthProgress => ({ completed: 0, planned: 0 }))
  const done = new Set(completed)
  const ids = [...new Set([...completed, ...planned])]
    .sort((a, b) => Number(done.has(b)) - Number(done.has(a)) || a.localeCompare(b))

  // Every eligible course is worth at least 0.5 credits. Match completed courses
  // first, moving a previous match only if another category can take it.
  const matched = new Map<number, string>()
  function assign(id: string, visited: Set<number>): boolean {
    for (const index of catalog.get(id)?.breadth ?? []) {
      if (visited.has(index)) continue
      visited.add(index)
      const previous = matched.get(index)
      if (!previous || assign(previous, visited)) {
        matched.set(index, id)
        return true
      }
    }
    return false
  }
  for (const id of ids) assign(id, new Set())
  const category = new Map([...matched].map(([index, id]) => [id, index]))
  for (const id of ids) {
    const course = catalog.get(id)
    if (!course?.breadth?.length) continue
    // Extra credits still count once after every eligible category is covered.
    const index = category.get(id) ?? course.breadth[0]
    progress[index][done.has(id) ? 'completed' : 'planned'] += course.credits
  }
  return progress
}

function matchesCode(id: string, pattern: string): boolean {
  return pattern.endsWith('*') ? id.startsWith(pattern.slice(0, -1)) : id === pattern || (pattern.length === 7 && id.startsWith(pattern))
}

export function evaluatePlan(
  state: PlannerState,
  catalog: ReadonlyMap<string, PlannerCourse>,
  rules: PlannerRuleSet,
  profileCourses: readonly string[] = [],
): PlannerIssue[] {
  const issues: PlannerIssue[] = []
  const completed = completedCourseCodes(state, profileCourses)
  const timeline = new Map(completed.map(course => [course, -1]))
  const terms = planTerms(state)
  for (const [index, term] of terms.entries()) {
    for (const code of state.terms[term.id] ?? []) {
      if (!timeline.has(code)) timeline.set(code, index)
    }
  }
  const exclusionPairs = new Set<string>()
  for (const [index, term] of terms.entries()) {
    const courses = (state.terms[term.id] ?? []).filter(code => timeline.get(code) === index)
    const credits = totalCredits(courses, catalog)
    const limit = rules.termCreditLimits?.[term.season]
    if (limit !== undefined && credits > limit) issues.push({ kind: 'term-credits', credits, limit, term: term.id })
    for (const course of courses) {
      const rule = rules.courseRules[course]
      const unmet = (groups: readonly (readonly string[])[] = [], latest: number) => groups.some(group =>
        ![...timeline].some(([id, position]) => position <= latest && group.some(pattern => matchesCode(id, pattern))))
      if (rule?.prerequisiteText && unmet(rule.prerequisites, index - 1)) {
        issues.push({ kind: 'requirement-set', course, text: rule.prerequisiteText, term: term.id })
      }
      if (rule?.corequisiteText && unmet(rule.corequisites, index)) {
        issues.push({ kind: 'requirement-set', course, text: rule.corequisiteText, term: term.id })
      }
      for (const group of rule?.prerequisiteText ? [] : rule?.prerequisites ?? []) {
        const matches = [...timeline].filter(([id]) => group.some(pattern => matchesCode(id, pattern)))
        if (matches.some(([, position]) => position < index)) continue
        issues.push({ kind: matches.length ? 'prerequisite-order' : 'prerequisite', course, related: [...group], term: term.id })
      }
      for (const group of rule?.corequisiteText ? [] : rule?.corequisites ?? []) {
        if ([...timeline].some(([id, position]) => position <= index && group.some(pattern => matchesCode(id, pattern)))) continue
        issues.push({ kind: 'corequisite', course, related: [...group], term: term.id })
      }
      for (const [other] of timeline) {
        const pair = [course, other].sort().join('/')
        if (course === other || exclusionPairs.has(pair)) continue
        if (rule?.exclusions?.some(pattern => matchesCode(other, pattern)) ||
            rules.courseRules[other]?.exclusions?.some(pattern => matchesCode(course, pattern))) {
          issues.push({ kind: 'exclusion', course, related: [other], term: term.id })
          exclusionPairs.add(pair)
        }
      }
      if (rule?.manualChecks?.length) issues.push({ kind: 'manual', course, checks: rule.manualChecks, term: term.id })
      if (rule?.minimumPriorCredits !== undefined) {
        const priorCodes = [...timeline].filter(([, position]) => position < index).map(([id]) => id)
        const priorCredits = totalCredits(priorCodes, catalog)
        if (priorCredits < rule.minimumPriorCredits) {
          issues.push({ kind: 'prior-credits', course, credits: priorCredits, limit: rule.minimumPriorCredits, term: term.id })
        }
      }
    }
  }
  for (const rule of rules.orderRules) {
    const position = timeline.get(rule.course)
    if (position === undefined || position < 0) continue
    const related = [...timeline].filter(([code, index]) =>
      code !== rule.course && (index < position || (index === position && !rule.allowSameTerm)) &&
      rule.before.some(pattern => matchesCode(code, pattern)),
    ).map(([code]) => code)
    if (related.length) issues.push({ kind: 'order', course: rule.course, related, term: terms[position].id })
  }
  return issues.sort((a, b) => terms.findIndex(term => term.id === a.term) - terms.findIndex(term => term.id === b.term))
}
