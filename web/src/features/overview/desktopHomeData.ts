import data from '../../data/official_market.json'
import type { Opportunity, UtscBundle } from '../../data/types'
import type { OpportunityReviewDecision } from '../../data/sources'
import { computeMarketStats, type MarketStats } from '../market/stats'
import { EMPTY_FILTER } from '../market/criteria'
import { marketDay, viewFilter } from '../market/marketHistory'
import { groupSessions, localDay, opportunityState } from '../opportunities/criteria'
import { COURSE_BY_ID } from '../planner/courseMap'
import { PROGRAM_MAPS, programRoles, type CourseRole } from '../planner/programMaps'
import { sourceLink } from './model'

type Occupation = typeof data.occupations[number]
export interface HomeQuarter { quarter: string; vacancies: number | null; quality: string | null }
export interface HomeMarket {
  occupation: Occupation
  series: HomeQuarter[]
  change: number | null
  changeFrom: string | null
  changeTo: string | null
  previousFrom: string | null
  previousTo: string | null
  averageWage: number | null
  averageWageQuality: string | null
  entryWage: number | null
  source: { url: string; releasedOn: string | null; referencePeriod: string }
  lowQuality: boolean
}

function includesMajor(majors: readonly string[], major: string) {
  return majors.includes(major)
}

/** Official NOC occupation options only. "Direct" / "related" are the
 * reviewed fields recorded in the snapshot, not graduate hiring promises. */
export function homeOccupations(major: string): Occupation[] {
  const reviewed = data.occupations.filter(occupation => occupation.major_mapping_status === 'reviewed')
  if (!major) return reviewed
  return [
    ...reviewed.filter(o => includesMajor(o.direct_majors, major)),
    ...reviewed.filter(o => !includesMajor(o.direct_majors, major) && includesMajor(o.related_majors, major)),
  ]
}

function quarterIndex(value: string): number {
  const match = /^(\d{4})-Q([1-4])$/.exec(value)
  return match ? Number(match[1]) * 4 + Number(match[2]) - 1 : NaN
}

/** Validate the exact latest two four-quarter windows. Preserve the supplied
 * rounded change only when it agrees with the raw same-region series. */
export function validatedOfficialChange(series: readonly HomeQuarter[], supplied: number | null): number | null {
  if (supplied === null || !Number.isFinite(supplied)) return null
  const dates = series.slice(-8)
  if (dates.length !== 8 || dates.some((point, i) =>
    point.vacancies === null || !Number.isFinite(point.vacancies) || point.vacancies < 0 ||
    !point.quality || !['A','B','C','D','E'].includes(point.quality) ||
    !Number.isFinite(quarterIndex(point.quarter)) ||
    (i > 0 && quarterIndex(point.quarter) !== quarterIndex(dates[i - 1].quarter) + 1)
  )) return null
  const previous = dates.slice(0, 4).reduce((sum, q) => sum + q.vacancies!, 0)
  const current = dates.slice(4).reduce((sum, q) => sum + q.vacancies!, 0)
  if (previous <= 0) return null
  const calculated = (current - previous) / previous * 100
  // The contract snapshot rounds the change to whole percentages.
  return Math.abs(calculated - supplied) <= .500001 ? supplied : null
}

