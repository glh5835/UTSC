import data from '../../data/official_market.json'
import type { Opportunity, UtscBundle } from '../../data/types'
import type { OpportunityReviewDecision } from '../../data/sources'
import { computeMarketStats, SMALL_SAMPLE_THRESHOLD, type MarketStats } from '../market/stats'
import { EMPTY_FILTER } from '../market/criteria'
import { marketDay, viewFilter } from '../market/marketHistory'
import { sourceLink } from '../../lib/sourceLink'
import { groupSessions, localDay, opportunityState } from '../opportunities/criteria'
import { reviewedEvents } from '../opportunities/reviewedEvents'
import { COURSE_BY_ID } from '../planner/courseMap'
import { PROGRAM_MAPS, programRoles, type CourseRole } from '../planner/programMaps'
import { guideOf, HOME_ROLE_IDS, matchOpportunity, type HomeRoleId, type HomeSelection, type MatchReason } from './homeMatch'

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

export interface HomeRole { id: HomeRoleId; occupation: Occupation; relation: 'direct' | 'related' | null }

/** Every searched role stays selectable; those that fit the major come first. */
export function homeRoles(major: string): HomeRole[] {
  const order = { direct: 0, related: 1, none: 2 }
  return HOME_ROLE_IDS.map((id): HomeRole => {
    const guide = guideOf(id)!
    const occupation = data.occupations.find(o => o.noc_2021 === guide.noc)!
    const relation = includesMajor(guide.direct, major) ? 'direct' : includesMajor(guide.related, major) ? 'related' : null
    return { id, occupation, relation }
  }).sort((a, b) => order[a.relation ?? 'none'] - order[b.relation ?? 'none'])
}

export interface HomeCategory { occupation: Occupation; roles: HomeRole[]; relation: HomeRole['relation'] }

/** Official statistics exist per occupation category, so roles sharing one form a single entry. */
export function homeCategories(roles: readonly HomeRole[]): HomeCategory[] {
  const categories = new Map<string, HomeCategory>()
  for (const role of roles) {
    const category = categories.get(role.occupation.noc_2021)
    if (category) category.roles.push(role)
    // Roles arrive best fit first, so the first one also carries the category's relation.
    else categories.set(role.occupation.noc_2021, { occupation: role.occupation, roles: [role], relation: role.relation })
  }
  return [...categories.values()]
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
  careerMatch: boolean
}
type SkillBasis = 'role-sample' | 'starter' | 'course-candidates' | 'site-sample'
interface HomeSkill {
  id: string
  label: string
  n: number
  rate: number | null
  d: number
  resourceCount: number
  /** role-sample: ranked by the role's own postings; starter: the editorial list. */
  basis: SkillBasis
  inCourses: boolean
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
  skillBasis: SkillBasis | 'mixed' | 'none'
  /** Analyzable postings of the selected role, whether or not they are enough to rank. */
  roleSampleD: number | null
  opportunities: Opportunity[]
  opportunityReasons: Readonly<Record<string, MatchReason>>
  resourceCount: number | null
}

const programIds: Record<string, string> = { mathematics: 'math-major', statistics: 'stats-major', computer_science: 'cs-major' }
const levelIds: Record<string, string> = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', '5': 'D' }
// Reuse the small reviewed course map; never load the entire planner calendar on the homepage.
const coursesById = COURSE_BY_ID
const roleOrder: Record<CourseRole, number> = { required: 0, choose: 1, elective: 2 }
const usable = (bundle: UtscBundle | null | undefined) => bundle && bundle.manifest.run_status !== 'failed' ? bundle : null
const distinct = <T>(items: readonly T[]): T[] => [...new Set(items)]

/** The three best matches for the selection, listed in date order. Calls without an event
 * date are held to the same evidence as events, appear only when they fit, and use their
 * deadline; those without one come last. */
