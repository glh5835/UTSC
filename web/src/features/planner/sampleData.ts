import { CALENDAR_COURSE_RULES, RULES_CALENDAR_YEAR } from './calendarRules'
import { courseCredits, type PlannerCourse, type PlannerProgram, type PlannerRuleSet, type PlannerState } from './model'

export const CALENDAR_LINK = 'https://utsc.calendar.utoronto.ca/'
export const DEGREE_EXPLORER_LINK = 'https://degreeexplorer.utoronto.ca/'
export const TIMETABLE_LINK = 'https://ttb.utoronto.ca/'

const sampleTitles = {
  CSCA08H3: 'Introduction to Computer Science I',
  CSCA20H3: 'Introduction to Programming',
  CSCA48H3: 'Introduction to Computer Science II',
  CSCA67H3: 'Discrete Mathematics',
  CSCB07H3: 'Software Design',
  CSCB09H3: 'Software Tools and Systems Programming',
  CSCB20H3: 'Introduction to Databases and Web Applications',
  CSCB36H3: 'Introduction to the Theory of Computation',
  CSCB63H3: 'Design and Analysis of Data Structures',
  CSCC01H3: 'Introduction to Software Engineering',
  CSCC11H3: 'Introduction to Machine Learning and Data Mining',
  CSCC43H3: 'Introduction to Databases',
  CSCC69H3: 'Operating Systems',
  CSCC73H3: 'Algorithm Design and Analysis',
  CSCD43H3: 'Database System Technology',
  CSCD84H3: 'Artificial Intelligence',
  MATA22H3: 'Linear Algebra I',
  MATA31H3: 'Calculus I for Mathematical Sciences',
  MATA37H3: 'Calculus II for Mathematical Sciences',
  MATB24H3: 'Linear Algebra II',
  MATB41H3: 'Techniques of the Calculus of Several Variables I',
  MATB42H3: 'Techniques of the Calculus of Several Variables II',
  STAB22H3: 'Statistics I',
  STAB27H3: 'Statistics II',
  STAB52H3: 'An Introduction to Probability',
  STAB57H3: 'An Introduction to Statistics',
  STAC32H3: 'Applications of Statistical Methods',
  STAC33H3: 'Introduction to Applied Statistics',
  STAC62H3: 'Stochastic Processes',
  STAC67H3: 'Regression Analysis',
  STAD78H3: 'Machine Learning Theory',
}

const sampleSkills: Record<string, readonly string[]> = {
  CSCA08H3: ['python'],
  CSCB20H3: ['sql'],
  CSCC43H3: ['sql'],
}

export const SAMPLE_COURSES: readonly PlannerCourse[] = Object.entries(sampleTitles).map(([id, title]) => ({
  id,
  title,
  credits: courseCredits(id),
  sample: true,
  skillIds: sampleSkills[id],
  officialUrl: `${CALENDAR_LINK}course/${id.toLowerCase()}`,
}))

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

/** Course conditions come from the calendar; templates and credit targets stay samples. */
export const PLANNER_RULES: PlannerRuleSet = {
  calendarYear: RULES_CALENDAR_YEAR,
  courseRules: CALENDAR_COURSE_RULES,
  orderRules: [
    { course: 'CSCB20H3', before: ['CSCC*', 'CSCD*'] },
    { course: 'MATA02H3', before: ['MATA29H3', 'MATA30H3', 'MATA31H3', 'MATA32H3', 'MATA34H3'] },
    { course: 'MGEB12H3', before: ['STAC67H3'] },
  ],
  creditTarget: 20,
  termCreditLimits: { fall: 2.5, winter: 2.5, summer: 2.5 },
}