export function homeMarket(noc: string): HomeMarket | null {
  const occupation = data.occupations.find(o => o.noc_2021 === noc)
  if (!occupation) return null
  const row = data.vacancies.find(v => v.noc_2021 === noc && v.region === 'Canada')
  const series: HomeQuarter[] = (row?.quarters ?? [])
    .filter(q => q.quarter >= data.trend_display_from)
    .map(q => ({ quarter: q.quarter, vacancies: q.quality === 'F' ? null : q.vacancies, quality: q.quality }))
    .sort((a, b) => a.quarter.localeCompare(b.quarter))
  const change = validatedOfficialChange(series, row?.change_percent ?? null)
  const recent = series.slice(-8)
  const source = data.sources.find(s => s.source_id === 'statcan_job_vacancies')!
  return {
    occupation, series, change,
    changeFrom: change !== null ? recent[4].quarter : null,
    changeTo: change !== null ? recent[7].quarter : null,
    previousFrom: change !== null ? recent[0].quarter : null,
    previousTo: change !== null ? recent[3].quarter : null,
    averageWage: row?.average_offered_hourly_wage_quality === 'F' ? null : row?.average_offered_hourly_wage ?? null,
    averageWageQuality: row?.average_offered_hourly_wage_quality ?? null,
    // Entry and average are distinct offered wages, not workers' wage estimates.
    entryWage: row?.entry_level_offered_hourly_wage ?? null,
    source: { url: source.url, releasedOn: source.released_on, referencePeriod: source.reference_period },
    lowQuality: series.some(q => q.quality === 'D' || q.quality === 'E') ||
      ['D','E'].includes(row?.average_offered_hourly_wage_quality ?? ''),
  }
}

interface HomeCourse {
  id: string
  title: string
  officialUrl: string
  role: CourseRole
  alternatives: string[]
  openElective: boolean
}
interface HomeSkill {
  id: string
  label: string
  n: number
  rate: number | null
  d: number
  resourceCount: number
  basis: 'course-candidates' | 'site-sample'
}
interface HomeSources {
  courses?: UtscBundle | null
  pathways?: UtscBundle | null
  opportunities?: UtscBundle | null
  opportunityReviews?: Readonly<Record<string, OpportunityReviewDecision>>
}
export interface HomeActions {
  courses: HomeCourse[]
  programId: string | null
  programUrl: string | null
  programName: string | null
  skills: HomeSkill[]
  skillSampleD: number | null
  skillBasis: 'course-candidates' | 'site-sample' | 'mixed' | 'none'
  opportunities: Opportunity[]
  resourceCount: number | null
  occupationMajorRelation: 'direct' | 'related' | null
}

const programIds: Record<string, string> = { mathematics: 'math-major', statistics: 'stats-major', computer_science: 'cs-major' }
const levelIds: Record<string, string> = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' }
// Reuse the small reviewed course map; never load the entire planner calendar on the homepage.
const coursesById = COURSE_BY_ID
const roleOrder: Record<CourseRole, number> = { required: 0, choose: 1, elective: 2 }
const usable = (bundle: UtscBundle | null | undefined) => bundle && bundle.manifest.run_status !== 'failed' ? bundle : null
const distinct = <T>(items: readonly T[]): T[] => [...new Set(items)]

/** A dated event may remain useful without a published registration deadline or
 * registration link. Require verified, approved evidence and a safe original
 * source, and exclude an already-started event if its end is unknown. */
