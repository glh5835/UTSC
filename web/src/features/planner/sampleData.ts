import { CALENDAR_COURSES, CALENDAR_COURSE_RULES, RULES_CALENDAR_YEAR } from './calendarCourses'
import { COURSE_MAP } from './courseMap'
import { DEGREE_CREDITS, courseCredits, type PlannerCourse, type PlannerProgram, type PlannerRuleSet, type PlannerState } from './model'

export const CALENDAR_LINK = 'https://utsc.calendar.utoronto.ca/'
export const DEGREE_EXPLORER_LINK = 'https://degreeexplorer.utoronto.ca/'
export const TIMETABLE_LINK = 'https://ttb.utoronto.ca/'

export const SAMPLE_COURSES: readonly PlannerCourse[] = COURSE_MAP.map(({ id, title, skillId }) => ({
  id,
  title,
  credits: courseCredits(id),
  sample: true,
  skillIds: skillId ? [skillId] : undefined,
  officialUrl: `${CALENDAR_LINK}course/${id.toLowerCase()}`,
}))

const sampleSkillIds = new Map(SAMPLE_COURSES.filter(course => course.skillIds).map(course => [course.id, course.skillIds]))
export const PLANNER_COURSES: readonly PlannerCourse[] = CALENDAR_COURSES.map(course => {
  const skillIds = sampleSkillIds.get(course.id)
  return skillIds ? { ...course, skillIds } : course
})

export const SAMPLE_PROGRAMS: Record<PlannerProgram, PlannerState['terms']> = {
  custom: {},
  'cs-specialist': {
    '1-fall': ['CSCA08H3', 'CSCA67H3', 'MATA31H3'],
    '1-winter': ['CSCA48H3', 'MATA22H3', 'MATA37H3'],
    '2-fall': ['CSCB07H3', 'CSCB36H3', 'STAB52H3'],
    '2-winter': ['CSCB09H3', 'CSCB63H3'],
    '3-fall': ['CSCC73H3'],
  },
  'cs-minor': {
    '1-fall': ['CSCA08H3'],
    '1-winter': ['CSCA48H3'],
    '2-fall': ['CSCB07H3'],
  },
  'math-major': {
    '1-fall': ['CSCA67H3', 'MATA31H3'],
    '1-winter': ['MATA22H3', 'MATA37H3'],
    '2-fall': ['MATB24H3', 'MATB41H3'],
    '2-winter': ['MATB42H3'],
  },
  'stats-ml-ds': {
    '1-fall': ['CSCA08H3', 'CSCA67H3', 'MATA31H3'],
    '1-winter': ['MATA22H3', 'MATA37H3'],
    '2-fall': ['MATB41H3', 'STAB52H3'],
    '2-winter': ['STAB57H3'],
    '3-fall': ['STAC62H3', 'STAC67H3'],
    '3-winter': ['STAD78H3'],
  },
}

/** Course conditions, degree credits and the 2.5-credit standard load come from the calendar. Templates list only some required courses. */
export const PLANNER_RULES: PlannerRuleSet = {
  calendarYear: RULES_CALENDAR_YEAR,
  courseRules: CALENDAR_COURSE_RULES,
  orderRules: [
    { course: 'CSCB20H3', before: ['CSCC*', 'CSCD*'] },
    { course: 'MATA02H3', before: ['MATA29H3', 'MATA30H3', 'MATA31H3', 'MATA32H3', 'MATA34H3'] },
    { course: 'MGEB12H3', before: ['STAC67H3'] },
  ],
  creditTarget: DEGREE_CREDITS,
  termCreditLimits: { fall: 2.5, winter: 2.5, summer: 2.5 },
}
