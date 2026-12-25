import { COURSE_BY_ID, type CourseMapping } from './courseMap'
import { BREADTH_CREDITS, breadthProgress, buildPlannerCatalog, evaluatePlan, planTerms, type PlannerTerm } from './model'
import type { NamedPlan } from './planOptions'
import { PLANNER_COURSES, PLANNER_RULES } from './sampleData'

export const catalog = buildPlannerCatalog([], PLANNER_COURSES, false)
const seasonOrder = { winter: 0, summer: 1, fall: 2 }
const termKey = (term: PlannerTerm) => term.calendarYear * 3 + seasonOrder[term.season]
const distinct = (values: string[]) => [...new Set(values)]

// Remember the order of the two visible slots even when a third slot is off screen.
export function comparisonSlots(available: string[], activeId: string, previous: string[] = []) {
  const retained = distinct(previous.filter(id => available.includes(id)))
  if (available.includes(activeId) && !retained.slice(0, 2).includes(activeId)) retained.unshift(activeId)
  return distinct([...retained, ...available]).slice(0, 3)
}

export function replaceSlot(slots: string[], index: number, next: string) {
  return slots.map((id, i) => i === index ? next : id === next ? slots[index] : id)
}

// Keep each course's evidence separate. A calendar entry for one course must not
// suppress a term-specific report of the same tool in a different course.
export function toolEvidence(codes: readonly string[]) {
  type Entry = { course: CourseMapping; tools: readonly string[] }
  const groups: Record<'calendar' | 'reported' | 'past', Entry[]> = { calendar: [], reported: [], past: [] }
  for (const code of codes) {
    const course = COURSE_BY_ID.get(code)
    if (!course) continue
    if (course.calendar.length) groups.calendar.push({ course, tools: course.calendar })
    const tools = course.review.filter(tool => !course.calendar.includes(tool))
    const group = ['历史资料', '辅助资料', '重复待核'].includes(course.scope) ? 'past' : 'reported'
    if (tools.length) groups[group].push({ course, tools })
  }
  return groups
}

export function summarize({ id, name, plan }: NamedPlan) {
  const terms = planTerms(plan)
  const calendar = new Map(terms.map(term => [termKey(term), term]))
  const scheduled = new Map<string, number>()
  for (const term of terms) {
    for (const code of plan.terms[term.id] ?? []) scheduled.set(code, termKey(term))
  }
  const codes = [...scheduled.keys()]
  const sources = new Map<string, string[]>()
  for (const code of codes) {
    for (const topic of COURSE_BY_ID.get(code)?.topics ?? []) {
      const list = sources.get(topic) ?? []
      list.push(code)
      sources.set(topic, list)
    }
  }
  const topics = [...sources.keys()]
  const tools = distinct(codes.flatMap(code => COURSE_BY_ID.get(code)?.calendar ?? []))
  const reported = distinct(codes.flatMap(code => COURSE_BY_ID.get(code)?.review ?? [])).filter(tool => !tools.includes(tool))
  const issues = evaluatePlan(plan, catalog, PLANNER_RULES)
  const progress = breadthProgress(plan.completed, codes, catalog)
  const breadth = {
    done: progress.filter(row => row.completed >= BREADTH_CREDITS).length,
    count: progress.filter(row => row.completed + row.planned >= BREADTH_CREDITS).length,
  }
  return { id, name, plan, terms, calendar, scheduled, codes, topics, sources, tools, reported, issues, breadth }
}

export type ComparisonColumn = ReturnType<typeof summarize>

export type Placement = 'same' | 'moved' | 'unique' | 'some'

// Compare calendar years, not relative year numbers, so schedules with different start dates align.
export function compareSchedules(columns: ReturnType<typeof summarize>[]) {
  const terms = new Map(columns.flatMap(column => [...column.calendar]))
  const codes = distinct(columns.flatMap(column => column.codes))
  const categories = new Map<string, Placement>()
  const counts = { same: 0, moved: 0, unique: 0, some: 0 }
  for (const code of codes) {
    const positions = columns.flatMap(column => column.scheduled.get(code) ?? [])
    const kind = positions.length === 1 ? 'unique' : new Set(positions).size > 1 ? 'moved'
      : positions.length < columns.length ? 'some' : 'same'
    categories.set(code, kind)
    counts[kind]++
  }
  const rows = [...terms].sort(([a], [b]) => a - b).map(([key, term]) => {
    const cells = columns.map(({ calendar, plan }) => {
      const own = calendar.get(key)
      return own ? plan.terms[own.id] ?? [] : null
    })
    return { key, term, cells }
  })
  return { rows, categories, counts }
}