export function nextHomeOpportunities(bundle: UtscBundle | null, now: Date, reviews?: Readonly<Record<string, OpportunityReviewDecision>>): Opportunity[] {
  if (!usable(bundle)) return []
  const dateKey = (item: Opportunity, field: 'start' | 'end' | 'deadline'): number | null => {
    const precision = item[`${field}_precision`]
    if (item.timezone) {
      try { new Intl.DateTimeFormat('en', { timeZone: item.timezone }) } catch { return null }
    }
    if (precision === 'datetime') {
      const at = Date.parse(item[`${field}_at`] ?? '')
      return Number.isFinite(at) ? at : null
    }
    if (precision !== 'date') return null
    const day = item[`${field}_date`]
    if (!day || !item.timezone || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
    const date = Date.parse(day + 'T00:00:00Z')
    return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === day ? date : null
  }
  const candidates = bundle!.opportunities.filter(item => {
    if (item.kind !== 'event' || item.review_status !== 'approved' ||
      (reviews !== undefined && reviews[item.opportunity_id] !== 'human_approved') ||
      opportunityState(item, now) !== 'open' || !sourceLink(item.source_url)) return false
    // Unknown deadlines do not imply closure, but invalid explicitly dated
    // metadata must not masquerade as an unknown deadline.
    if (item.deadline_precision !== 'unknown' && dateKey(item, 'deadline') === null) return false
    const start = dateKey(item, 'start')
    if (start === null || (item.end_precision !== 'unknown' && dateKey(item, 'end') === null)) return false
    const notStarted = item.start_precision === 'date'
      ? item.start_date! >= localDay(now, item.timezone)
      : start >= now.getTime()
    const stillUnderway = item.end_precision === 'date'
      ? item.end_date! >= localDay(now, item.timezone)
      : item.end_precision === 'datetime' && dateKey(item, 'end')! > now.getTime()
    return notStarted || stillUnderway
  })
  // Date-only values use their stated calendar day; timestamped starts are
  // sorted by the Toronto calendar day and then the actual timestamp.
  const sortDay = (item: Opportunity) => item.start_precision === 'date'
    ? item.start_date! : localDay(new Date(item.start_at!), 'America/Toronto')
  const sorted = candidates.sort((a,b) => sortDay(a).localeCompare(sortDay(b)) ||
    dateKey(a, 'start')! - dateKey(b, 'start')! || a.opportunity_id.localeCompare(b.opportunity_id))
  return groupSessions(sorted).slice(0, 3).map(sessions => sessions[0])
}

/** Programme map examples are scoped to the student's selected field and
 * calendar course level. A/B/C/D are course levels, not enrolment eligibility
 * or proof of a specific student's course sequence/term availability. */
export function homeActions(
  bundle: UtscBundle | null, major: string, year: string, noc: string, demo: boolean,
  now = new Date(), sources: HomeSources = {},
): HomeActions {
  const program = PROGRAM_MAPS.find(candidate => candidate.id === programIds[major])
  const level = levelIds[year]
  const roles = program ? programRoles(program) : new Map<string, CourseRole>()
  const availableCourses = level ? [...roles.entries()]
    .filter(([id]) => id[3] === level && coursesById.has(id))
    .sort(([a, ar], [b, br]) => roleOrder[ar] - roleOrder[br] || a.localeCompare(b)) : []
  // The major maps intentionally omit open C/D elective pools. The 2026–27
  // calendar permits C/D CSC electives in Computer Science and C/D STA
  // electives (except STAC32H3/STAC53H3/STAD29H3) in Statistics. Show
  // mapped D-level examples, not a claim of required courses or eligibility.
  // Sources: https://utsc.calendar.utoronto.ca/major-program-computer-science-science-scmaj1688
  // https://utsc.calendar.utoronto.ca/section/Statistics
  const openElective = level === 'D' && !availableCourses.length &&
    (program?.id === 'cs-major' || program?.id === 'stats-major')
  if (openElective) {
    const excluded = new Set(['STAC32H3','STAC53H3','STAD29H3'])
    for (const [id, course] of [...coursesById].sort(([a],[b]) => a.localeCompare(b))) {
      if (id.startsWith(program!.subject + 'D') && !excluded.has(id) &&
        !/\b(Topics|Readings|Project|Sandbox)\b/i.test(course.title)) {
        availableCourses.push([id, 'elective'])
      }
    }
  }
  const courses: HomeCourse[] = availableCourses.slice(0,3).map(([id, role]) => {
    const c = coursesById.get(id)!
    const pair = program?.choices.find(group => group.credits === .5 && group.courses.length === 2 && group.courses.includes(id))
    return {
      id, title: c.title, officialUrl: 'https://utsc.calendar.utoronto.ca/course/' + id.toLowerCase(), role,
      alternatives: role === 'choose' && pair ? pair.courses.filter(other => other !== id) : [],
      openElective,
    }
  })
  const courseSource = usable(Object.hasOwn(sources, 'courses') ? sources.courses : bundle)
  const pathwaySource = usable(Object.hasOwn(sources, 'pathways') ? sources.pathways : bundle)
  const opportunitySource = usable(Object.hasOwn(sources, 'opportunities') ? sources.opportunities : bundle)
  const marketSource = usable(bundle)
  const skillLabels = new Map((pathwaySource?.skills ?? []).map(skill => [skill.skill_id, skill.label]))
  for (const skill of courseSource?.skills ?? []) if (!skillLabels.has(skill.skill_id)) skillLabels.set(skill.skill_id, skill.label)
  for (const skill of marketSource?.skills ?? []) if (!skillLabels.has(skill.skill_id)) skillLabels.set(skill.skill_id, skill.label)
  const resourceCountOf = (id: string) => pathwaySource?.resources.filter(resource => resource.skill_ids.includes(id)).length ?? 0
  const courseSkillCounts = new Map<string, number>()
  const courseIds = new Set(courses.map(course => course.id))
  const eligibleCourseRows = courseSource?.courses.filter(c => courseIds.has(c.course_id)) ?? []
  for (const course of eligibleCourseRows) {
    for (const skill of distinct(course.candidate_skill_ids)) {
      if (skillLabels.has(skill)) courseSkillCounts.set(skill, (courseSkillCounts.get(skill) ?? 0) + 1)
    }
  }
  const skills: HomeSkill[] = [...courseSkillCounts]
    .sort(([a, an], [b, bn]) => bn - an || resourceCountOf(b) - resourceCountOf(a) || a.localeCompare(b))
    .slice(0, 3)
    .map(([id, n]) => ({ id, label: skillLabels.get(id)!, n, rate: null, d: eligibleCourseRows.length, resourceCount: resourceCountOf(id), basis: 'course-candidates' as const }))
  const courseCount = skills.length
  let skillSampleD: number | null = null
  if (skills.length < 3 && marketSource) {
    // No reviewed NOC-to-sample role crosswalk. Fill only the remaining
    // places with distinct, explicitly labelled site-wide sample skills.
    const stats: MarketStats = computeMarketStats(marketSource, {
      ...EMPTY_FILTER, ...viewFilter(new URLSearchParams(), marketDay(marketSource, demo, now)),
    })
    skillSampleD = stats.d
    const known = new Set(skills.map(skill => skill.id))
    skills.push(...stats.technical.filter(stat => stat.n > 0 && skillLabels.has(stat.skillId) && !known.has(stat.skillId))
      .slice(0,3-skills.length)
      .map(stat => ({ id: stat.skillId, label: skillLabels.get(stat.skillId)!, n: stat.n, rate: stat.rate, d: stats.d,
        resourceCount: resourceCountOf(stat.skillId), basis: 'site-sample' as const })))
  }
  const skillBasis: HomeActions['skillBasis'] = !skills.length ? 'none'
    : courseCount === skills.length ? 'course-candidates'
      : courseCount > 0 ? 'mixed' : 'site-sample'
  const occupation = data.occupations.find(candidate => candidate.noc_2021 === noc)
  const relation = occupation && major
    ? includesMajor(occupation.direct_majors, major) ? 'direct'
      : includesMajor(occupation.related_majors, major) ? 'related' : null
    : null
  // The opportunity page uses today's real date even for demo packages.
  // Never reinterpret a historical demo event as currently upcoming.
  return {
    courses, programId: program?.id ?? null, programUrl: openElective && program?.id === 'cs-major'
      ? 'https://utsc.calendar.utoronto.ca/major-program-computer-science-science-scmaj1688' : program?.url ?? null, programName: program?.name ?? null,
    skills, skillSampleD, skillBasis, opportunities: nextHomeOpportunities(opportunitySource, now, sources.opportunityReviews),
    resourceCount: pathwaySource?.resources.length ?? null, occupationMajorRelation: relation,
  }
}