export function nextHomeOpportunities(bundle: UtscBundle | null, now: Date, reviews?: Readonly<Record<string, OpportunityReviewDecision>>,
  selection: HomeSelection = { major: '', year: '', role: '' }): Opportunity[] {
  if (!usable(bundle)) return []
  const score = (item: Opportunity) => matchOpportunity(item, selection).score
  const calls = bundle!.opportunities.filter(item => item.kind === 'ongoing_opportunity' && score(item) > 0 &&
    item.review_status === 'approved' && (reviews === undefined || reviews[item.opportunity_id] === 'human_approved') &&
    opportunityState(item, now) === 'open' && sourceLink(item.source_url))
  const day = (item: Opportunity) => {
    const field = item.kind === 'event' ? 'start' : 'deadline'
    const precision = item[`${field}_precision`]
    return precision === 'date' ? item[`${field}_date`]!
      : precision === 'datetime' ? localDay(new Date(item[`${field}_at`]!), 'America/Toronto') : '9999'
  }
  // Both sorts are stable, so sessions of one day keep the order of reviewedEvents.
  const byDay = (a: Opportunity, b: Opportunity) => day(a).localeCompare(day(b))
  return groupSessions([...reviewedEvents(bundle, now, reviews), ...calls].sort(byDay)).map(sessions => sessions[0])
    .sort((a, b) => score(b) - score(a) || byDay(a, b)).slice(0, 3).sort(byDay)
}

/** Programme map examples are scoped to the student's selected field and
 * calendar course level. A/B/C/D are course levels, not enrolment eligibility
 * or proof of a specific student's course sequence/term availability. */
export function homeActions(
  bundle: UtscBundle | null, major: string, year: string, role: string, demo: boolean,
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
  const guide = guideOf(role)
  const priority = (id: string) => guide?.courses.includes(id) ? guide.courses.indexOf(id) : Infinity
  const electivesAllowed = (level === 'C' || level === 'D') && (program?.id === 'cs-major' || program?.id === 'stats-major')
  // At C level only career-linked electives join the programme's own courses.
  const openPool = electivesAllowed ? [...coursesById].filter(([id, course]) => id.startsWith(program!.subject + level) &&
    !roles.has(id) && !['STAC32H3','STAC53H3','STAD29H3'].includes(id) &&
    !/\b(Topics|Readings|Project|Sandbox)\b/i.test(course.title) &&
    (level === 'D' || priority(id) < Infinity)).map(([id]) => id).sort() : []
  const openElectives = new Set(openPool)
  const ranked: [string, CourseRole][] = [...availableCourses, ...openPool.map((id): [string, CourseRole] => [id, 'elective'])]
    .sort(([a, ar], [b, br]) => {
      const pa = priority(a), pb = priority(b)
      return (pa === pb ? 0 : pa < pb ? -1 : 1) || roleOrder[ar] - roleOrder[br] || a.localeCompare(b)
    })
  // A career choice never hides every required course of that year.
  const required = ranked.find(([, role]) => role === 'required')
  const picked = ranked.slice(0, 3)
  if (required && !picked.includes(required)) picked.splice(-1, 1, required)
  const courses: HomeCourse[] = picked.map(([id, role]) => {
    const c = coursesById.get(id)!
    const pair = program?.choices.find(group => group.credits === .5 && group.courses.length === 2 && group.courses.includes(id))
    return {
      id, title: c.title, officialUrl: 'https://utsc.calendar.utoronto.ca/course/' + id.toLowerCase(), role,
      alternatives: role === 'choose' && pair ? pair.courses.filter(other => other !== id) : [],
      openElective: openElectives.has(id), careerMatch: priority(id) < Infinity,
    }
  })
  const openElective = courses.some(course => course.openElective)
  const courseSource = usable(Object.hasOwn(sources, 'courses') ? sources.courses : bundle)
  const pathwaySource = usable(Object.hasOwn(sources, 'pathways') ? sources.pathways : bundle)
  const opportunitySource = usable(Object.hasOwn(sources, 'opportunities') ? sources.opportunities : bundle)
  const marketSource = usable(bundle)
  const skillLabels = new Map((pathwaySource?.skills ?? []).map(skill => [skill.skill_id, skill.label]))
  for (const skill of courseSource?.skills ?? []) if (!skillLabels.has(skill.skill_id)) skillLabels.set(skill.skill_id, skill.label)
  for (const skill of marketSource?.skills ?? []) if (!skillLabels.has(skill.skill_id)) skillLabels.set(skill.skill_id, skill.label)
  const resourceCountOf = (id: string) => pathwaySource?.resources.filter(resource => resource.skill_ids.includes(id)).length ?? 0
  const rowsById = new Map((courseSource?.courses ?? []).map(course => [course.course_id, course]))
  const courseSkillCounts = new Map<string, number>()
  const eligibleCourseRows = courses.flatMap(course => rowsById.get(course.id) ?? [])
  for (const course of eligibleCourseRows) {
    for (const skill of distinct(course.candidate_skill_ids)) {
      if (skillLabels.has(skill)) courseSkillCounts.set(skill, (courseSkillCounts.get(skill) ?? 0) + 1)
    }
  }
  // The role alone decides which skills come first. Major and year only add the note
  // that a suggested course uses one; without a role, courses lead. The role's sample
  // covers every published posting, because one month holds too few of them.
  const roleStats = guide && marketSource
    ? computeMarketStats(marketSource, { ...EMPTY_FILTER, roles: [role as HomeRoleId] }) : null
  const rankedRole = roleStats && roleStats.d >= SMALL_SAMPLE_THRESHOLD ? roleStats : null
  const sampled = new Map((rankedRole?.technical ?? []).filter(stat => stat.n > 0 && skillLabels.has(stat.skillId)).map(stat => [stat.skillId, stat]))
  const roleSkills = [...sampled.keys(), ...(guide?.starter ?? []).filter(id => skillLabels.has(id))]
  const courseSkills = [...courseSkillCounts]
    .sort(([a, an], [b, bn]) => bn - an || resourceCountOf(b) - resourceCountOf(a) || a.localeCompare(b)).map(([id]) => id)
  const skills: HomeSkill[] = distinct([...roleSkills, ...courseSkills])
    .slice(0, 3).map(id => {
      const stat = sampled.get(id), shared = { id, label: skillLabels.get(id)!, resourceCount: resourceCountOf(id), inCourses: courseSkillCounts.has(id) }
      if (stat) return { ...shared, n: stat.n, rate: stat.rate, d: rankedRole!.d, basis: 'role-sample' as const }
      return { ...shared, n: courseSkillCounts.get(id) ?? 0, rate: null, d: eligibleCourseRows.length,
        basis: guide?.starter.includes(id) ? 'starter' as const : 'course-candidates' as const }
    })
  let skillSampleD: number | null = null
  if (skills.length < 3 && marketSource) {
    // Fill only the remaining places with distinct, explicitly labelled
    // site-wide sample skills.
    const stats: MarketStats = computeMarketStats(marketSource, {
      ...EMPTY_FILTER, ...viewFilter(new URLSearchParams(), marketDay(marketSource, demo, now)),
    })
    skillSampleD = stats.d
    const known = new Set(skills.map(skill => skill.id))
    skills.push(...stats.technical.filter(stat => stat.n > 0 && skillLabels.has(stat.skillId) && !known.has(stat.skillId))
      .slice(0,3-skills.length)
      .map(stat => ({ id: stat.skillId, label: skillLabels.get(stat.skillId)!, n: stat.n, rate: stat.rate, d: stats.d,
        resourceCount: resourceCountOf(stat.skillId), inCourses: false, basis: 'site-sample' as const })))
  }
  const bases = distinct(skills.map(skill => skill.basis))
  const skillBasis: HomeActions['skillBasis'] = !bases.length ? 'none' : bases.length === 1 ? bases[0] : 'mixed'
  const selection = { major, year, role }
  const opportunities = nextHomeOpportunities(opportunitySource, now, sources.opportunityReviews, selection)
  // The opportunity page uses today's real date even for demo packages.
  // Never reinterpret a historical demo event as currently upcoming.
  return {
    courses, programId: program?.id ?? null, programUrl: openElective && program?.id === 'cs-major'
      ? 'https://utsc.calendar.utoronto.ca/major-program-computer-science-science-scmaj1688' : program?.url ?? null, programName: program?.name ?? null,
    skills, skillSampleD, skillBasis, roleSampleD: roleStats?.d ?? null, opportunities,
    opportunityReasons: Object.fromEntries(opportunities.map(item => [item.opportunity_id, matchOpportunity(item, selection).reason])),
    resourceCount: pathwaySource?.resources.length ?? null,
  }
}
